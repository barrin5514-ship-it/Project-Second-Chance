/**
 * Myra's website tour, as data. A tour is a list of stops; a stop names a
 * section she may open, a registered control she may point at on that page,
 * and narration. The narration is not written here: it is picked from the
 * app's own approved English and Spanish copy (the catalogs), so a tour can
 * never say something the rest of the app does not already say. Nothing in
 * this file touches the page; the controller runs each stop through the
 * assistance executor, which reads the effect back.
 *
 * To add a stop: add it here, point it at a registered control (or none),
 * and let the tests check it. Never add a control that saves, edits, sends,
 * uploads or deletes.
 */
import type { AssistLanguage } from '../assist/types';
import { en, type Messages } from '../../i18n/messages/en';
import { es } from '../../i18n/messages/es';
import type { LiveSection } from '../liveJourneyActions';

export type TourId = 'site_tour' | 'guided_demo';

/** Which part of the presentation a guided-demo stop belongs to (for the timing hints). */
export type DemoGroup = 'intro' | 'dashboard' | 'documents' | 'plan' | 'legal' | 'wrap';

export interface TourStop {
  readonly id: string;
  /** The section to open and read back; null for a narration-only stop (introduction, wrap-up). */
  readonly section: LiveSection | null;
  /** A registered control id to point at on that page; null for none. */
  readonly control: string | null;
  /** Short title for the progress line, from the catalog. */
  readonly title: (t: Messages) => string;
  /** Whole catalog strings, in order. A heading may carry one added full stop. */
  readonly narration: (t: Messages) => readonly string[];
  /** Timing hint, and how long the guided demo stays on this stop before moving on by itself. */
  readonly seconds: number;
  readonly group: DemoGroup;
}

export interface TourDefinition {
  readonly id: TourId;
  /** True: the app moves on by itself after each stop's timing hint (the person can still pause, go back or stop). */
  readonly autoAdvance: boolean;
  readonly stops: readonly TourStop[];
}

const dot = (heading: string): string => `${heading}.`;

const intro = (t: Messages): readonly string[] => [t.companion.intro, t.companion.disclosure];
const dashboardCards = (t: Messages): readonly string[] => [
  dot(t.dashboardHome.reviewHeading),
  t.dashboardHome.reviewBody,
  dot(t.dashboardHome.planHeading),
  t.dashboardHome.planBody,
  dot(t.dashboardHome.supportHeading),
  t.dashboardHome.supportBody,
];
const review = (t: Messages): readonly string[] => [dot(t.dashboardGuidance.steps[1]!.title), t.dashboardGuidance.steps[1]!.body];
const employment = (t: Messages): readonly string[] => [dot(t.dashboard.nav.employment), dot(t.dashboardHome.walkthroughCta)];
const plan = (t: Messages): readonly string[] => [dot(t.dashboardGuidance.steps[2]!.title), t.dashboardGuidance.steps[2]!.body];
const legal = (t: Messages): readonly string[] => [dot(t.dashboardGuidance.steps[3]!.title), t.dashboardGuidance.steps[3]!.body];
const court = (t: Messages): readonly string[] => [dot(t.dashboardHome.courtHeading), t.dashboardHome.courtBody];
const privacy = (t: Messages): readonly string[] => [dot(t.dashboardGuidance.steps[4]!.title), t.dashboardGuidance.steps[4]!.body];
const wrapUp = (t: Messages): readonly string[] => [dot(t.dashboardHome.limitsHeading), ...t.dashboardHome.limits];

const stop = (
  id: string,
  group: DemoGroup,
  section: LiveSection | null,
  control: string | null,
  seconds: number,
  title: (t: Messages) => string,
  narration: (t: Messages) => readonly string[],
): TourStop => ({ id, group, section, control, seconds, title, narration });

const titles = {
  home: (t: Messages) => t.dashboard.titles.home,
  review: (t: Messages) => t.dashboard.titles.review,
  employment: (t: Messages) => t.dashboard.titles.employment,
  plan: (t: Messages) => t.dashboard.titles['action-plan'],
  court: (t: Messages) => t.dashboard.titles['court-records'],
  legal: (t: Messages) => t.dashboard.titles['legal-support'],
  privacy: (t: Messages) => t.dashboard.titles.privacy,
  myra: (t: Messages) => t.dashboard.titles.assistant,
};

