/**
 * Myra's allow-list of addressable controls and the tier policy that governs
 * them. A control is only ever named by one of the stable ids below, which
 * match a `data-myra-control="<id>"` attribute in the page. Myra can never
 * send a selector, a label or any text to be found or clicked: an id that is
 * not in this table is rejected before the page is touched.
 *
 * TIER POLICY
 *   Tier 0 (non-sensitive, read-only or display-only UI): runs without asking
 *     each time, but only inside an assistance session the person turned on.
 *     When assistance is not on, it is shown as a confirm-first request.
 *   Tier 1 (anything that saves, edits, submits, deletes, marks done,
 *     copies or sends, or changes privacy, account or consent settings):
 *     ALWAYS asks first on the existing Confirm change card, granted or not.
 *   Unlisted: rejected.
 *
 * Adding a control is a deliberate edit to this table plus a test; stage 2
 * extends it. Never add: language switches, sign-in, account, consent,
 * upload, send/copy or password controls.
 */
import { LIVE_SECTIONS, type LiveSection } from '../liveJourneyActions';
import { REFERRAL_TOPICS, TOPIC_COPY } from '../../legal/topicReferrals';

export type Tier = 0 | 1;
export type ControlAction = 'highlight' | 'press';

/** How the app reads back that a press worked. A press without one cannot be reported done. */
export type PressVerify =
  /** A details element opened or closed, or aria-expanded flipped. */
  | { readonly kind: 'expanded' }
  /** The control now carries aria-current. */
  | { readonly kind: 'current' }
  /** Another registered element now carries data-myra-state === equals. */
  | { readonly kind: 'state'; readonly anchor: string; readonly equals: string }
  /** Stage 2: another registered element's data-myra-state is not what it was before the press. */
  | { readonly kind: 'changed'; readonly anchor: string }
  /** Stage 2: another registered element is now present and visible (an editor that opened). */
  | { readonly kind: 'appears'; readonly anchor: string };

export interface ControlSpec {
  readonly id: string;
  /** 'any' means any dashboard page; presence in the page is always checked too. */
  readonly pages: 'any' | readonly LiveSection[];
  readonly label: { readonly en: string; readonly es: string };
  readonly tier: Tier;
  /** What Myra may ask for. Highlighting is always allowed for a listed control; pressing only where listed. */
  readonly actions: readonly ControlAction[];
  readonly verify?: PressVerify;
}

export const TIER_POLICY = {
  0: {
    confirmation: 'Runs without asking only while the person has authorised assistance; not authorised: confirm first.',
    examples: 'open a section, point at a control, expand a read-only topic, switch a document tab',
  },
  1: {
    confirmation: 'Always asks on the Confirm change card, even inside an authorised assistance session.',
    examples: 'save, edit, submit, delete, mark done, copy or send, privacy/account/consent changes, upload',
  },
} as const;

const nav = (key: string, en: string, es: string): ControlSpec => ({
  id: `nav.${key}`,
  pages: 'any',
  label: { en: `${en} in the menu`, es: `${es} en el menú` },
  tier: 0,
  actions: ['highlight'],
});

const topic = (name: (typeof REFERRAL_TOPICS)[number]): ControlSpec => ({
  id: `legal.topic.${name}`,
  pages: ['legal_support'],
  label: { en: TOPIC_COPY.en[name].label, es: TOPIC_COPY.es[name].label },
  tier: 0,
  actions: ['highlight', 'press'],
  verify: { kind: 'expanded' },
});

const SPECS: readonly ControlSpec[] = [
  nav('home', 'Dashboard', 'Panel'),
  nav('documents', 'Documents', 'Documentos'),
  nav('action-plan', 'Action plan', 'Plan de acción'),
  nav('court-records', 'Court records help', 'Ayuda con registros judiciales'),
  nav('legal-support', 'Legal support', 'Apoyo legal'),
  nav('privacy', 'Privacy', 'Privacidad'),
  nav('settings', 'Settings', 'Configuración'),
  {
    id: 'home.task-cards',
    pages: ['dashboard'],
    label: { en: 'The task cards on the dashboard', es: 'Las tarjetas de tareas del panel' },
    tier: 0,
    actions: ['highlight'],
  },
  {
    id: 'docs.tab.employment',
    pages: ['employment_notice', 'document_review'],
    label: { en: 'Employment notice tab', es: 'Pestaña Aviso de empleo' },
    tier: 0,
    actions: ['highlight', 'press'],
    verify: { kind: 'current' },
  },
  {
    id: 'docs.tab.review',
    pages: ['employment_notice', 'document_review'],
    label: { en: 'Document review tab', es: 'Pestaña Revisión de documentos' },
    tier: 0,
    actions: ['highlight', 'press'],
    verify: { kind: 'current' },
  },
  {
    id: 'review.read-aloud',
    pages: ['document_review'],
    label: { en: 'Read the review aloud button', es: 'Botón para leer la revisión en voz alta' },
    tier: 0,
    actions: ['highlight'],
  },
  {
    id: 'review.save-correction',
    pages: ['document_review'],
    label: { en: 'Save correction button', es: 'Botón Guardar la corrección' },
    tier: 1,
    actions: ['highlight'],
  },
  {
    id: 'plan.step-list',
    pages: ['action_plan'],
    label: { en: 'Your list of action plan steps', es: 'Su lista de pasos del plan de acción' },
    tier: 0,
    actions: ['highlight'],
  },
  ...REFERRAL_TOPICS.map(topic),
  {
    id: 'privacy.clear-preview',
    pages: ['privacy'],
    label: { en: 'Clear the demonstration data button', es: 'Botón para borrar los datos de demostración' },
    tier: 1,
    actions: ['highlight', 'press'],
    verify: { kind: 'state', anchor: 'privacy.clear-status', equals: 'cleared' },
  },
  {
    // A read-back anchor, never pointed at or pressed by Myra.
    id: 'privacy.clear-status',
    pages: ['privacy'],
    label: { en: 'Result of clearing the demonstration data', es: 'Resultado de borrar los datos de demostración' },
    tier: 0,
    actions: [],
  },
  {
    id: 'myra.open-companion',
    pages: ['myra'],
    label: { en: 'The button that opens Myra', es: 'El botón que abre a Myra' },
    tier: 0,
    actions: ['highlight'],
  },
  {
    // Stage 3 (tour): the written guide's page region, so the tour can end on Myra's own section.
    id: 'myra.written-guide',
    pages: ['myra'],
    label: { en: 'Myra’s written guide', es: 'La guía escrita de Myra' },
    tier: 0,
    actions: ['highlight'],
  },
];

