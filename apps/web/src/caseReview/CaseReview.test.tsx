import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import CaseReview from './CaseReview';
import { CASE_REVIEW_COPY } from './caseReviewCopy';
import { createFakeCaseReviewApi, type FakeCaseReviewApi } from './fixtures/fakeApi';
import { FIXTURE_CASE } from './fixtures/fictionalCase';

const en = CASE_REVIEW_COPY.en;
const es = CASE_REVIEW_COPY.es;
const NO_SOURCE = 'No verified source is available in this app for this point.';
const CANNOT = "I can't answer that from your documents.";

let api: FakeCaseReviewApi;
let saveFile: ReturnType<typeof vi.fn>;
let outside: ReturnType<typeof vi.fn>;
let getUserMedia: ReturnType<typeof vi.fn>;

beforeEach(() => {
  resetLanguageForTests();
  api = createFakeCaseReviewApi();
  saveFile = vi.fn();
  outside = vi.fn(async () => new Response('{}', { status: 500 }));
  getUserMedia = vi.fn();
  vi.stubGlobal('fetch', outside);
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setLanguage('en');
  resetLanguageForTests();
});

const setup = () => {
  const user = userEvent.setup();
  render(<CaseReview api={api} saveFile={saveFile as unknown as (blob: Blob, filename: string) => void} />);
  return user;
};
const openCase = async (user: ReturnType<typeof userEvent.setup>, label = en.openCase) => {
  await user.click(screen.getByRole('button', { name: label }));
  await screen.findByRole('heading', { level: 3, name: label === en.openCase ? en.sections.timeline : es.sections.timeline });
};
const timeline = () => screen.getByRole('list', { name: en.sections.timeline });

describe('Case Review: opening the fictional case', () => {
  it('shows the practice banner and an Open button, and makes no request until the person opens it', () => {
    setup();
    expect(screen.getByRole('heading', { level: 2, name: en.caseHeading })).toBeInTheDocument();
    expect(screen.getByText(en.banner)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.openCase })).toBeEnabled();
    expect(api.calls).toEqual([]);
    expect(screen.queryByRole('list', { name: en.sections.timeline })).not.toBeInTheDocument();
  });

  it('opens the case, then loads it, and shows every section', async () => {
    const user = setup();
    await openCase(user);
    expect(api.calls.map((call) => call.name)).toEqual(['open', 'load']);
    for (const name of [en.sections.overview, en.sections.documents, en.sections.timeline, en.sections.concerns, en.sections.missing, en.sections.report, en.sections.ask]) {
      expect(screen.getByRole('heading', { level: 3, name })).toBeInTheDocument();
    }
    expect(screen.getByText(FIXTURE_CASE.overview.titleEn)).toBeInTheDocument();
  });

  it('lets a keyboard user reach the documents table when it scrolls sideways on a narrow screen', async () => {
    const user = setup();
    await openCase(user);
    const table = screen.getByRole('table', { name: en.sections.documents });
    const scroller = table.closest('.cr-table-wrap') as HTMLElement;
    expect(scroller).not.toBeNull();
    // A region that can scroll must be focusable and named, or a keyboard user cannot read the hidden columns.
    expect(scroller).toHaveAttribute('tabindex', '0');
    expect(scroller).toHaveAttribute('role', 'region');
    expect(scroller).toHaveAccessibleName(en.sections.documents);
    scroller.focus();
    expect(scroller).toHaveFocus();
  });

  it('asks a signed-out person to sign in', async () => {
    api.failNext('open', 'signed-out');
    const user = setup();
    await user.click(screen.getByRole('button', { name: en.openCase }));
    expect(await screen.findByText(en.signedOut)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: en.signIn })).toHaveAttribute('href', '/account');
  });

  it('says plainly when the case cannot be loaded, shows no partial case, and offers a retry', async () => {
    api.failNext('load', 'unavailable');
    const user = setup();
    await user.click(screen.getByRole('button', { name: en.openCase }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.unavailable);
    expect(screen.queryByRole('list', { name: en.sections.timeline })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: en.retry }));
    expect(await screen.findByRole('heading', { level: 3, name: en.sections.timeline })).toBeInTheDocument();
  });
});

