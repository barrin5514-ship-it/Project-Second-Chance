import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ManualEntry from './ManualEntry';
import {
  createSyntheticExtractionClient,
  SYNTHETIC_CASE_ID,
  SYNTHETIC_DOCUMENT_ID,
  type ManualEntryClient,
} from './extractionClient';

function renderEntry(client: ManualEntryClient = createSyntheticExtractionClient().manual!) {
  render(<ManualEntry client={client} caseId={SYNTHETIC_CASE_ID} documentId={SYNTHETIC_DOCUMENT_ID} />);
  return { client, region: screen.getByRole('region', { name: /type the details yourself/i }) };
}

async function addDetail(value = 'FICT-0001 (fictional)', page = '2') {
  await userEvent.selectOptions(screen.getByLabelText('Detail'), 'case-number');
  await userEvent.clear(screen.getByLabelText(/page it is on/i));
  await userEvent.type(screen.getByLabelText(/page it is on/i), page);
  await userEvent.type(screen.getByLabelText(/what the document says/i), value);
  await userEvent.click(screen.getByRole('button', { name: /save as unconfirmed/i }));
}

afterEach(() => {
  delete (window as { SpeechRecognition?: unknown }).SpeechRecognition;
});

describe('ManualEntry (F-09, CP-P9)', () => {
  it('offers a closed detail list, a page from 1 to 50 and a bounded value', () => {
    renderEntry();
    const select = screen.getByLabelText('Detail');
    expect(within(select).getAllByRole('option')).toHaveLength(8);
    const page = screen.getByLabelText(/page it is on/i);
    expect(page).toHaveAttribute('min', '1');
    expect(page).toHaveAttribute('max', '50');
    expect(screen.getByLabelText(/what the document says/i)).toHaveAttribute('maxLength', '1000');
  });

  it('explains that typed details are the user’s own and are not checked against the document', () => {
    const { region } = renderEntry();
    expect(region).toHaveTextContent(/not checked against the document/i);
    expect(region).toHaveTextContent(/not used anywhere until you confirm/i);
  });

  it('guides one detail at a time, reads it back and saves only after confirmation of the fields', async () => {
    renderEntry();
    await userEvent.click(screen.getByRole('button', { name: /guide me through one detail/i }));
    expect(screen.getByRole('heading', { name: /guided entry: step 1 of 4/i })).toHaveFocus();
    await userEvent.selectOptions(screen.getByLabelText('Detail'), 'case-number');
    await userEvent.click(screen.getByRole('button', { name: /next question/i }));
    await userEvent.type(screen.getByLabelText(/page it is on/i), '2');
    await userEvent.click(screen.getByRole('button', { name: /next question/i }));
    await userEvent.type(screen.getByLabelText(/what the document says/i), 'FICT-0001 (fictional)');
    await userEvent.click(screen.getByRole('button', { name: /next question/i }));
    expect(screen.getByRole('heading', { name: /guided entry: review before saving/i })).toBeInTheDocument();
    expect(screen.getByText(/case or reference number/i)).toBeInTheDocument();
    expect(screen.getByText(/FICT-0001 \(fictional\)/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /save as unconfirmed/i }));
    const pending = await screen.findByRole('list', { name: /waiting for you to confirm/i });
    expect(within(pending).getByText(/FICT-0001 \(fictional\)/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /guided entry/i })).not.toBeInTheDocument();
  });

  it('dictates a supported answer only after explicit consent and still requires review/save', async () => {
    interface RecognitionHandle {
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
      abort: ReturnType<typeof vi.fn>;
      onstart: (() => void) | null;
      onresult: ((event: unknown) => void) | null;
      onerror: ((event: { error?: string }) => void) | null;
      onend: (() => void) | null;
      continuous: boolean;
      interimResults: boolean;
      lang: string;
    }
    let recognition: RecognitionHandle | null = null;
    class FakeRecognition implements RecognitionHandle {
      continuous = false;
      interimResults = false;
      lang = '';
      onstart: (() => void) | null = null;
      onresult: ((event: unknown) => void) | null = null;
      onerror: ((event: { error?: string }) => void) | null = null;
      onend: (() => void) | null = null;
      start = vi.fn(() => this.onstart?.());
      stop = vi.fn(() => this.onend?.());
      abort = vi.fn();
      constructor() {
        recognition = this;
      }
    }
    const activeRecognition = (): RecognitionHandle | null => recognition;
    Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: FakeRecognition });
    renderEntry();
    await userEvent.click(screen.getByRole('button', { name: /guide me through one detail/i }));
    await userEvent.selectOptions(screen.getByLabelText('Detail'), 'case-number');
    await userEvent.click(screen.getByRole('button', { name: /next question/i }));
    await userEvent.type(screen.getByLabelText(/page it is on/i), '2');
    await userEvent.click(screen.getByRole('button', { name: /next question/i }));
    const speak = screen.getByRole('button', { name: /speak this answer/i });
    expect(screen.getByText(/may send this microphone audio to the browser vendor for processing/i)).toBeInTheDocument();
    expect(screen.getByText(/does not send it to Anam or its application server/i)).toBeInTheDocument();
    expect(screen.getByText(/typed text stays in this browser/i)).toBeInTheDocument();
    expect(screen.getByText(/read-aloud uses the browser’s speech-synthesis service, which may use a remote voice/i)).toBeInTheDocument();
    expect(screen.getByText(/do not say passwords, sign-in information, account numbers, government identifiers or any secret/i)).toBeInTheDocument();
    expect(recognition).toBeNull();
    await userEvent.click(speak);
    expect(activeRecognition()?.start).toHaveBeenCalledTimes(1);
    await act(async () => {
      activeRecognition()?.onresult?.({
        resultIndex: 0,
        results: { length: 1, 0: { isFinal: true, length: 1, 0: { transcript: 'FICT-0001 (fictional)' } } },
      });
    });
    await waitFor(() => expect(screen.getByLabelText(/what the document says/i)).toHaveValue('FICT-0001 (fictional)'));
    await userEvent.click(screen.getByRole('button', { name: /next question/i }));
    expect(screen.getByRole('heading', { name: /guided entry: review before saving/i })).toBeInTheDocument();
    expect(screen.getByText(/FICT-0001 \(fictional\)/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /save as unconfirmed/i }));
    const pending = await screen.findByRole('list', { name: /waiting for you to confirm/i });
    expect(within(pending).getByText(/FICT-0001 \(fictional\)/)).toBeInTheDocument();
  });

  it('reads each guided question aloud locally without using a microphone', async () => {
    const speak = vi.fn();
    const cancel = vi.fn();
    class FakeUtterance {
      text: string;
      rate = 1;
      onend: (() => void) | null = null;
      constructor(text: string) { this.text = text; }
    }
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak, cancel } });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance });
    renderEntry();
    await userEvent.click(screen.getByRole('button', { name: /guide me through one detail/i }));
    await userEvent.click(screen.getByRole('button', { name: /read this question aloud/i }));
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak.mock.calls[0]?.[0]?.text).toMatch(/which detail/i);
  });

  it('saves a detail as unconfirmed, then confirms it with the provenance label', async () => {
    renderEntry();
    await addDetail();
    const pending = await screen.findByRole('list', { name: /waiting for you to confirm/i });
    expect(within(pending).getByText(/FICT-0001 \(fictional\)/)).toBeInTheDocument();
    expect(within(pending).getByText(/not confirmed — not used anywhere yet/i)).toBeInTheDocument();
    await userEvent.click(within(pending).getByRole('button', { name: /confirm case or reference number/i }));
    const confirmed = await screen.findByRole('list', { name: /details you provided/i });
    expect(within(confirmed).getByText(/FICT-0001 \(fictional\)/)).toBeInTheDocument();
    expect(within(confirmed).getByText(/page 2/i)).toBeInTheDocument();
    expect(within(confirmed).getByText('Provided by you — not independently verified')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: /waiting for you to confirm/i })).not.toBeInTheDocument();
  });

  it('lists details confirmed earlier and lets the user stop using one (revoke)', async () => {
    const client = createSyntheticExtractionClient().manual!;
    const created = await client.create(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID, {
      fieldId: 'court-name',
      page: 1,
      value: 'Fictional County Court',
    });
    if (!created.ok || created.assertion === null) throw new Error('expected stored');
    await client.update(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID, created.assertion.id, { action: 'confirm', expectedDataVersion: 1 });
    renderEntry(client);
    const confirmed = await screen.findByRole('list', { name: /details you provided/i });
    expect(within(confirmed).getByText(/Fictional County Court/)).toBeInTheDocument();
    await userEvent.click(within(confirmed).getByRole('button', { name: /stop using court name/i }));
    expect(await screen.findByText(/no details you typed are in use/i)).toBeInTheDocument();
    expect(screen.queryByText(/Fictional County Court/)).not.toBeInTheDocument();
  });

  it('edits an unconfirmed detail and keeps it unconfirmed for a fresh confirmation', async () => {
    renderEntry();
    await addDetail();
    const pending = await screen.findByRole('list', { name: /waiting for you to confirm/i });
    await userEvent.click(within(pending).getByRole('button', { name: /edit case or reference number/i }));
    const form = await screen.findByRole('form', { name: /edit case or reference number/i });
    await userEvent.clear(within(form).getByLabelText(/page it is on/i));
    await userEvent.type(within(form).getByLabelText(/page it is on/i), '3');
    await userEvent.clear(within(form).getByLabelText(/what the document says/i));
    await userEvent.type(within(form).getByLabelText(/what the document says/i), 'FICT-0002 (fictional)');
    await userEvent.click(within(form).getByRole('button', { name: /save changes/i }));
    const waiting = await screen.findByRole('list', { name: /waiting for you to confirm/i });
    expect(within(waiting).getByText(/FICT-0002 \(fictional\)/)).toBeInTheDocument();
    expect(within(waiting).getByText(/page 3/i)).toBeInTheDocument();
    expect(within(waiting).getByText(/not confirmed — not used anywhere yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/FICT-0001 \(fictional\)/)).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: /details you provided/i })).not.toBeInTheDocument();
  });

  it('checks an edited page and value before sending anything', async () => {
    const manual = createSyntheticExtractionClient().manual!;
    const update = vi.spyOn(manual, 'update');
    renderEntry(manual);
    await addDetail();
    const pending = await screen.findByRole('list', { name: /waiting for you to confirm/i });
    await userEvent.click(within(pending).getByRole('button', { name: /edit case or reference number/i }));
    const form = await screen.findByRole('form', { name: /edit case or reference number/i });
    await userEvent.clear(within(form).getByLabelText(/page it is on/i));
    await userEvent.type(within(form).getByLabelText(/page it is on/i), '51');
    await userEvent.click(within(form).getByRole('button', { name: /save changes/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/page number from 1 to 50/i);
    expect(update).not.toHaveBeenCalled();
  });

  it('discards an unconfirmed detail', async () => {
    renderEntry();
    await addDetail();
    const pending = await screen.findByRole('list', { name: /waiting for you to confirm/i });
    await userEvent.click(within(pending).getByRole('button', { name: /discard case or reference number/i }));
    expect(screen.queryByText(/FICT-0001/)).not.toBeInTheDocument();
  });

  it('checks the page and value before sending anything', async () => {
    const manual = createSyntheticExtractionClient().manual!;
    const create = vi.spyOn(manual, 'create');
    renderEntry(manual);
    await addDetail('FICT-0001 (fictional)', '51');
    expect(await screen.findByRole('alert')).toHaveTextContent(/page number from 1 to 50/i);
    await userEvent.clear(screen.getByLabelText(/page it is on/i));
    await userEvent.type(screen.getByLabelText(/page it is on/i), '3');
    await userEvent.clear(screen.getByLabelText(/what the document says/i));
    await userEvent.click(screen.getByRole('button', { name: /save as unconfirmed/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/type what the document says/i);
    expect(create).not.toHaveBeenCalled();
  });

  it('shows closed failure copy without server text', async () => {
    const client: ManualEntryClient = {
      list: async () => ({ ok: true, assertions: [] }),
      create: async () => ({ ok: false, reason: 'limit' }),
      update: async () => ({ ok: false, reason: 'unavailable' }),
    };
    renderEntry(client);
    await addDetail();
    expect(await screen.findByRole('alert')).toHaveTextContent(/most details that can be saved/i);
  });

  it('says when saved details cannot be shown', async () => {
    renderEntry({
      list: async () => ({ ok: false, reason: 'unavailable' }),
      create: async () => ({ ok: false, reason: 'unavailable' }),
      update: async () => ({ ok: false, reason: 'unavailable' }),
    });
    expect(await screen.findByText(/details you typed cannot be shown right now/i)).toBeInTheDocument();
  });
});
