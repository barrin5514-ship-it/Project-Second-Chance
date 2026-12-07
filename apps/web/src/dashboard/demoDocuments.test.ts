import { describe, expect, it } from 'vitest';
import { loadDemoDocumentSource } from './demoDocuments';

const SESSION = 'session-ref-one';
const CASE = 'case_AAAAAAAAAAAAAAAAAAAAAA';
const DOC = 'doc_BBBBBBBBBBBBBBBBBBBBBB';
const ITEM = {
  id: 'demo-court-hearing-notice',
  kind: 'court-notice',
  titleEn: 'Court hearing notice (fictional)',
  titleEs: 'Aviso de audiencia (ficticio)',
  summaryEn: 'A made-up notice.',
  summaryEs: 'Un aviso inventado.',
};

interface Answers {
  me?: () => Response;
  list?: () => Response;
  open?: () => Response;
}

const reply = (status: number, body: unknown, session: string | null = SESSION) =>
  new Response(JSON.stringify(body), {
    status,
    headers: session === null ? {} : { 'X-PSC-Session-Ref': session },
  });

function server(answers: Answers = {}) {
  const requests: Array<{ url: string; method: string; headers: Record<string, string> }> = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    requests.push({ url, method: init?.method ?? 'GET', headers: (init?.headers ?? {}) as Record<string, string> });
    if (url === '/api/auth/me') return answers.me?.() ?? reply(200, { user: { id: 'user-1' } });
    if (url === '/api/demo-documents') return answers.list?.() ?? reply(200, { documents: [ITEM] });
    return answers.open?.() ?? reply(200, { caseId: CASE, documentId: DOC });
  }) as typeof fetch;
  return { requests, deps: { fetch: fetchImpl, csrf: async () => 'csrf-token' } };
}

describe('loading the fictional demonstration documents', () => {
  it('offers the documents of the signed-in account', async () => {
    const { deps, requests } = server();

    const source = await loadDemoDocumentSource(deps);

    expect(source?.documents).toEqual([ITEM]);
    expect(requests[1]).toMatchObject({ url: '/api/demo-documents', headers: { 'X-PSC-Session-Ref': SESSION } });
  });

  it('opens one with the CSRF token and the sign-in it was listed for', async () => {
    const { deps, requests } = server();
    const source = await loadDemoDocumentSource(deps);

    const opened = await source!.open(ITEM.id);

    expect(opened).toMatchObject({ ...ITEM, caseId: CASE, documentId: DOC });
    expect(opened.client.mode).toBe('api');
    expect(requests.at(-1)).toMatchObject({
      url: `/api/demo-documents/${ITEM.id}/open`,
      method: 'POST',
      headers: { 'x-csrf-token': 'csrf-token', 'X-PSC-Session-Ref': SESSION },
    });
  });

  it.each([
    ['nobody is signed in', { me: () => reply(401, {}) }],
    ['the feature is not there', { list: () => reply(404, { error: 'not-found' }) }],
    ['there are no documents', { list: () => reply(200, { documents: [] }) }],
    ['the list belongs to another sign-in', { list: () => reply(200, { documents: [ITEM] }, 'someone-else') }],
    ['the list is not what was expected', { list: () => reply(200, { documents: [{ id: 1 }] }) }],
  ])('offers nothing when %s', async (_name, answers: Answers) => {
    const { deps } = server(answers);

    expect(await loadDemoDocumentSource(deps)).toBeNull();
  });

  it.each([
    ['is refused', () => reply(403, { error: 'forbidden' })],
    ['answers for another sign-in', () => reply(200, { caseId: CASE, documentId: DOC }, 'someone-else')],
    ['returns ids of the wrong shape', () => reply(200, { caseId: '../x', documentId: DOC })],
  ])('does not open a document when the server %s', async (_name, open) => {
    const { deps } = server({ open });
    const source = await loadDemoDocumentSource(deps);

    await expect(source!.open(ITEM.id)).rejects.toThrow();
  });

  it('does not ask to open a document that was not listed', async () => {
    const { deps, requests } = server();
    const source = await loadDemoDocumentSource(deps);
    const before = requests.length;

    await expect(source!.open('../../auth/me')).rejects.toThrow();
    expect(requests).toHaveLength(before);
  });
});