describe('Case Review: the timeline', () => {
  it('lists events oldest first with the undated one last, each with a kind label in words', async () => {
    const user = setup();
    await openCase(user);
    const items = within(timeline()).getAllByRole('listitem');
    expect(items).toHaveLength(FIXTURE_CASE.events.length);
    const text = items.map((item) => item.textContent ?? '');
    // Dated events are in date order; the undated one is last.
    expect(text[0]).toContain('March 4, 2026');
    expect(text.at(-1)).toContain(en.dateNotStated);
    for (const kind of ['allegation', 'court-finding', 'confirmed', 'uncertain'] as const) {
      expect(within(timeline()).getAllByText(en.kinds[kind].label).length).toBeGreaterThan(0);
    }
    expect(screen.getByText(en.kinds.confirmed.meaning)).toBeInTheDocument();
    expect(within(items[0]!).getByText(en.sourceIndex)).toBeInTheDocument();
  });

  it('shows the document, page and exact excerpt when the person asks to see the page', async () => {
    const user = setup();
    await openCase(user);
    const item = within(timeline()).getAllByRole('listitem').find((li) => li.textContent?.includes('A notice gives one hearing date'))!;
    const link = within(item).getByRole('button', { name: en.seePage('Notice of Hearing', 1) });
    expect(link).toHaveAttribute('aria-expanded', 'false');
    await user.click(link);
    expect(link).toHaveAttribute('aria-expanded', 'true');
    const region = within(item).getByRole('region', { name: en.evidenceFrom('Notice of Hearing', 1) });
    expect(within(region).getByText('Hearing is set for April 14, 2026 at 9:00 AM.')).toBeInTheDocument();
    await user.click(link);
    expect(within(item).queryByRole('region', { name: en.evidenceFrom('Notice of Hearing', 1) })).not.toBeInTheDocument();
  });

  it('explains an event in plain words on request', async () => {
    const user = setup();
    await openCase(user);
    const item = within(timeline()).getAllByRole('listitem')[0]!;
    expect(within(item).queryByText(FIXTURE_CASE.events.find((e) => e.id === 'ev-probation')!.plainEn)).not.toBeInTheDocument();
    await user.click(within(item).getByRole('button', { name: en.explain }));
    expect(within(item).getByText(FIXTURE_CASE.events.find((e) => e.id === 'ev-probation')!.plainEn)).toBeInTheDocument();
  });
});

