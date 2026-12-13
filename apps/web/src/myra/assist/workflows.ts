/**
 * Myra's named, allow-listed walkthroughs: a short list of verified steps
 * (open a page, choose a sample document, point at or press a non-sensitive
 * control, then wait for the person). They use only pages, samples and
 * controls that already exist, only tier 0 actions, and no legal wording.
 *
 * Rules the engine enforces:
 *  - it runs only while the person has turned assistance on, and any
 *    revocation (switch off, urgent help, call ended, sign-in change, panel
 *    closed) clears it at once;
 *  - Myra can start a walkthrough and advance to the next step only after the
 *    previous step was verified by the app; she can never move past a wait
 *    step (the person presses Next step, or confirms Myra's request on a
 *    card); a step the app could not verify holds the walkthrough there
 *    until the person decides;
 *  - the person can stop at any time. State lives in memory only.
 */
import { LIVE_SECTIONS, type LiveSection } from '../liveJourneyActions';
import type { AssistAuthorization } from './authorization';
import { lookupDocumentType, type DocumentTypeId } from './documents';
import type { AssistRequest } from './policy';
import { lookupControl } from './registry';
import { doneResult, evidence, notDone } from './result';
import type { ActionResult, AssistToolName } from './types';

export type WorkflowName = 'court_notice_walkthrough' | 'employment_notice_walkthrough' | 'reentry_resources_walkthrough';

type Words = { readonly en: string; readonly es: string };

export type WorkflowStep =
  | { readonly kind: 'navigate'; readonly section: LiveSection }
  | { readonly kind: 'select-type'; readonly type: DocumentTypeId }
  | { readonly kind: 'press'; readonly control: string }
  | { readonly kind: 'point'; readonly control: string }
  /** The walkthrough pauses; only the person moves on. */
  | { readonly kind: 'wait'; readonly prompt: Words };

export interface WorkflowSpec {
  readonly name: WorkflowName;
  readonly label: Words;
  readonly steps: readonly WorkflowStep[];
}

const WAIT_READ: Words = {
  en: 'The sample is open. Look over the pages it lists. Press Next step when you are ready to check the details.',
  es: 'El ejemplo está abierto. Mire las páginas que muestra. Pulse Siguiente paso cuando esté listo para revisar los detalles.',
};
const WAIT_CHECK: Words = {
  en: 'Check each detail against the document yourself. Press Next step when you are ready for the summary.',
  es: 'Compare cada detalle con el propio documento. Pulse Siguiente paso cuando esté listo para el resumen.',
};
const WAIT_SUMMARY: Words = {
  en: 'This is the summary page. Read it at your own pace, then press Next step to finish.',
  es: 'Esta es la página de resumen. Léala a su ritmo y luego pulse Siguiente paso para terminar.',
};
const WAIT_TOPICS: Words = {
  en: 'These are the topics the Legal Support page lists. Choose one yourself, or ask Myra to open one. Press Next step to finish.',
  es: 'Estos son los temas que muestra la página de Apoyo legal. Elija uno usted mismo o pídale a Myra que abra uno. Pulse Siguiente paso para terminar.',
};

const documentWalkthrough = (type: DocumentTypeId): readonly WorkflowStep[] => [
  { kind: 'navigate', section: 'employment_notice' },
  { kind: 'select-type', type },
  { kind: 'wait', prompt: WAIT_READ },
  { kind: 'press', control: 'journey.next' },
  { kind: 'wait', prompt: WAIT_CHECK },
  { kind: 'press', control: 'journey.next' },
  { kind: 'wait', prompt: WAIT_SUMMARY },
];

