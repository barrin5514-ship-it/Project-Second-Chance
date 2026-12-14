import 'express-session';

declare module 'express-session' {
  interface SessionData {
    /** Authenticated account id; absent for anonymous sessions. */
    userId?: string;
    /** Absolute session creation time in epoch ms. */
    createdAt?: number;
    /** Recent secure re-authentication marker (epoch ms), cleared on new session. */
    reauthenticatedAt?: number;
    /** Pending Google authorization request; single-use and server-side. */
    googleOAuth?: {
      state: string;
      nonce: string;
      codeVerifier: string;
      createdAt: number;
      purpose: 'signin' | 'reauth';
    };
  }
}

declare global {
  namespace Express {
    interface User {
      id: string;
      email: string;
      /** False for identity-provider-only accounts; absent means password. */
      passwordSet?: boolean;
    }
  }
}