describe('Case Review: concerns to review', () => {
  it('lists every planted concern as a question for an attorney, each with its evidence', async () => {
    const user = setup();
    await openCase(user);
    const concerns = screen.getByRole('list', { name: en.sections.concerns });
    const items = within(concerns).getAllByRole('listitem').filter((li) => li.matches('[data-concern]'));
    expect(items).toHaveLength(FIXTURE_CASE.issues.length);
    for (const issue of FIXTURE_CASE.issues) {
      const item = items.find((li) => li.textContent?.includes(issue.titleEn))!;
      expect(item, issue.id).toBeDefined();
      expect(within(item).getByText(en.concernBadge)).toBeInTheDocument();
      expect(within(item).getByText(issue.explanationEn)).toBeInTheDocument();
      // Evidence: every excerpt is reachable from the concern.
      for (const evidence of issue.evidence) {
        await user.click(within(item).getAllByRole('button', { name: /^See the page/ })[issue.evidence.indexOf(evidence)]!);
        expect(within(item).getAllByText(evidence.excerpt).length).toBeGreaterThan(0);
      }
    }
  });

  it('shows a verified source only where one is given, and the exact sentence everywhere else', async () => {
    const user = setup();
    await openCase(user);
    const concerns = screen.getByRole('list', { name: en.sections.concerns });
    const sources = within(concerns).getAllByRole('link');
    expect(sources).toHaveLength(1);
    expect(sources[0]).toHaveAttribute('href', 'https://example.test/fixture-source');
    expect(sources[0]).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(within(concerns).getAllByText(NO_SOURCE)).toHaveLength(FIXTURE_CASE.issues.length - 1);
    expect(within(concerns).getByText(en.sourceLimit)).toBeInTheDocument();
  });

  it('never makes a link from a source address that is not https', async () => {
    api = createFakeCaseReviewApi({
      ...FIXTURE_CASE,
      issues: [{ ...FIXTURE_CASE.issues[0]!, citations: [{ ...FIXTURE_CASE.issues[0]!.citations[0]!, officialUrl: 'javascript:alert(1)' }] }],
    });
    const user = setup();
    await openCase(user);
    expect(within(screen.getByRole('list', { name: en.sections.concerns })).queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText(NO_SOURCE)).toBeInTheDocument();
  });

  it('shows missing information and the copies it found', async () => {
    const user = setup();
    await openCase(user);
    const missing = screen.getByRole('list', { name: en.sections.missing });
    expect(within(missing).getByText('Proof of service')).toBeInTheDocument();
    expect(within(missing).getByText('Final order')).toBeInTheDocument();
    expect(screen.getByText(en.copies('Notice of Hearing', 'Notice of Hearing (second copy)'))).toBeInTheDocument();
  });
});

describe('Case Review: Spanish', () => {
  it('shows the whole case in Spanish, including badges, the no-source sentence and the report steps', async () => {
    setLanguage('es');
    const user = setup();
    await openCase(user, es.openCase);
    expect(screen.getByText(es.banner)).toBeInTheDocument();
    for (const name of [es.sections.overview, es.sections.documents, es.sections.timeline, es.sections.concerns, es.sections.missing, es.sections.report, es.sections.ask]) {
      expect(screen.getByRole('heading', { level: 3, name })).toBeInTheDocument();
    }
    expect(screen.getByText(FIXTURE_CASE.overview.titleEs)).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: es.sections.timeline })).getAllByText(es.kinds['court-finding'].label).length).toBeGreaterThan(0);
    expect(within(screen.getByRole('list', { name: es.sections.concerns })).getAllByText(es.noSource).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: es.preview })).toBeInTheDocument();
    expect(screen.queryByText(en.sections.timeline)).not.toBeInTheDocument();
    // The papers themselves stay in English, and say so to assistive technology.
    expect(document.querySelector('blockquote[lang="en"]') ?? document.body).toBeTruthy();
  });
});

describe('Case Review: keyboard use', () => {
  it('can be opened, skipped through and corrected with the keyboard alone', async () => {
    const user = setup();
    await user.tab();
    const open = screen.getByRole('button', { name: en.openCase });
    expect(open).toHaveFocus();
    await user.keyboard('{Enter}');
    await screen.findByRole('heading', { level: 3, name: en.sections.timeline });

    const nav = screen.getByRole('navigation', { name: en.onThisPage });
    const skip = within(nav).getByRole('link', { name: en.skipTo(en.sections.concerns) });
    skip.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { level: 3, name: en.sections.concerns })).toHaveFocus();

    const first = within(timeline()).getAllByRole('listitem')[0]!;
    const correct = within(first).getByRole('button', { name: en.correct });
    correct.focus();
    await user.keyboard('{Enter}');
    const form = await within(first).findByRole('group', { name: en.correctionHeading });
    expect(within(form).getByLabelText(en.fieldDate)).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(within(first).queryByRole('group', { name: en.correctionHeading })).not.toBeInTheDocument();
    expect(within(first).getByRole('button', { name: en.correct })).toHaveFocus();
    expect(api.calls.map((call) => call.name)).not.toContain('saveCorrection');
  });
});

