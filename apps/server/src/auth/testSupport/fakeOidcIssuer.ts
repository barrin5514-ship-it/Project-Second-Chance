import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { exportJWK, generateKeyPair, SignJWT, type JWK } from 'jose';

export interface FakeIdTokenOptions {
  /** Defaults to the nonce from the authorization request the test supplies. */
  nonce?: string | null;
  sub?: string;
  email?: string;
  emailVerified?: boolean | string;
  aud?: string;
  iss?: string;
  /** Seconds relative to now; negative means already expired. */
  expiresIn?: number;
  /** Seconds since the epoch. */
  authTime?: number;
  alg?: 'RS256' | 'none';
  /** Keep a valid-looking RS256 token but alter a signature byte. */
  corruptSignature?: boolean;
  omitEmail?: boolean;
}

/**
 * A local OpenID Connect issuer for tests only. It never contacts Google and
 * uses synthetic in-memory RSA keys. The test supplies the nonce it observed on
 * the authorization redirect, so the callback flow is exercised end to end.
 */
export class FakeOidcIssuer {
  private server: Server | null = null;
  private privateKey: Awaited<ReturnType<typeof generateKeyPair>>['privateKey'] | null = null;
  private publicJwk: JWK | null = null;
  private readonly codes = new Map<string, FakeIdTokenOptions>();
  private tokenError: string | null = null;
  private nextCode = 1;
  readonly requests: string[] = [];
  baseUrl = '';
  private clientId = '';
  private advertiseIssParameter = false;

  static async start(options: {
    clientId: string;
    clientSecret: string;
    /** Like Google: metadata says the authorization response carries "iss" (RFC 9207). */
    advertiseIssParameter?: boolean;
  }): Promise<FakeOidcIssuer> {
    const issuer = new FakeOidcIssuer();
    issuer.clientId = options.clientId;
    issuer.advertiseIssParameter = options.advertiseIssParameter === true;
    const keys = await generateKeyPair('RS256', { extractable: true });
    issuer.privateKey = keys.privateKey;
    issuer.publicJwk = {
      ...(await exportJWK(keys.publicKey)),
      kid: 'test-key-1',
      alg: 'RS256',
      use: 'sig',
    };
    issuer.server = createServer((req, res) => issuer.handle(req, res, options));
    await new Promise<void>((resolve, reject) => {
      issuer.server?.once('error', reject);
      issuer.server?.listen(0, '127.0.0.1', () => resolve());
    });
    const address = issuer.server.address();
    if (address === null || typeof address === 'string') throw new Error('fake-issuer-address');
    issuer.baseUrl = `http://127.0.0.1:${address.port}`;
    return issuer;
  }

  get issuer(): string {
    return this.baseUrl;
  }

  /** Register an authorization code whose token response carries these claims. */
  issueCode(options: FakeIdTokenOptions): string {
    const code = `fake-code-${this.nextCode++}`;
    this.codes.set(code, options);
    return code;
  }

  failTokenEndpoint(error = 'invalid_grant'): void {
    this.tokenError = error;
  }

  reset(): void {
    this.codes.clear();
    this.tokenError = null;
    this.requests.length = 0;
  }