const SPECS: readonly WorkflowSpec[] = [
  {
    name: 'court_notice_walkthrough',
    label: { en: 'Court hearing notice walkthrough', es: 'Recorrido del aviso de audiencia judicial' },
    steps: documentWalkthrough('court_hearing_notice'),
  },
  {
    name: 'employment_notice_walkthrough',
    label: { en: 'Employment notice walkthrough', es: 'Recorrido del aviso de empleo' },
    steps: documentWalkthrough('employment_notice'),
  },
  {
    name: 'reentry_resources_walkthrough',
    label: { en: 'Reentry appointment notice and resources walkthrough', es: 'Recorrido del aviso de cita de reintegración y los recursos' },
    steps: [
      ...documentWalkthrough('reentry_document').slice(0, 6),
      { kind: 'navigate', section: 'legal_support' },
      { kind: 'wait', prompt: WAIT_TOPICS },
    ],
  },
];

const REGISTRY: Readonly<Record<string, WorkflowSpec>> = Object.freeze(Object.fromEntries(SPECS.map((spec) => [spec.name, Object.freeze(spec)])));

export const WORKFLOW_NAMES: readonly WorkflowName[] = Object.freeze(SPECS.map((spec) => spec.name));

export function lookupWorkflow(name: unknown): WorkflowSpec | undefined {
  return typeof name === 'string' && Object.prototype.hasOwnProperty.call(REGISTRY, name) ? REGISTRY[name] : undefined;
}

const SECTION_ES: Record<string, string> = {
  dashboard: 'Panel',
  document_review: 'Revisión de documentos',
  employment_notice: 'Aviso de empleo',
  action_plan: 'Plan de acción',
  legal_support: 'Apoyo legal',
  court_records: 'Registros judiciales',
  privacy: 'Privacidad y sus datos',
  myra: 'Asistente Myra',
  case_review: 'Revisión del caso',
  settings: 'Configuración',
};

/** What a step does, in both languages, from existing labels only. */
export function stepLabel(step: WorkflowStep): Words {
  switch (step.kind) {
    case 'navigate':
      return { en: `Open ${LIVE_SECTIONS[step.section]!.label}`, es: `Abrir: ${SECTION_ES[step.section] ?? step.section}` };
    case 'select-type': {
      const type = lookupDocumentType(step.type)!;
      return { en: `Open the sample: ${type.label.en}`, es: `Abrir el ejemplo: ${type.label.es}` };
    }
    case 'press': {
      const control = lookupControl(step.control)!;
      return { en: `Press: ${control.label.en}`, es: `Pulsar: ${control.label.es}` };
    }
    case 'point': {
      const control = lookupControl(step.control)!;
      return { en: `Point at: ${control.label.en}`, es: `Señalar: ${control.label.es}` };
    }
    case 'wait':
      return step.prompt;
  }
}

export type StopReason = 'person' | 'myra' | 'revoked' | 'sign-out' | 'unmount';

export interface WorkflowState {
  /** running: a step is being checked or is verified; waiting: paused on a wait step; blocked: the app could not verify the step. */
  readonly status: 'idle' | 'running' | 'waiting' | 'blocked' | 'finished';
  readonly name: WorkflowName | null;
  /** Zero-based index of the current step. */
  readonly index: number;
  readonly total: number;
  readonly label: Words | null;
  readonly stepLabel: Words | null;
}

export interface WorkflowEngine {
  start(name: unknown): Promise<ActionResult>;
  /** `person` is the on-screen Next step button, or the person's Confirm on Myra's request. */
  next(by: 'myra' | 'person'): Promise<ActionResult>;
  status(): ActionResult;
  stop(reason: StopReason): ActionResult;
  state(): WorkflowState;
  subscribe(listener: (state: WorkflowState) => void): () => void;
  dispose(): void;
}

export interface WorkflowDeps {
  executor: { run(request: AssistRequest, grant: { granted: boolean; confirmed: boolean }): Promise<ActionResult> };
  auth: Pick<AssistAuthorization, 'isGranted' | 'subscribe'>;
}

const NOT_AUTHORISED =
  'The person has not turned on "Let Myra guide me around the site", so no walkthrough can run. Nothing changed. Do not turn it on for them.';