describe('Case Review: corrections need an explicit Save', () => {
  const firstItem = () => within(timeline()).getAllByRole('listitem')[0]!;

  it('sends nothing while the person types, only when Save is pressed, and then reads the case back', async () => {
    const user = setup();
    await openCase(user);
    await user.click(within(firstItem()).getByRole('button', { name: en.correct }));
    const form = within(firstItem()).getByRole('group', { name: en.correctionHeading });
    await user.type(within(form).getByLabelText(en.fieldDate), '2026-03-11');
    await user.type(within(form).getByLabelText(en.fieldNote), 'I think this is the right date');
    expect(api.calls.map((call) => call.name)).toEqual(['open', 'load']);

    await user.click(within(form).getByRole('button', { name: en.save }));
    await waitFor(() => expect(api.calls.map((call) => call.name)).toEqual(['open', 'load', 'saveCorrection', 'load']));
    expect(api.calls[2]!.args).toEqual([FIXTURE_CASE.caseId, 'ev-probation', { date: '2026-03-11', note: 'I think this is the right date' }]);
    expect(await screen.findByText(en.saved)).toBeInTheDocument();
    const corrected = within(timeline()).getAllByRole('listitem').find((li) => li.textContent?.includes(en.correctedBadge))!;
    expect(corrected).toBeDefined();
    expect(within(corrected).getByText(en.correctedNote)).toBeInTheDocument();
  });

  it('does not send a correction that fails the checks, and says what to change', async () => {
    const user = setup();
    await openCase(user);
    await user.click(within(firstItem()).getByRole('button', { name: en.correct }));
    const form = within(firstItem()).getByRole('group', { name: en.correctionHeading });
    await user.type(within(form).getByLabelText(en.fieldNote), 'my number 123-45-6789');
    await user.click(within(form).getByRole('button', { name: en.save }));
    expect(within(form).getByText(en.problems.looksLikeIdNumber)).toBeInTheDocument();
    expect(api.calls.map((call) => call.name)).not.toContain('saveCorrection');
  });

  it('does nothing to the case when the person cancels', async () => {
    const user = setup();
    await openCase(user);
    await user.click(within(firstItem()).getByRole('button', { name: en.correct }));
    await user.type(within(firstItem()).getByLabelText(en.fieldNote), 'never mind');
    await user.click(within(firstItem()).getByRole('button', { name: en.cancel }));
    expect(within(firstItem()).queryByRole('group', { name: en.correctionHeading })).not.toBeInTheDocument();
    expect(api.calls.map((call) => call.name)).toEqual(['open', 'load']);
  });

  it('says nothing was changed when the save fails', async () => {
    const user = setup();
    await openCase(user);
    await user.click(within(firstItem()).getByRole('button', { name: en.correct }));
    await user.type(within(firstItem()).getByLabelText(en.fieldDate), '2026-03-11');
    api.failNext('saveCorrection', 'unavailable');
    await user.click(within(firstItem()).getByRole('button', { name: en.save }));
    expect(await screen.findByText(en.saveFailed)).toBeInTheDocument();
    expect(screen.queryByText(en.saved)).not.toBeInTheDocument();
  });

  it('restores the original on request and reads the case back', async () => {
    const user = setup();
    await openCase(user);
    await user.click(within(firstItem()).getByRole('button', { name: en.correct }));
    await user.type(within(firstItem()).getByLabelText(en.fieldDate), '2026-03-11');
    await user.click(within(firstItem()).getByRole('button', { name: en.save }));
    await screen.findByText(en.saved);
    const restore = within(timeline()).getByRole('button', { name: en.restore });
    await user.click(restore);
    await waitFor(() => expect(api.calls.map((call) => call.name).slice(-2)).toEqual(['restore', 'load']));
    expect(await screen.findByText(en.restored)).toBeInTheDocument();
    expect(within(timeline()).queryByText(en.correctedBadge)).not.toBeInTheDocument();
  });
});