  async close(): Promise<void> {
    const server = this.server;
    this.server = null;
    if (server === null) return;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  private handle(
    req: IncomingMessage,
    res: ServerResponse,
    options: { clientId: string; clientSecret: string },
  ): void {
    this.requests.push(`${req.method ?? '?'} ${req.url ?? '/'}`);
    const url = new URL(req.url ?? '/', this.baseUrl);
    if (req.method === 'GET' && url.pathname === '/.well-known/openid-configuration') {
      this.json(res, 200, {
        issuer: this.baseUrl,
        authorization_endpoint: `${this.baseUrl}/authorize`,
        token_endpoint: `${this.baseUrl}/token`,
        jwks_uri: `${this.baseUrl}/jwks`,
        response_types_supported: ['code'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256'],
        token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic'],
        scopes_supported: ['openid', 'email'],
        ...(this.advertiseIssParameter ? { authorization_response_iss_parameter_supported: true } : {}),
      });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/jwks') {
      this.json(res, 200, { keys: [this.publicJwk] });
      return;
    }
    if (
      req.method === 'GET' &&
      url.pathname === '/authorize' &&
      typeof url.searchParams.get('state') === 'string'
    ) {
      const nonce = url.searchParams.get('nonce') ?? '';
      const code = this.issueCode({ nonce });
      const redirect = new URL(url.searchParams.get('redirect_uri') ?? 'http://127.0.0.1:5173/');
      redirect.searchParams.set('code', code);
      redirect.searchParams.set('state', url.searchParams.get('state') ?? '');
      if (this.advertiseIssParameter) redirect.searchParams.set('iss', this.baseUrl);
      res.statusCode = 302;
      res.setHeader('Location', redirect.href);
      res.end();
      return;
    }
    if (req.method === 'POST' && url.pathname === '/token') {
      void this.token(req, res, options);
      return;
    }
    this.json(res, 404, { error: 'not_found' });
  }

  private async token(
    req: IncomingMessage,
    res: ServerResponse,
    options: { clientId: string; clientSecret: string },
  ): Promise<void> {
    const body = await readBody(req);
    const params = new URLSearchParams(body);
    if (this.tokenError !== null) {
      this.json(res, 400, { error: this.tokenError });
      return;
    }
    if (
      params.get('client_id') !== options.clientId ||
      params.get('client_secret') !== options.clientSecret
    ) {
      this.json(res, 401, { error: 'invalid_client' });
      return;
    }
    const code = params.get('code');
    const tokenOptions = code === null ? undefined : this.codes.get(code);
    if (code === null || tokenOptions === undefined) {
      this.json(res, 400, { error: 'invalid_grant' });
      return;
    }
    this.codes.delete(code);
    const claims: Record<string, unknown> = {
      sub: tokenOptions.sub ?? 'google-subject-1',
      auth_time: tokenOptions.authTime ?? Math.floor(Date.now() / 1000),
      email_verified: tokenOptions.emailVerified ?? true,
    };
    if (tokenOptions.nonce !== null) {
      claims['nonce'] = tokenOptions.nonce ?? 'nonce-from-test';
    }
    if (tokenOptions.omitEmail !== true) {
      claims['email'] = tokenOptions.email ?? 'google-user@example.test';
    }
    const idToken = await this.sign(claims, tokenOptions);
    this.json(res, 200, {
      access_token: 'fake-access-token',
      token_type: 'Bearer',
      expires_in: 300,
      id_token: idToken,
    });
  }

  private async sign(claims: Record<string, unknown>, options: FakeIdTokenOptions): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    const issuer = options.iss ?? this.baseUrl;
    const audience = options.aud ?? this.clientId;
    if (options.alg === 'none') {
      const header = base64url(JSON.stringify({ alg: 'none', typ: 'JWT' }));
      const payload = base64url(
        JSON.stringify({
          ...claims,
          iss: issuer,
          aud: audience,
          iat: now,
          exp: now + (options.expiresIn ?? 300),
        }),
      );
      return `${header}.${payload}.`;
    }
    if (this.privateKey === null) throw new Error('fake-issuer-key-missing');
    const token = await new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key-1', typ: 'JWT' })
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt(now)
      .setExpirationTime(now + (options.expiresIn ?? 300))
      .sign(this.privateKey);
    return options.corruptSignature === true ? corruptSignature(token) : token;
  }

  private json(res: ServerResponse, status: number, body: unknown): void {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
  }
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks).toString('utf8');
}

function base64url(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64url');
}

function corruptSignature(token: string): string {
  const [header, payload, signature] = token.split('.');
  if (header === undefined || payload === undefined || signature === undefined || signature.length === 0) {
    throw new Error('cannot corrupt an unsigned token');
  }
  const first = signature[0] === 'A' ? 'B' : 'A';
  return `${header}.${payload}.${first}${signature.slice(1)}`;
}
