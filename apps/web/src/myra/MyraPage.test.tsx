import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import MyraPage from './MyraPage';
import type { MyraClient, MyraReply } from './myraClient';
import type { PrivateCase } from '../cases/casesClient';
import { announceMyraConsentChange, MYRA_CONSENT_EVENT } from './myraConsentSignal';

const CASE: PrivateCase = {
  id: 'case_AAAAAAAAAAAAAAAAAAAAAA',
  label: 'Synthetic Myra case',
  jurisdiction: 'Georgia',
  status: 'ready',
  createdAt: 1,
  updatedAt: 2,
};

const REPLY: MyraReply = {
  text: 'Confirmed detail used: Example Widgets Co. (fictional).\nSupported synthetic legal information:\n- A synthetic claim.',
  citations: [
    {
      citationId: 'cit_source_v1_0_20',
      authority: 'Synthetic Authority',
      title: 'Synthetic notice guidance',
      jurisdiction: 'GA',
      versionLabel: 'v1',
      claim: 'A synthetic claim.',
      synthetic: true,
    },
  ],
  uncertainty: ['Synthetic sources only.'],
  usedConfirmedEntries: 1,
  consentGranted: true,
  fallback: 'none',
  synthetic: true,
  mode: 'local-deterministic-synthetic',
};