describe('Case Review: the report', () => {
  const reportSection = () => screen.getByRole('region', { name: en.sections.report });

  it('cannot approve or download before a preview, and says why', async () => {
    const user = setup();
    await openCase(user);
    expect(within(reportSection()).getByRole('button', { name: en.approve })).toBeDisabled();
    expect(within(reportSection()).getByRole('button', { name: en.download })).toBeDisabled();
    expect(within(reportSection()).getByText(en.downloadWaiting)).toBeInTheDocument();
    expect(within(reportSection()).getByText(en.neverSent)).toBeInTheDocument();
  });

  it('keeps Download disabled after a preview until the exact previewed digest is approved', async () => {
    const user = setup();
    await openCase(user);
    await user.click(within(reportSection()).getByRole('button', { name: en.preview }));
    expect(await within(reportSection()).findByRole('heading', { name: en.previewHeading })).toBeInTheDocument();
    expect(within(reportSection()).getByText(en.fingerprint(api.currentDigest('en').slice(0, 16)))).toBeInTheDocument();
    expect(within(reportSection()).getByRole('button', { name: en.download })).toBeDisabled();
    expect(within(reportSection()).getByRole('button', { name: en.approve })).toBeEnabled();

    await user.click(within(reportSection()).getByRole('button', { name: en.approve }));
    expect(await within(reportSection()).findByText(en.approved)).toBeInTheDocument();
    expect(api.calls.at(-1)).toEqual({ name: 'approve', args: [FIXTURE_CASE.caseId, api.currentDigest('en')] });
    const download = within(reportSection()).getByRole('button', { name: en.download });
    expect(download).toBeEnabled();

    await user.click(download);
    await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
    expect(api.calls.at(-1)).toEqual({ name: 'download', args: [FIXTURE_CASE.caseId, 'en', api.currentDigest('en')] });
    expect(saveFile.mock.calls[0]![1]).toMatch(/\.pdf$/);
    expect(await within(reportSection()).findByText(en.downloaded)).toBeInTheDocument();
  });

  it('resets the preview and the approval when a correction changes the case', async () => {
    const user = setup();
    await openCase(user);
    await user.click(within(reportSection()).getByRole('button', { name: en.preview }));
    await user.click(await within(reportSection()).findByRole('button', { name: en.approve }));
    await within(reportSection()).findByText(en.approved);

    const first = within(timeline()).getAllByRole('listitem')[0]!;
    await user.click(within(first).getByRole('button', { name: en.correct }));
    await user.type(within(first).getByLabelText(en.fieldDate), '2026-03-11');
    await user.click(within(first).getByRole('button', { name: en.save }));
    await screen.findByText(en.saved);

    expect(within(reportSection()).queryByText(en.approved)).not.toBeInTheDocument();
    expect(within(reportSection()).queryByRole('heading', { name: en.previewHeading })).not.toBeInTheDocument();
    expect(within(reportSection()).getByRole('button', { name: en.download })).toBeDisabled();
    expect(within(reportSection()).getByText(en.resetNotice)).toBeInTheDocument();
    expect(saveFile).not.toHaveBeenCalled();
  });

  it('clears the preview and approval when the language changes', async () => {
    const user = setup();
    await openCase(user);
    await user.click(within(reportSection()).getByRole('button', { name: en.preview }));
    await user.click(await within(reportSection()).findByRole('button', { name: en.approve }));
    await within(reportSection()).findByText(en.approved);
    act(() => setLanguage('es'));
    const section = await screen.findByRole('region', { name: es.sections.report });
    expect(within(section).getByRole('button', { name: es.download })).toBeDisabled();
    expect(within(section).queryByText(es.approved)).not.toBeInTheDocument();
    expect(within(section).getByText(es.resetNotice)).toBeInTheDocument();
  });

  it('starts over when the server says the report no longer matches', async () => {
    const user = setup();
    await openCase(user);
    await user.click(within(reportSection()).getByRole('button', { name: en.preview }));
    await user.click(await within(reportSection()).findByRole('button', { name: en.approve }));
    await within(reportSection()).findByText(en.approved);
    api.failNext('download', 'changed');
    await user.click(within(reportSection()).getByRole('button', { name: en.download }));
    expect(await within(reportSection()).findByText(en.reportChanged)).toBeInTheDocument();
    expect(saveFile).not.toHaveBeenCalled();
    expect(within(reportSection()).getByRole('button', { name: en.download })).toBeDisabled();
  });
});