/** The website tour: one stop for each section Myra may open. The person moves on (or Myra does, when asked). */
const SITE_TOUR: TourDefinition = {
  id: 'site_tour',
  autoAdvance: false,
  stops: [
    stop('dashboard', 'dashboard', 'dashboard', 'home.task-cards', 30, titles.home, dashboardCards),
    stop('document_review', 'documents', 'document_review', 'docs.tab.review', 30, titles.review, review),
    stop('employment_notice', 'documents', 'employment_notice', 'docs.tab.employment', 30, titles.employment, employment),
    stop('action_plan', 'plan', 'action_plan', 'plan.step-list', 30, titles.plan, plan),
    stop('legal_support', 'legal', 'legal_support', 'nav.legal-support', 30, titles.legal, legal),
    stop('court_records', 'legal', 'court_records', 'nav.court-records', 30, titles.court, court),
    stop('privacy', 'legal', 'privacy', 'nav.privacy', 30, titles.privacy, privacy),
    stop('myra', 'wrap', 'myra', 'myra.written-guide', 30, titles.myra, intro),
  ],
};

/**
 * The presentation sequence, about four minutes: introduction, dashboard
 * (~30 s), document assistance (~90 s), action plan (~45 s), legal help
 * (~30 s), wrap-up. Fictional data only; it opens pages and points at
 * things and fills in nothing. Choosing a document type belongs between the
 * two document stops once that action exists (stage 2); until then this
 * sequence only points at the two document tabs.
 */
const GUIDED_DEMO: TourDefinition = {
  id: 'guided_demo',
  autoAdvance: true,
  stops: [
    stop('demo.intro', 'intro', null, null, 20, (t) => t.companion.title, intro),
    stop('demo.dashboard', 'dashboard', 'dashboard', 'home.task-cards', 30, titles.home, dashboardCards),
    stop('demo.review', 'documents', 'document_review', 'docs.tab.review', 30, titles.review, review),
    stop('demo.employment', 'documents', 'employment_notice', 'docs.tab.employment', 60, titles.employment, employment),
    stop('demo.plan', 'plan', 'action_plan', 'plan.step-list', 45, titles.plan, plan),
    stop('demo.legal', 'legal', 'legal_support', 'nav.legal-support', 30, titles.legal, legal),
    stop('demo.wrap', 'wrap', null, null, 25, (t) => t.dashboardHome.limitsHeading, wrapUp),
  ],
};

export const TOURS: Readonly<Record<TourId, TourDefinition>> = Object.freeze({
  site_tour: SITE_TOUR,
  guided_demo: GUIDED_DEMO,
});

export const TOUR_IDS: readonly TourId[] = Object.freeze(Object.keys(TOURS) as TourId[]);

export function isTourId(value: unknown): value is TourId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(TOURS, value);
}

const CATALOGS: Readonly<Record<AssistLanguage, Messages>> = { en, es };

/** The narration as the catalog's own whole strings, in order. */
export function narrationParts(stopToTell: TourStop, lang: AssistLanguage): readonly string[] {
  return stopToTell.narration(CATALOGS[lang]);
}

export function narrationFor(stopToTell: TourStop, lang: AssistLanguage): string {
  return narrationParts(stopToTell, lang).join(' ');
}

export function titleFor(stopToTell: TourStop, lang: AssistLanguage): string {
  return stopToTell.title(CATALOGS[lang]);
}

/** Total and per-part timing hints for the guided demo, in seconds. */
export function demoSeconds(): { total: number; byGroup: Record<DemoGroup, number> } {
  const byGroup: Record<DemoGroup, number> = { intro: 0, dashboard: 0, documents: 0, plan: 0, legal: 0, wrap: 0 };
  for (const entry of GUIDED_DEMO.stops) byGroup[entry.group] += entry.seconds;
  return { total: Object.values(byGroup).reduce((sum, seconds) => sum + seconds, 0), byGroup };
}