function setup(overrides: Partial<MyraClient> = {}) {
  const client: MyraClient = {
    getConsent: vi.fn(async () => false),
    grantConsent: vi.fn(async () => true),
    revokeConsent: vi.fn(async () => true),
    guidance: vi.fn(async () => REPLY),
    sessionReference: vi.fn(async () => 'sessref-test'),
    ...overrides,
  };
  render(
    <MyraPage
      account={{ me: async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' }) }}
      cases={{ listCases: async () => [CASE] }}
      client={client}
    />,
  );
  return client;
}

describe('MyraPage controlled document guidance', () => {
  it('starts with document permission off and requires an explicit grant', async () => {
    const client = setup();
    expect(await screen.findByText(/permission is off/i)).toBeInTheDocument();
    expect(screen.getByText(/myra will not use details from your documents/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /allow myra to use confirmed details/i }));
    expect(await screen.findByText(/permission is on/i)).toBeInTheDocument();
    expect(client.grantConsent).toHaveBeenCalledTimes(1);
  });

  it('sends a general question without a case when permission is off', async () => {
    const client = setup();
    await screen.findByText(/permission is off/i);
    await userEvent.type(screen.getByLabelText(/your question/i), 'What can I do next?');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    const reply = await screen.findByText(/supported synthetic legal information/i);
    expect(reply).toBeInTheDocument();
    expect(client.guidance).toHaveBeenCalledWith({
      query: 'What can I do next?',
      jurisdiction: 'GA',
    });
    expect(screen.getByText(/synthetic authority/i)).toBeInTheDocument();
    expect(screen.getByText(/synthetic sources only/i)).toBeInTheDocument();
  });

  it('uses the selected case only after consent and clears everything on revoke', async () => {
    const client = setup();
    await screen.findByText(/permission is off/i);
    await userEvent.click(screen.getByRole('button', { name: /allow myra to use confirmed details/i }));
    await screen.findByText(/permission is on/i);
    await userEvent.type(screen.getByLabelText(/your question/i), 'What does my notice say?');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    await screen.findByText(/confirmed detail used/i);
    expect(client.guidance).toHaveBeenCalledWith({
      query: 'What does my notice say?',
      jurisdiction: 'GA',
      caseId: CASE.id,
    });

    await userEvent.click(screen.getByRole('button', { name: /revoke permission/i }));
    expect(await screen.findByText(/permission is off/i)).toBeInTheDocument();
    expect(screen.getByText(/this conversation was cleared from the page/i)).toBeInTheDocument();
    expect(screen.queryByText(/confirmed detail used/i)).not.toBeInTheDocument();
    expect(client.revokeConsent).toHaveBeenCalledTimes(1);
  });

  it('shows a safe fallback when the local guidance service cannot answer', async () => {
    setup({ guidance: async () => null });
    await screen.findByText(/permission is off/i);
    await userEvent.type(screen.getByLabelText(/your question/i), 'What now?');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    expect(await screen.findByText(/could not receive or validate a response from the local guidance service/i)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('does not display pending guidance after permission is revoked', async () => {
    let release: ((reply: MyraReply) => void) | undefined;
    const client = setup({
      guidance: () =>
        new Promise<MyraReply>((resolve) => {
          release = resolve;
        }),
    });
    await screen.findByText(/permission is off/i);
    await userEvent.click(screen.getByRole('button', { name: /allow myra to use confirmed details/i }));
    await screen.findByText(/permission is on/i);
    await userEvent.type(screen.getByLabelText(/your question/i), 'What does my notice say?');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    await userEvent.click(screen.getByRole('button', { name: /revoke permission/i }));
    await screen.findByText(/permission is off/i);
    release!({ ...REPLY, text: 'PRIVATE CANARY AFTER REVOKE' });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByText(/PRIVATE CANARY AFTER REVOKE/)).not.toBeInTheDocument();
    expect(screen.queryByText(/confirmed detail used/i)).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/your question/i), 'Next synthetic question');
    expect(screen.getByRole('button', { name: /send/i })).toBeEnabled();
  });

  it('clears private state when the same user gets a new session reference', async () => {
    let reference = 'sessref-first';
    const client = {
      getConsent: async () => true,
      grantConsent: async () => true,
      revokeConsent: async () => true,
      guidance: async () => REPLY,
      sessionReference: async () => reference,
    };
    render(
      <MyraPage
        account={{ me: async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' }) }}
        cases={{ listCases: async () => [CASE] }}
        client={client}
      />,
    );
    await screen.findByText(/permission is on/i);
    await userEvent.type(screen.getByLabelText(/your question/i), 'What does my notice say?');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    await screen.findByText(/confirmed detail used/i);
    reference = 'sessref-replacement';
    window.dispatchEvent(new Event('focus'));
    expect(await screen.findByText(/sign-in session changed/i)).toBeInTheDocument();
    expect(screen.queryByText(/confirmed detail used/i)).not.toBeInTheDocument();
    expect(screen.getByText(/permission is off/i)).toBeInTheDocument();
  });

  it('does not claim nothing was sent/saved on the session-error screen', async () => {
    let failMe = false;
    const client = {
      getConsent: async () => true,
      grantConsent: async () => true,
      revokeConsent: async () => true,
      guidance: async () => REPLY,
      sessionReference: async () => 'sessref-test',
    };
    render(
      <MyraPage
        account={{ me: async () => { if (failMe) throw new Error('synthetic session check failure'); return { id: 'usr_fictional', email: 'synthetic@example.test' }; } }}
        cases={{ listCases: async () => [CASE] }}
        client={client}
      />,
    );
    await screen.findByText(/permission is on/i);
    await userEvent.type(screen.getByLabelText(/your question/i), 'What does my notice say?');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    await screen.findByText(/confirmed detail used/i);
    failMe = true;
    window.dispatchEvent(new Event('focus'));
    expect(await screen.findByRole('heading', { name: /myra is unavailable/i })).toBeInTheDocument();
    expect(screen.queryByText(/nothing was sent or saved/i)).not.toBeInTheDocument();
    expect(screen.getByText(/text request was not sent to an external ai provider/i)).toBeInTheDocument();
    expect(screen.queryByText(/confirmed detail used/i)).not.toBeInTheDocument();
  });

  it('clears private Myra state when the session changes', async () => {
    let signedIn = true;
    const client = {
      getConsent: async () => true,
      grantConsent: async () => true,
      revokeConsent: async () => true,
      guidance: async () => REPLY,
      sessionReference: async () => 'sessref-test',
    };
    render(
      <MyraPage
        account={{ me: async () => (signedIn ? { id: 'usr_fictional', email: 'synthetic@example.test' } : null) }}
        cases={{ listCases: async () => [CASE] }}
        client={client}
      />,
    );
    await screen.findByText(/permission is on/i);
    await userEvent.type(screen.getByLabelText(/your question/i), 'What does my notice say?');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    await screen.findByText(/confirmed detail used/i);
    signedIn = false;
    window.dispatchEvent(new Event('focus'));
    expect(await screen.findByRole('heading', { name: /sign in to talk with myra/i })).toBeInTheDocument();
    expect(screen.queryByText(/confirmed detail used/i)).not.toBeInTheDocument();
  });

  it('fails closed without a session reference and clears a null-baseline transcript on revalidation', async () => {
    let reference: string | null = null;
    const client = {
      getConsent: async () => true,
      grantConsent: async () => true,
      revokeConsent: async () => true,
      guidance: async () => ({ ...REPLY, text: 'PRIVATE CANARY WITH UNVERIFIED SESSION' }),
      sessionReference: async () => reference,
    };
    render(
      <MyraPage
        account={{ me: async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' }) }}
        cases={{ listCases: async () => [CASE] }}
        client={client}
      />,
    );
    expect((await screen.findAllByText(/permission is off/i)).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /allow myra to use confirmed details/i })).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/your question/i), 'What does my notice say?');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    await screen.findByText(/PRIVATE CANARY WITH UNVERIFIED SESSION/);
    reference = 'sessref-recovered';
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(screen.queryByText(/PRIVATE CANARY WITH UNVERIFIED SESSION/)).not.toBeInTheDocument());
    expect(screen.getAllByText(/permission is off/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /allow myra to use confirmed details/i })).toBeEnabled();
  });

  it('clears an unsent draft when the same user gets a replacement session', async () => {
    let reference = 'sessref-first';
    const client = {
      getConsent: async () => true,
      grantConsent: async () => true,
      revokeConsent: async () => true,
      guidance: async () => REPLY,
      sessionReference: async () => reference,
    };
    render(
      <MyraPage
        account={{ me: async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' }) }}
        cases={{ listCases: async () => [CASE] }}
        client={client}
      />,
    );
    await screen.findByText(/permission is on/i);
    await userEvent.type(screen.getByLabelText(/your question/i), 'PRIVATE UNSENT DRAFT');
    reference = 'sessref-replacement';
    window.dispatchEvent(new Event('focus'));
    await screen.findByText(/sign-in session changed/i);
    expect(screen.getByLabelText(/your question/i)).toHaveValue('');
  });

  it('rejects a pending grant that resolves after session verification is lost', async () => {
    let reference: string | null = 'sessref-verified';
    let resolveGrant: ((value: boolean) => void) | undefined;
    const client = {
      getConsent: async () => false,
      grantConsent: () =>
        new Promise<boolean>((resolve) => {
          resolveGrant = resolve;
        }),
      revokeConsent: async () => true,
      guidance: vi.fn(async () => REPLY),
      sessionReference: async () => reference,
    };
    render(
      <MyraPage
        account={{ me: async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' }) }}
        cases={{ listCases: async () => [CASE] }}
        client={client}
      />,
    );
    await screen.findByText(/permission is off/i);
    await userEvent.click(screen.getByRole('button', { name: /allow myra to use confirmed details/i }));
    reference = null;
    window.dispatchEvent(new Event('focus'));
    await screen.findByText(/could not be verified/i);
    resolveGrant!(true);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.getAllByText(/permission is off/i).length).toBeGreaterThan(0);
    await userEvent.type(screen.getByLabelText(/your question/i), 'What does my notice say?');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    expect(client.guidance).toHaveBeenCalledWith({
      query: 'What does my notice say?',
      jurisdiction: 'GA',
    });
  });

  it('clears pending and existing guidance when another tab revokes consent', async () => {
    let consent = true;
    let release: ((reply: MyraReply) => void) | undefined;
    const client = {
      getConsent: async () => consent,
      grantConsent: async () => true,
      revokeConsent: async () => true,
      guidance: () =>
        new Promise<MyraReply>((resolve) => {
          release = resolve;
        }),
      sessionReference: async () => 'sessref-test',
    };
    render(
      <MyraPage
        account={{ me: async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' }) }}
        cases={{ listCases: async () => [CASE] }}
        client={client}
      />,
    );
    await screen.findByText(/permission is on/i);
    await userEvent.type(screen.getByLabelText(/your question/i), 'What does my notice say?');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    consent = false;
    announceMyraConsentChange();
    window.dispatchEvent(new Event(MYRA_CONSENT_EVENT));
    await waitFor(() => expect(screen.queryByText(/permission is on/i)).not.toBeInTheDocument());
    release!({ ...REPLY, text: 'CROSS-TAB PRIVATE CANARY' });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByText(/CROSS-TAB PRIVATE CANARY/)).not.toBeInTheDocument();
    expect(screen.getByText(/permission is off/i)).toBeInTheDocument();
  });

  it('rejects stale confirmation when a different account becomes active during initial loading', async () => {
    let activeUser = 'usr_first';
    let resolveCases: ((cases: PrivateCase[]) => void) | undefined;
    const client = {
      getConsent: async () => true,
      grantConsent: async () => true,
      revokeConsent: async () => true,
      guidance: async () => REPLY,
      sessionReference: async () => 'sessref-test',
    };
    render(
      <MyraPage
        account={{ me: async () => ({ id: activeUser, email: `${activeUser}@example.test` }) }}
        cases={{ listCases: () => new Promise<PrivateCase[]>((resolve) => { resolveCases = resolve; }) }}
        client={client}
      />,
    );
    await waitFor(() => expect(resolveCases).toBeDefined());
    activeUser = 'usr_second';
    resolveCases!([CASE]);
    expect(await screen.findByRole('heading', { name: /sign in to talk with myra|myra is unavailable/i })).toBeInTheDocument();
    expect(screen.queryByText(/permission is on/i)).not.toBeInTheDocument();
    expect(screen.queryByText(CASE.label)).not.toBeInTheDocument();
  });

  it('ignores an older out-of-order session revalidation result', async () => {
    const revalidations: Array<{ resolve: (value: { id: string; email: string } | null) => void }> = [];
    let calls = 0;
    const account = {
      me: async () => {
        calls += 1;
        if (calls <= 2) {
          return { id: 'usr_fictional', email: 'synthetic@example.test' };
        }
        return new Promise<{ id: string; email: string } | null>((resolve) => {
          revalidations.push({ resolve });
        });
      },
    };
    const client = {
      getConsent: async () => true,
      grantConsent: async () => true,
      revokeConsent: async () => true,
      guidance: async () => REPLY,
      sessionReference: async () => 'sessref-test',
    };
    render(
      <MyraPage account={account} cases={{ listCases: async () => [CASE] }} client={client} />,
    );
    await screen.findByText(/permission is on/i);
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(revalidations).toHaveLength(2));
    revalidations[1]!.resolve({ id: 'usr_fictional', email: 'synthetic@example.test' });
    revalidations[0]!.resolve(null);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByRole('heading', { name: /sign in to talk with myra/i })).not.toBeInTheDocument();
    expect(screen.getByText(/permission is on/i)).toBeInTheDocument();
  });

  it('invalidates an in-flight reply immediately while consent revalidation is pending', async () => {
    let blockConsent = false;
    let releaseConsent: ((value: boolean | null) => void) | undefined;
    let releaseReply: ((reply: MyraReply) => void) | undefined;
    const client = {
      getConsent: async () => {
        if (!blockConsent) return true;
        return new Promise<boolean | null>((resolve) => {
          releaseConsent = resolve;
        });
      },
      grantConsent: async () => true,
      revokeConsent: async () => true,
      guidance: () =>
        new Promise<MyraReply>((resolve) => {
          releaseReply = resolve;
        }),
      sessionReference: async () => 'sessref-test',
    };
    render(
      <MyraPage
        account={{ me: async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' }) }}
        cases={{ listCases: async () => [CASE] }}
        client={client}
      />,
    );
    await screen.findByText(/permission is on/i);
    await userEvent.type(screen.getByLabelText(/your question/i), 'What does my notice say?');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    blockConsent = true;
    window.dispatchEvent(new Event(MYRA_CONSENT_EVENT));
    releaseReply!({ ...REPLY, text: 'PENDING EVENT CANARY' });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByText(/PENDING EVENT CANARY/)).not.toBeInTheDocument();
    releaseConsent!(false);
  });

  it.each([
    ['revoked', false],
    ['failed', null],
  ] as const)('blocks sends while consent revalidation is pending and stays cleared when %s', async (_label, outcome) => {
    let blockConsent = false;
    let releaseConsent: ((value: boolean | null) => void) | undefined;
    const guidance = vi.fn(async () => (blockConsent ? { ...REPLY, text: 'PENDING SEND CANARY' } : { ...REPLY, text: 'EXISTING TRANSCRIPT CANARY' }));
    const client: MyraClient = {
      getConsent: async () => {
        if (!blockConsent) return true;
        return new Promise<boolean | null>((resolve) => {
          releaseConsent = resolve;
        });
      },
      grantConsent: async () => true,
      revokeConsent: async () => true,
      guidance,
      sessionReference: async () => 'sessref-test',
    };
    render(
      <MyraPage
        account={{ me: async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' }) }}
        cases={{ listCases: async () => [CASE] }}
        client={client}
      />,
    );
    await screen.findByText(/permission is on/i);
    // Establish an existing transcript with one completed synthetic exchange.
    await userEvent.type(screen.getByLabelText(/your question/i), 'EXISTING SYNTHETIC QUESTION');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    await screen.findByText(/EXISTING TRANSCRIPT CANARY/);
    expect(screen.getByText(/EXISTING SYNTHETIC QUESTION/)).toBeInTheDocument();
    expect(guidance).toHaveBeenCalledTimes(1);

    blockConsent = true;
    window.dispatchEvent(new Event(MYRA_CONSENT_EVENT));
    await waitFor(() => expect(releaseConsent).toBeDefined());
    await userEvent.type(screen.getByLabelText(/your question/i), 'PENDING PRIVATE DRAFT');
    expect(screen.getByLabelText(/your question/i)).toHaveValue('PENDING PRIVATE DRAFT');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    fireEvent.submit(screen.getByRole('form', { name: /ask myra a question/i }));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(guidance).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/PENDING SEND CANARY/)).not.toBeInTheDocument();

    releaseConsent!(outcome);
    await waitFor(() => expect(screen.getAllByText(/permission is off/i).length).toBeGreaterThan(0));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(guidance).toHaveBeenCalledTimes(1);
    expect(guidance).not.toHaveBeenCalledWith(expect.objectContaining({ query: 'PENDING PRIVATE DRAFT' }));
    expect(screen.queryByText(/PENDING SEND CANARY/)).not.toBeInTheDocument();
    expect(screen.queryByText(/EXISTING TRANSCRIPT CANARY/)).not.toBeInTheDocument();
    expect(screen.queryByText(/EXISTING SYNTHETIC QUESTION/)).not.toBeInTheDocument();
    expect(screen.queryByText(/PENDING PRIVATE DRAFT/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/your question/i)).toHaveValue('');
    expect(screen.queryByText(/permission is on/i)).not.toBeInTheDocument();

    // No caseId request is issued after the cleared state, even on a later direct submit.
    fireEvent.submit(screen.getByRole('form', { name: /ask myra a question/i }));
    await new Promise((resolve) => setTimeout(resolve, 30));
    // The only guidance request is the pre-revalidation exchange; no caseId request followed it.
    expect(guidance).toHaveBeenCalledTimes(1);
    expect(guidance.mock.calls[0]).toEqual([expect.objectContaining({ query: 'EXISTING SYNTHETIC QUESTION' })]);
  });

  it('clears private state and invalidates pending replies when consent revalidation fails', async () => {
    let consentReads = 0;
    let release: ((reply: MyraReply) => void) | undefined;
    const client = {
      getConsent: async () => {
        consentReads += 1;
        return consentReads <= 2 ? true : null;
      },
      grantConsent: async () => true,
      revokeConsent: async () => true,
      guidance: () =>
        new Promise<MyraReply>((resolve) => {
          release = resolve;
        }),
      sessionReference: async () => 'sessref-test',
    };
    render(
      <MyraPage
        account={{ me: async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' }) }}
        cases={{ listCases: async () => [CASE] }}
        client={client}
      />,
    );
    await screen.findByText(/permission is on/i);
    await userEvent.type(screen.getByLabelText(/your question/i), 'What does my notice say?');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    window.dispatchEvent(new Event(MYRA_CONSENT_EVENT));
    await waitFor(() => expect(screen.getAllByText(/permission is off/i).length).toBeGreaterThan(0));
    release!({ ...REPLY, text: 'FAILED CONSENT CANARY' });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByText(/FAILED CONSENT CANARY/)).not.toBeInTheDocument();
  });

  it('ignores an older consent revalidation that resolves after a newer revocation', async () => {
    let reads = 0;
    const pending: Array<(value: boolean) => void> = [];
    const client = {
      getConsent: async () => {
        reads += 1;
        if (reads <= 2) return true;
        return new Promise<boolean>((resolve) => pending.push(resolve));
      },
      grantConsent: async () => true,
      revokeConsent: async () => true,
      guidance: async () => REPLY,
      sessionReference: async () => 'sessref-test',
    };
    render(
      <MyraPage
        account={{ me: async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' }) }}
        cases={{ listCases: async () => [CASE] }}
        client={client}
      />,
    );
    await screen.findByText(/permission is on/i);
    window.dispatchEvent(new Event(MYRA_CONSENT_EVENT));
    window.dispatchEvent(new Event(MYRA_CONSENT_EVENT));
    await waitFor(() => expect(pending).toHaveLength(2));
    pending[1]!(false);
    await waitFor(() => expect(screen.getAllByText(/permission is off/i).length).toBeGreaterThan(0));
    pending[0]!(true);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByText(/permission is on/i)).not.toBeInTheDocument();
  });

  it('ignores a stale session-check rejection after a newer successful validation', async () => {
    let calls = 0;
    const checks: Array<{ reject: () => void; resolve: () => void }> = [];
    const account = {
      me: async () => {
        calls += 1;
        if (calls <= 2) return { id: 'usr_fictional', email: 'synthetic@example.test' };
        return new Promise<{ id: string; email: string } | null>((resolve, reject) => {
          checks.push({
            resolve: () => resolve({ id: 'usr_fictional', email: 'synthetic@example.test' }),
            reject: () => reject(new Error('synthetic stale failure')),
          });
        });
      },
    };
    const client = {
      getConsent: async () => true,
      grantConsent: async () => true,
      revokeConsent: async () => true,
      guidance: async () => REPLY,
      sessionReference: async () => 'sessref-test',
    };
    render(<MyraPage account={account} cases={{ listCases: async () => [CASE] }} client={client} />);
    await screen.findByText(/permission is on/i);
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(checks).toHaveLength(2));
    checks[1]!.resolve();
    checks[0]!.reject();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByRole('heading', { name: /myra is unavailable/i })).not.toBeInTheDocument();
    expect(screen.getByText(/permission is on/i)).toBeInTheDocument();
  });

  it('does not restore stale consent when a session replacement occurs during revalidation', async () => {
    let consentReads = 0;
    let releaseConsent: ((value: boolean) => void) | undefined;
    let reference = 'sessref-first';
    const client = {
      getConsent: async () => {
        consentReads += 1;
        return consentReads <= 2 ? true : new Promise<boolean>((resolve) => { releaseConsent = resolve; });
      },
      grantConsent: async () => true,
      revokeConsent: async () => true,
      guidance: async () => REPLY,
      sessionReference: async () => reference,
    };
    render(
      <MyraPage
        account={{ me: async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' }) }}
        cases={{ listCases: async () => [CASE] }}
        client={client}
      />,
    );
    await screen.findByText(/permission is on/i);
    window.dispatchEvent(new Event(MYRA_CONSENT_EVENT));
    await waitFor(() => expect(releaseConsent).toBeDefined());
    reference = 'sessref-replacement';
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(screen.getAllByText(/permission is off/i).length).toBeGreaterThan(0));
    releaseConsent!(true);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByText(/permission is on/i)).not.toBeInTheDocument();
  });

  it('describes the durable account-wide permission rather than a single-case grant', async () => {
    setup();
    await screen.findByText(/permission is off/i);
    expect(screen.getByText(/remembered for your account until you revoke it/i)).toBeInTheDocument();
    expect(screen.getByText(/selected case/i)).toBeInTheDocument();
  });

  it('does not claim nothing was sent when a response cannot be validated', async () => {
    setup({ guidance: async () => null });
    await screen.findByText(/permission is off/i);
    await userEvent.type(screen.getByLabelText(/your question/i), 'What now?');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    const fallback = await screen.findByText(/could not receive or validate a response from the local guidance service/i);
    expect(fallback).toBeInTheDocument();
    expect(screen.queryByText(/nothing was sent or saved/i)).not.toBeInTheDocument();
    expect(screen.getByText(/text request was not sent to an external ai provider/i)).toBeInTheDocument();
  });

  it('asks a signed-out visitor to sign in', async () => {
    render(
      <MyraPage
        account={{ me: async () => null }}
        cases={{ listCases: async () => [CASE] }}
        client={setupClient()}
      />,
    );
    expect(await screen.findByRole('heading', { name: /sign in to talk with myra/i })).toBeInTheDocument();
  });
});

function setupClient(): MyraClient {
  return {
    getConsent: async () => false,
    grantConsent: async () => true,
    revokeConsent: async () => true,
    guidance: async () => REPLY,
    sessionReference: async () => 'sessref-test',
  };
}