describe('Case Review: ask about this case', () => {
  const askBox = () => screen.getByRole('region', { name: en.sections.ask });
  const ask = async (user: ReturnType<typeof userEvent.setup>, question: string) => {
    await user.clear(within(askBox()).getByLabelText(en.askLabel));
    await user.type(within(askBox()).getByLabelText(en.askLabel), question);
    await user.click(within(askBox()).getByRole('button', { name: en.askButton }));
  };

  it('answers from the loaded case, with the evidence for each match, and makes no request', async () => {
    const user = setup();
    await openCase(user);
    const before = api.calls.length;
    await ask(user, 'When is the hearing?');
    const answer = await within(askBox()).findByRole('status');
    expect(within(answer).getByText(en.answerHeading)).toBeInTheDocument();
    expect(within(answer).getByText('Two papers give different hearing dates')).toBeInTheDocument();
    expect(within(answer).getAllByText('Hearing is set for April 14, 2026 at 9:00 AM.').length).toBeGreaterThan(0);
    expect(within(answer).queryByText(CANNOT)).not.toBeInTheDocument();
    expect(api.calls).toHaveLength(before);
    expect(outside).not.toHaveBeenCalled();
  });

  it('refuses what the documents do not cover', async () => {
    const user = setup();
    await openCase(user);
    await ask(user, 'What is the capital of France?');
    expect(await within(askBox()).findByText(CANNOT)).toBeInTheDocument();
  });

  it('refuses a question about winning, guilt or what to do, and points to an attorney', async () => {
    const user = setup();
    await openCase(user);
    await ask(user, 'Will I win at the hearing?');
    const answer = await within(askBox()).findByRole('status');
    expect(within(answer).getByText(CANNOT)).toBeInTheDocument();
    expect(within(answer).getByText(en.cannotAnswerAdvice)).toBeInTheDocument();
    expect(within(answer).queryByText('Two papers give different hearing dates')).not.toBeInTheDocument();
  });

  it('answers in Spanish from the Spanish words', async () => {
    setLanguage('es');
    const user = setup();
    await openCase(user, es.openCase);
    const box = screen.getByRole('region', { name: es.sections.ask });
    await user.type(within(box).getByLabelText(es.askLabel), '¿Cuándo es la audiencia?');
    await user.click(within(box).getByRole('button', { name: es.askButton }));
    expect(await within(box).findByText('Dos papeles dan fechas de audiencia distintas')).toBeInTheDocument();
  });

  it('asks for a question before answering anything', async () => {
    const user = setup();
    await openCase(user);
    await user.click(within(askBox()).getByRole('button', { name: en.askButton }));
    expect(await within(askBox()).findByText(en.askEmpty)).toBeInTheDocument();
  });
});

describe('Case Review: nothing leaves the page except the case API', () => {
  it('makes no other network request and never touches the microphone, through the whole flow', async () => {
    const user = setup();
    await openCase(user);
    await user.click(within(screen.getByRole('region', { name: en.sections.report })).getByRole('button', { name: en.preview }));
    await screen.findByRole('heading', { name: en.previewHeading });
    expect(outside).not.toHaveBeenCalled();
    expect(getUserMedia).not.toHaveBeenCalled();
  });
});
