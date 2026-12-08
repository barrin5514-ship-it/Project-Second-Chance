/**
 * Urgent help lines. Every number was read on the organisation's or agency's own
 * page on 2026-12-07; recheck them before any use beyond this demonstration.
 */
import type { Language } from '../i18n/languages';
import type { UrgentConcern } from './detectUrgentConcern';

export interface UrgentResource {
  readonly id: string;
  readonly concerns: readonly UrgentConcern[];
  readonly name: Readonly<Record<Language, string>>;
  readonly about: Readonly<Record<Language, string>>;
  readonly actions: readonly { readonly href: string; readonly label: Readonly<Record<Language, string>> }[];
  /** The official page; 911 has none here. */
  readonly page: string | null;
}

export const URGENT_RESOURCES: readonly UrgentResource[] = [
  {
    id: '911',
    concerns: ['danger'],
    name: { en: 'Emergency: 911', es: 'Emergencia: 911' },
    about: {
      en: 'Police, fire or an ambulance, when someone is in danger now.',
      es: 'Policía, bomberos o ambulancia, cuando alguien corre peligro ahora.',
    },
    actions: [{ href: 'tel:911', label: { en: 'Call 911', es: 'Llamar al 911' } }],
    page: null,
  },
  {
    id: '988',
    concerns: ['self-harm'],
    name: { en: '988 Suicide & Crisis Lifeline', es: 'Línea 988 de Prevención del Suicidio y Crisis' },
    about: {
      en: 'Free, confidential support, any time, for a crisis or thoughts of suicide. In Spanish: call and press 2, or text AYUDA.',
      es: 'Apoyo gratuito y confidencial, a cualquier hora, ante una crisis o pensamientos de suicidio. En español: llame y marque 2, o envíe AYUDA por texto.',
    },
    actions: [
      { href: 'tel:988', label: { en: 'Call 988', es: 'Llamar al 988' } },
      { href: 'sms:988', label: { en: 'Text 988', es: 'Enviar texto al 988' } },
    ],
    page: 'https://988lifeline.org/',
  },
  {
    id: 'domestic-violence',
    concerns: ['partner-abuse'],
    name: { en: 'National Domestic Violence Hotline', es: 'Línea Nacional contra la Violencia Doméstica' },
    about: {
      en: 'Free, confidential, any time, if a partner or someone at home hurts, threatens or controls you. Text START to 88788.',
      es: 'Gratuita, confidencial, a cualquier hora, si su pareja o alguien en casa le lastima, amenaza o controla. Envíe START al 88788.',
    },
    actions: [
      { href: 'tel:18007997233', label: { en: 'Call 800-799-7233', es: 'Llamar al 800-799-7233' } },
      { href: 'sms:88788', label: { en: 'Text 88788', es: 'Enviar texto al 88788' } },
    ],
    page: 'https://www.thehotline.org/',
  },
  {
    id: 'childhelp',
    concerns: ['child-abuse'],
    name: { en: 'Childhelp National Child Abuse Hotline', es: 'Línea Nacional Childhelp contra el Maltrato Infantil' },
    about: {
      en: 'Talk about a child being hurt, or about being hurt yourself. Text GO to the same number.',
      es: 'Para hablar de un niño que sufre daño, o si usted lo sufre. Envíe GO por texto al mismo número.',
    },
    actions: [
      { href: 'tel:18004224453', label: { en: 'Call 800-422-4453', es: 'Llamar al 800-422-4453' } },
      { href: 'sms:18004224453', label: { en: 'Text 800-422-4453', es: 'Enviar texto al 800-422-4453' } },
    ],
    page: 'https://childhelphotline.org/',
  },
  {
    id: 'georgia',
    concerns: ['child-abuse'],
    name: { en: 'Georgia: report child abuse or neglect', es: 'Georgia: denunciar maltrato o descuido infantil' },
    about: {
      en: 'Georgia Division of Family and Children Services. Reports are taken day and night.',
      es: 'División de Servicios para Familias y Niños de Georgia. Reciben denuncias de día y de noche. La página está en inglés.',
    },
    actions: [{ href: 'tel:18554224453', label: { en: 'Call 855-422-4453', es: 'Llamar al 855-422-4453' } }],
    page: 'https://dfcs.georgia.gov/services/child-abuse-neglect',
  },
  {
    id: 'nebraska',
    concerns: ['child-abuse'],
    name: { en: 'Nebraska: report child abuse or neglect', es: 'Nebraska: denunciar maltrato o descuido infantil' },
    about: {
      en: 'Nebraska Child Abuse and Neglect Hotline, run by the Department of Health and Human Services.',
      es: 'Línea de Maltrato y Descuido Infantil de Nebraska, del Departamento de Salud y Servicios Humanos. La página está en inglés.',
    },
    actions: [{ href: 'tel:18006521999', label: { en: 'Call 800-652-1999', es: 'Llamar al 800-652-1999' } }],
    page: 'https://dhhs.ne.gov/Pages/Child-Abuse.aspx',
  },
];

/** The matching help first; the rest stay in their usual order. */
export function urgentResourcesFor(concern: UrgentConcern | null): readonly UrgentResource[] {
  if (concern === null) return URGENT_RESOURCES;
  const matching = URGENT_RESOURCES.filter((resource) => resource.concerns.includes(concern));
  return [...matching, ...URGENT_RESOURCES.filter((resource) => !matching.includes(resource))];
}