function toRequest(step: Exclude<WorkflowStep, { kind: 'wait' }>): AssistRequest | null {
  switch (step.kind) {
    case 'navigate':
      return { kind: 'navigate', section: step.section };
    case 'select-type':
      return { kind: 'select-document-type', type: step.type };
    case 'press': {
      const control = lookupControl(step.control);
      // A walkthrough only ever presses tier 0 controls that are approved for pressing.
      return control !== undefined && control.tier === 0 && control.actions.includes('press') ? { kind: 'press', control: step.control } : null;
    }
    case 'point':
      return { kind: 'highlight', control: step.control };
  }
}

export function createWorkflowEngine(deps: WorkflowDeps): WorkflowEngine {
  let spec: WorkflowSpec | null = null;
  let index = 0;
  let status: WorkflowState['status'] = 'idle';
  let verified = false;
  let busy = false;
  let generation = 0;
  let disposed = false;
  const listeners = new Set<(state: WorkflowState) => void>();

  const snapshot = (): WorkflowState => ({
    status,
    name: spec?.name ?? null,
    index: spec === null ? 0 : index,
    total: spec?.steps.length ?? 0,
    label: spec?.label ?? null,
    stepLabel: spec === null ? null : stepLabel(spec.steps[index]!),
  });
  const publish = (): void => {
    if (disposed) return;
    const now = snapshot();
    for (const listener of [...listeners]) listener(now);
  };
  const reset = (): void => {
    generation += 1;
    spec = null;
    index = 0;
    status = 'idle';
    verified = false;
    busy = false;
  };

  const stopAuth = deps.auth.subscribe((change) => {
    if (!change.granted && (spec !== null || status !== 'idle')) {
      reset();
      publish();
    }
  });

  const data = (extra: Record<string, unknown> = {}): Record<string, unknown> => {
    const here = spec === null ? null : spec.steps[index]!;
    const next = spec !== null && index + 1 < spec.steps.length ? stepLabel(spec.steps[index + 1]!).en : null;
    return {
      workflow: spec?.name ?? null,
      step: spec === null ? 0 : index + 1,
      stepsInTotal: spec?.steps.length ?? 0,
      stepLabel: here === null ? null : stepLabel(here).en,
      stepVerified: verified,
      waitingForPerson: status === 'waiting',
      nextStep: next,
      ...extra,
    };
  };

  /** Runs (or shows) one step. Returns the inner result for executor steps, null for a wait step. */
  async function runStep(at: number): Promise<{ inner: ActionResult | null; stale: boolean }> {
    const step = spec!.steps[at]!;
    index = at;
    const mine = generation;
    if (step.kind === 'wait') {
      verified = true;
      status = 'waiting';
      busy = false;
      publish();
      return { inner: null, stale: false };
    }
    verified = false;
    status = 'running';
    busy = true;
    publish();
    const request = toRequest(step);
    let inner: ActionResult;
    if (request === null) {
      inner = notDone('rejected', 'press_control', 'That step is not an approved, non-sensitive action. Nothing changed.');
    } else if (!deps.auth.isGranted()) {
      inner = notDone('rejected', 'press_control', NOT_AUTHORISED);
    } else {
      try {
        inner = await deps.executor.run(request, { granted: true, confirmed: false });
      } catch {
        inner = notDone('failed', 'press_control', 'The app hit a problem and could not confirm the result. Nothing is confirmed.');
      }
    }
    if (mine !== generation) return { inner, stale: true };
    busy = false;
    verified = inner.status === 'done';
    status = verified ? 'running' : 'blocked';
    publish();
    return { inner, stale: false };
  }

  const describe = (tool: AssistToolName, inner: ActionResult | null): ActionResult => {
    const total = spec!.steps.length;
    const label = stepLabel(spec!.steps[index]!).en;
    if (inner === null) {
      return doneResult(
        tool,
        `Step ${index + 1} of ${total} is on screen and the walkthrough is waiting for the person: "${label}" Do not go on until the person says they are ready; they press Next step, or you may ask them.`,
        evidence('workflow-state'),
        data(),
      );
    }
    if (inner.status === 'done') {
      return doneResult(
        tool,
        `Step ${index + 1} of ${total} is done and the app verified it: ${inner.detail}`,
        evidence('workflow-state'),
        data(),
      );
    }
    return notDone(
      'failed',
      tool,
      `Step ${index + 1} of ${total} did not verify: ${inner.detail} The walkthrough stays on this step and nothing further is confirmed. The person can press Next step to move on, or Stop.`,
    );
  };

  return {
    async start(name) {
      const action: AssistToolName = 'workflow_start';
      if (!deps.auth.isGranted()) return notDone('rejected', action, NOT_AUTHORISED);
      const wanted = lookupWorkflow(name);
      if (wanted === undefined) return notDone('rejected', action, 'That is not a walkthrough Myra can run. Nothing changed.');
      if (spec !== null && status !== 'finished') {
        return notDone('rejected', action, 'A walkthrough is already running. Ask the person whether to stop it first. Nothing changed.');
      }
      reset();
      spec = wanted;
      const { inner, stale } = await runStep(0);
      if (stale) return notDone('rejected', action, 'The walkthrough was stopped. Nothing is confirmed.');
      return describe(action, inner);
    },

    async next(by) {
      const action: AssistToolName = 'workflow_next';
      if (spec === null || status === 'idle') return notDone('rejected', action, 'No walkthrough is running. Nothing changed.');
      if (status === 'finished') return notDone('rejected', action, 'The walkthrough already finished. Nothing changed.');
      if (busy) return notDone('rejected', action, 'The app is still checking the previous step. Wait for its result. Nothing changed.');
      if (!deps.auth.isGranted()) return notDone('rejected', action, NOT_AUTHORISED);
      const here = spec.steps[index]!;
      if (by === 'myra') {
        if (!verified) {
          return notDone(
            'rejected',
            action,
            `Step ${index + 1} was not verified by the app, so the walkthrough will not move on. The person can press Next step to continue, or Stop. Nothing changed.`,
          );
        }
        if (here.kind === 'wait') {
          return notDone(
            'needs_confirmation',
            action,
            'The walkthrough is waiting for the person before the next step. The app is asking them to confirm. Nothing has changed yet. Do not say it moved on.',
          );
        }
      }
      if (index + 1 >= spec.steps.length) {
        status = 'finished';
        verified = true;
        publish();
        return doneResult(action, 'The walkthrough finished. The app confirmed it reached its last step.', evidence('workflow-state'), data({ finished: true }));
      }
      const { inner, stale } = await runStep(index + 1);
      if (stale) return notDone('rejected', action, 'The walkthrough was stopped. Nothing is confirmed.');
      return describe(action, inner);
    },

    status() {
      const action: AssistToolName = 'workflow_status';
      if (spec === null) {
        return doneResult(action, 'No walkthrough is running.', evidence('workflow-state'), { active: false });
      }
      return doneResult(
        action,
        status === 'finished'
          ? 'The walkthrough finished.'
          : `A walkthrough is running, on step ${index + 1} of ${spec.steps.length}${verified ? ', verified' : ', not verified'}.`,
        evidence('workflow-state'),
        data({ active: status !== 'finished', finished: status === 'finished' }),
      );
    },

    stop(_reason) {
      const action: AssistToolName = 'workflow_stop';
      const was = spec !== null;
      if (spec !== null || status !== 'idle') {
        reset();
        publish();
      }
      return doneResult(
        action,
        was ? 'The walkthrough was stopped. Nothing further will run.' : 'No walkthrough was running.',
        evidence('workflow-state'),
        { active: false },
      );
    },

    state: snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      stopAuth();
      reset();
      listeners.clear();
      disposed = true;
    },
  };
}
