export type DemoDocumentKind = 'PDF' | 'Screenshot' | 'Scanned page';

export interface DemoDocument {
  readonly name: string;
  readonly kind: DemoDocumentKind;
  readonly state: 'Reviewed and confirmed' | 'Not yet reviewed' | 'Needs a closer look';
}

export interface DemoCase {
  readonly id: string;
  readonly person: string;
  readonly situation: string;
  readonly title: string;
  readonly status: 'In progress' | 'Review needed' | 'Planning next steps';
  readonly progress: number;
  readonly nextStep: string;
  readonly documents: readonly DemoDocument[];
  readonly tasks: readonly { readonly label: string; readonly done: boolean }[];
  readonly resources: readonly string[];
  readonly activity: string;
}

/** Clearly fictional demonstration records. Never presented as real people or outcomes. */
export const DEMO_CASES: readonly DemoCase[] = [
  {
    id: 'jordan-employment',
    person: 'Jordan',
    situation: 'Employment',
    title: 'Employment denial review',
    status: 'In progress',
    progress: 60,
    nextStep: 'Review the background report and prepare questions for a consultation.',
    documents: [
      { name: 'Employment denial letter', kind: 'PDF', state: 'Reviewed and confirmed' },
      { name: 'Background report', kind: 'PDF', state: 'Not yet reviewed' },
      { name: 'Employment next-step notes', kind: 'Screenshot', state: 'Reviewed and confirmed' },
    ],
    tasks: [
      { label: 'Read the denial letter', done: true },
      { label: 'Check the background report', done: false },
      { label: 'Prepare consultation questions', done: false },
    ],
    resources: ['State legal-aid intake', 'Workforce reentry center'],
    activity: 'Employment denial letter added today.',
  },
  {
    id: 'marcus-court',
    person: 'Marcus',
    situation: 'Court appearance',
    title: 'Court notice and hearing preparation',
    status: 'Review needed',
    progress: 35,
    nextStep: 'Check the hearing date and location, then prepare questions for the public defender.',
    documents: [
      { name: 'Court hearing notice', kind: 'PDF', state: 'Reviewed and confirmed' },
      { name: 'Hearing instructions', kind: 'Screenshot', state: 'Needs a closer look' },
    ],
    tasks: [
      { label: 'Check the date and location', done: true },
      { label: 'Write down questions', done: false },
      { label: 'Plan arrival and transport', done: false },
    ],
    resources: ['Public defender office', 'Court self-help center'],
    activity: 'Hearing instructions added today.',
  },
  {
    id: 'taylor-expungement',
    person: 'Taylor',
    situation: 'Record expungement inquiry',
    title: 'Expungement information gathering',
    status: 'Planning next steps',
    progress: 45,
    nextStep: 'Ask a legal-aid organization whether this record may be eligible for relief.',
    documents: [
      { name: 'Fictional record summary', kind: 'PDF', state: 'Reviewed and confirmed' },
      { name: 'Illustrative expungement application', kind: 'PDF', state: 'Not yet reviewed' },
      { name: 'Legal-aid eligibility questions', kind: 'Screenshot', state: 'Not yet reviewed' },
    ],
    tasks: [
      { label: 'Gather the record summary', done: true },
      { label: 'Find a legal-aid clinic', done: false },
      { label: 'Prepare questions about eligibility', done: false },
    ],
    resources: ['Law school clinic', 'State bar referral service'],
    activity: 'Research task added today.',
  },
  {
    id: 'alex-reentry',
    person: 'Alex',
    situation: 'Reentry assistance',
    title: 'First weeks after release',
    status: 'In progress',
    progress: 70,
    nextStep: 'Confirm the next appointment and connect with a reentry resource.',
    documents: [
      { name: 'Release paperwork', kind: 'Scanned page', state: 'Reviewed and confirmed' },
      { name: 'Reentry resource directory', kind: 'PDF', state: 'Reviewed and confirmed' },
      { name: 'Personal action plan', kind: 'Screenshot', state: 'Not yet reviewed' },
    ],
    tasks: [
      { label: 'Review release paperwork', done: true },
      { label: 'Save reentry resources', done: true },
      { label: 'Confirm the next appointment', done: false },
    ],
    resources: ['Reentry center', 'Housing navigation line'],
    activity: 'Two tasks completed this week.',
  },
  {
    id: 'morgan-housing',
    person: 'Morgan',
    situation: 'Housing',
    title: 'Rental denial follow-up',
    status: 'Review needed',
    progress: 30,
    nextStep: 'Review the denial letter and ask a housing advocate about next steps.',
    documents: [
      { name: 'Rental denial letter', kind: 'PDF', state: 'Reviewed and confirmed' },
      { name: 'Illustrative housing application', kind: 'Screenshot', state: 'Needs a closer look' },
    ],
    tasks: [
      { label: 'Read the denial letter', done: true },
      { label: 'Contact a housing advocate', done: false },
      { label: 'Gather supporting documents', done: false },
    ],
    resources: ['Housing legal-aid project', 'Tenant support line'],
    activity: 'Rental denial letter added today.',
  },
  {
    id: 'cameron-probation',
    person: 'Cameron',
    situation: 'Probation requirements',
    title: 'Supervision appointments and tasks',
    status: 'In progress',
    progress: 55,
    nextStep: 'Confirm the next appointment and review the remaining conditions.',
    documents: [
      { name: 'Supervision instructions', kind: 'PDF', state: 'Reviewed and confirmed' },
      { name: 'Appointment notice', kind: 'Screenshot', state: 'Reviewed and confirmed' },
      { name: 'Questions about supervision conditions', kind: 'PDF', state: 'Not yet reviewed' },
    ],
    tasks: [
      { label: 'Review supervision instructions', done: true },
      { label: 'Confirm the appointment', done: true },
      { label: 'Prepare questions about conditions', done: false },
    ],
    resources: ['Public defender follow-up', 'Reentry support center'],
    activity: 'Appointment confirmed today.',
  },
] as const;
