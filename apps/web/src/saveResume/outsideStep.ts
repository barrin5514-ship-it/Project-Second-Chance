/**
 * Marking a step done outside the app. The plan is read before the person is
 * asked, so the question is only put when it can be answered, and the answer is
 * written under the sign-in that was read: it cannot land in another account.
 */
import { buildActionPlan } from '../dashboard/planSteps';
import type { Language } from '../i18n/languages';
import type { OutsideStep } from '../myra/myraOutsideActivity';
import { currentPlan, notePlanRecorded } from './currentPlan';
import { AccountChanged, readPlanTicks, setPlanTick, SignedOut } from './saveResumeClient';

export interface ReadyStep {
  readonly step: OutsideStep;
  readonly subject: string;
  readonly sessionRef: string;
  readonly title: Record<Language, string>;
}

export type Prepared = ReadyStep | 'no-step' | 'already' | 'signed-out' | 'failed';
export type Recorded = 'saved' | 'changed' | 'signed-out' | 'failed';

export async function prepareOutsideStep(step: OutsideStep): Promise<Prepared> {
  const plan = currentPlan();
  const title = (lang: Language): string | undefined =>
    buildActionPlan({ kind: 'unavailable' }, lang, plan.kind).find((item) => item.id === step)?.title;
  const en = title('en');
  const es = title('es');
  if (en === undefined || es === undefined) return 'no-step';
  try {
    const found = await readPlanTicks(plan.subject);
    if (found.done.includes(step)) return 'already';
    return { step, subject: plan.subject, sessionRef: found.sessionRef, title: { en, es } };
  } catch (error) {
    return error instanceof SignedOut ? 'signed-out' : 'failed';
  }
}

export async function recordOutsideStep({ step, subject, sessionRef }: ReadyStep): Promise<Recorded> {
  try {
    await setPlanTick(subject, step, true, sessionRef);
  } catch (error) {
    if (error instanceof AccountChanged) return 'changed';
    return error instanceof SignedOut ? 'signed-out' : 'failed';
  }
  notePlanRecorded();
  return 'saved';
}
