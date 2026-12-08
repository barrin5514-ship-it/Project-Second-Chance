/**
 * Child support notes for Georgia and Nebraska. Each line restates something on
 * the linked official page, read on 2026-12-08; nothing is added from memory.
 * The Spanish wording has not had a human translation review.
 */
import type { Language } from '../i18n/languages';

export type NoteSubject = 'change' | 'past-due' | 'trouble';
export type SupportPageId = 'ga-review' | 'ga-fatherhood' | 'ne-review' | 'ne-paying';

export interface SupportNote extends Readonly<Record<Language, string>> {
  readonly subject: NoteSubject;
  readonly source: SupportPageId;
}

export const NOTES_CHECKED_ON = '2026-12-08';

export const NOTE_SUBJECTS: readonly NoteSubject[] = ['change', 'past-due', 'trouble'];

export const CHILD_SUPPORT_SOURCES: Readonly<Record<SupportPageId, { readonly url: string; readonly title: string }>> = {
  'ga-review': {
    url: 'https://childsupport.georgia.gov/my-case/review-modification-support-order',
    title: 'Georgia: review and modification of a support order',
  },
  'ga-fatherhood': {
    url: 'https://childsupport.georgia.gov/programs-services/fatherhood-program',
    title: 'Georgia: Fatherhood program',
  },
  'ne-review': {
    url: 'https://dhhs.ne.gov/Pages/Child-Support-Review-and-Modification.aspx',
    title: 'Nebraska: request a change, review and modification',
  },
  'ne-paying': {
    url: 'https://dhhs.ne.gov/Pages/Child-Support-Parents-Who-Pay.aspx',
    title: 'Nebraska: parents who pay child support',
  },
};

const note = (subject: NoteSubject, source: SupportPageId, en: string, es: string): SupportNote => ({
  subject,
  source,
  en,
  es,
});

export const CHILD_SUPPORT_NOTES: readonly SupportNote[] = [
  note(
    'change',
    'ga-review',
    'You can ask Child Support Services to review your order. The amount may go up, go down or stay the same.',
    'Puede pedir a Child Support Services que revise su orden. La cantidad puede subir, bajar o quedar igual.',
  ),
  note(
    'change',
    'ga-review',
    'The person who asks pays a $100 fee, not refunded, when the review is done, unless they receive TANF or Medicaid or can show income of $1,000 a month or less before taxes.',
    'Quien la pide paga $100, sin reembolso, al terminar la revisión, salvo que reciba TANF o Medicaid o demuestre ingresos de $1,000 al mes o menos antes de impuestos.',
  ),
  note(
    'change',
    'ga-review',
    'It can take up to six months, longer if another state is involved. A review does not deal with custody or visits.',
    'Puede tardar hasta seis meses, más si interviene otro estado. La revisión no trata la custodia ni las visitas.',
  ),
  note(
    'change',
    'ga-review',
    'If the order was set or reviewed less than 36 months ago, other requirements apply.',
    'Si la orden se fijó o revisó hace menos de 36 meses, se aplican otros requisitos.',
  ),
  note(
    'change',
    'ne-review',
    'You have the right to ask for a review of your order. Without an open child support case, you apply for services at the same time.',
    'Tiene derecho a pedir que se revise su orden. Si no tiene un caso abierto, debe solicitar los servicios al mismo tiempo.',
  ),
  note(
    'change',
    'ne-review',
    'Both parents’ incomes are used with the state guidelines. The amount could go up, down or stay the same, and it may take up to six months.',
    'Se usan los ingresos de ambos padres según las guías estatales. La cantidad puede subir, bajar o quedar igual, y puede tardar hasta seis meses.',
  ),
  note(
    'change',
    'ne-review',
    'For a paper review application, send a written request to Child Support Enforcement, R&M Unit, PO Box 94728, Lincoln, NE 68509-4728. For a paper application for child support services, call 877-631-9973, option 2.',
    'Para una solicitud de revisión en papel, envíe una petición por escrito a Child Support Enforcement, R&M Unit, PO Box 94728, Lincoln, NE 68509-4728. Para una solicitud en papel de servicios de manutención, llame al 877-631-9973, opción 2.',
  ),
  note(
    'past-due',
    'ga-review',
    'A review does not change support that is already past due.',
    'La revisión no cambia la manutención que ya está atrasada.',
  ),
  note(
    'past-due',
    'ne-paying',
    'Unpaid support does not go away when the child turns 19, or because of bankruptcy, jail or a move to another state.',
    'La manutención no pagada no desaparece cuando el hijo cumple 19 años, ni por bancarrota, cárcel o mudanza a otro estado.',
  ),
  note(
    'past-due',
    'ne-paying',
    'Nebraska sets no time limit for collecting past-due support.',
    'Nebraska no pone un plazo para cobrar la manutención atrasada.',
  ),
  note(
    'trouble',
    'ga-fatherhood',
    'The Fatherhood program is voluntary help for parents who pay support, with job search, job training, GED and driver’s license reinstatement. It needs an open case and established paternity. Call 877-423-4746, option 3.',
    'El programa Fatherhood es ayuda voluntaria para quienes pagan manutención: búsqueda de empleo, capacitación, GED y restitución de la licencia de conducir. Requiere un caso abierto y paternidad establecida. Llame al 877-423-4746, opción 3.',
  ),
  note(
    'trouble',
    'ga-fatherhood',
    'Falling behind can lead to license suspension. The notice gives a chance to ask for a hearing about it.',
    'Atrasarse puede llevar a la suspensión de licencias. El aviso da la oportunidad de pedir una audiencia.',
  ),
  note(
    'trouble',
    'ga-fatherhood',
    'The agency also offers re-entry services to parents in prison who owe support.',
    'La agencia también ofrece servicios de reintegración a padres encarcelados que deben manutención.',
  ),
  note(
    'trouble',
    'ne-paying',
    'Give the agency your real financial information so an order can be set at a realistic amount, and tell it and the court when your job or income changes.',
    'Dé a la agencia su información financiera real para que la orden se fije en una cantidad realista, y avise a la agencia y al tribunal cuando cambien su trabajo o ingresos.',
  ),
  note(
    'trouble',
    'ne-paying',
    'The agency works for the State of Nebraska. It does not represent either parent.',
    'La agencia representa al Estado de Nebraska. No representa a ninguno de los padres.',
  ),
];