/**
 * Stage 2. Document types are chosen by select_document_type, so they are
 * point-only here. Saves are never pressable: a saved correction only happens
 * through save_field_value, which shows the exact value first.
 */
const REVIEW_KEYS = [
  { key: 'organization-name', en: 'organization name', es: 'nombre de la organización' },
  { key: 'case-number', en: 'case or reference number', es: 'número de caso o de referencia' },
  { key: 'court-name', en: 'court name', es: 'nombre del tribunal' },
] as const;
const DOCUMENT_PAGES = ['employment_notice', 'document_review'] as const;

const docType = (kind: string, en: string, es: string): ControlSpec => ({
  id: `docs.type.${kind}`,
  pages: ['employment_notice'],
  label: { en: `Open the ${en} sample`, es: `Abrir el ejemplo: ${es}` },
  tier: 0,
  actions: ['highlight'],
});

const STAGE2_SPECS: readonly ControlSpec[] = [
  docType('employment-notice', 'employment notice', 'aviso de empleo'),
  docType('court-notice', 'court hearing notice', 'aviso de audiencia judicial'),
  docType('appointment-notice', 'reentry appointment notice', 'aviso de cita de reintegración'),
  {
    // A read-back anchor: the kind of sample document that is open.
    id: 'docs.opened-type',
    pages: [...DOCUMENT_PAGES],
    label: { en: 'Which sample document is open', es: 'Qué documento de ejemplo está abierto' },
    tier: 0,
    actions: [],
  },
  {
    // A read-back anchor: which step of the document journey is showing.
    id: 'journey.step',
    pages: ['employment_notice'],
    label: { en: 'The step of the document walkthrough', es: 'El paso del recorrido del documento' },
    tier: 0,
    actions: [],
  },
  {
    id: 'journey.next',
    pages: ['employment_notice'],
    label: { en: 'The Continue button in the document steps', es: 'El botón Continuar de los pasos del documento' },
    tier: 0,
    actions: ['highlight', 'press'],
    verify: { kind: 'changed', anchor: 'journey.step' },
  },
  {
    id: 'journey.back',
    pages: ['employment_notice'],
    label: { en: 'The Back button in the document steps', es: 'El botón Atrás de los pasos del documento' },
    tier: 0,
    actions: ['highlight', 'press'],
    verify: { kind: 'changed', anchor: 'journey.step' },
  },
  ...REVIEW_KEYS.flatMap(({ key, en, es }): ControlSpec[] => [
    {
      id: `review.edit.${key}`,
      pages: [...DOCUMENT_PAGES],
      label: { en: `Button that opens the ${en} for editing`, es: `Botón que abre el ${es} para editarlo` },
      tier: 0,
      actions: ['highlight', 'press'],
      verify: { kind: 'appears', anchor: `review.input.${key}` },
    },
    {
      id: `review.input.${key}`,
      pages: [...DOCUMENT_PAGES],
      label: { en: `The ${en} box`, es: `El cuadro del ${es}` },
      tier: 0,
      actions: [],
    },
    {
      id: `review.field.${key}`,
      pages: [...DOCUMENT_PAGES],
      label: { en: `The ${en} detail`, es: `El detalle: ${es}` },
      tier: 0,
      actions: [],
    },
  ]),
  {
    id: 'employment.draft-text',
    pages: ['employment_notice'],
    label: { en: 'The response draft box', es: 'El cuadro del borrador de respuesta' },
    tier: 0,
    actions: [],
  },
  {
    id: 'employment.draft-status',
    pages: ['employment_notice'],
    label: { en: 'The response draft save status', es: 'El estado de guardado del borrador' },
    tier: 0,
    actions: [],
  },
];

const ALL_SPECS: readonly ControlSpec[] = [...SPECS, ...STAGE2_SPECS];

export const CONTROL_REGISTRY: Readonly<Record<string, ControlSpec>> = Object.freeze(
  Object.fromEntries(ALL_SPECS.map((spec) => [spec.id, Object.freeze(spec)])),
);

export const CONTROL_IDS: readonly string[] = Object.freeze(ALL_SPECS.map((spec) => spec.id));

export function isControlId(value: unknown): value is string {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CONTROL_REGISTRY, value);
}

export function lookupControl(value: unknown): ControlSpec | undefined {
  return isControlId(value) ? CONTROL_REGISTRY[value] : undefined;
}

/** Controls Myra may ask for with this action, in registry order. */
export function controlsForAction(action: ControlAction): readonly ControlSpec[] {
  return ALL_SPECS.filter((spec) => spec.actions.includes(action));
}

/** The named section for the address, or null for any page Myra cannot name. */
export function currentSection(pathname: string): LiveSection | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/myra') return 'myra';
  for (const [name, section] of Object.entries(LIVE_SECTIONS)) {
    if (section.path === path) return name;
  }
  return null;
}
