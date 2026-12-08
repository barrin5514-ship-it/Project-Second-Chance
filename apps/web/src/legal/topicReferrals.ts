/**
 * Official pages for the legal topics a person may bring up. The app does not
 * explain the law on these; it points to courts, agencies and the national
 * hotline, and says what each page does not do. Every address was opened and
 * read on 2026-12-08. The Spanish wording has not had a human translation review.
 *
 * `apps/server/src/legal/topicDirectory.ts` carries the same wording so these
 * pages can be saved to an account; a test fails if the two drift apart.
 */
import type { SupportResource } from '../dashboard/legalSupportCopy';
import type { Language } from '../i18n/languages';

export const REFERRAL_TOPICS = [
  'child-support',
  'custody',
  'juvenile',
  'protective-orders',
  'guardianship',
  'divorce',
  'debt',
  'disability',
  'housing',
  'court-papers',
  'criminal',
  'immigration',
  'other',
] as const;

export type ReferralTopic = (typeof REFERRAL_TOPICS)[number];

export interface ReferralPage {
  readonly sourceId: string;
  readonly jurisdiction: 'US' | 'GA' | 'NE';
  readonly topics: readonly ReferralTopic[];
  readonly en: SupportResource;
  readonly es: SupportResource;
}

const IN_ENGLISH = 'Página en inglés.';

type Words = readonly [title: string, official: string, description: string, bestFor: string, limitation: string];

function page(
  sourceId: string,
  jurisdiction: ReferralPage['jurisdiction'],
  topics: readonly ReferralTopic[],
  url: string,
  en: Words,
  es: Words,
  spanishUrl?: string,
): ReferralPage {
  const resource = ([title, official, description, bestFor, limitation]: Words, at: string): SupportResource => ({
    title,
    official,
    url: at,
    description,
    bestFor,
    limitation,
  });
  return {
    sourceId,
    jurisdiction,
    topics,
    en: resource(en, url),
    es: spanishUrl === undefined ? { ...resource(es, url), pageNote: IN_ENGLISH } : resource(es, spanishUrl),
  };
}

export const REFERRAL_PAGES: readonly ReferralPage[] = [
  page(
    'ref-ga-child-support',
    'GA',
    ['child-support'],
    'https://childsupport.georgia.gov/',
    [
      'Georgia Child Support Services',
      'Georgia Department of Human Services',
      'Georgia’s child support agency. Its site explains how a case is set up and lets people open a case, ask for a review of an order and make payments.',
      'Opening a child support case or asking for an order to be reviewed in Georgia.',
      'It runs the child support program. It is not your lawyer.',
    ],
    [
      'Servicios de manutención de menores de Georgia',
      'Departamento de Servicios Humanos de Georgia',
      'La agencia de manutención de menores de Georgia. El sitio explica cómo se abre un caso y permite abrirlo, pedir la revisión de una orden y hacer pagos.',
      'Abrir un caso de manutención o pedir la revisión de una orden en Georgia.',
      'Administra el programa de manutención. No es su abogado.',
    ],
  ),
  page(
    'ref-ne-child-support',
    'NE',
    ['child-support'],
    'https://dhhs.ne.gov/Pages/Child-Support.aspx',
    [
      'Nebraska Child Support',
      'Nebraska Department of Health and Human Services',
      'The state program for parents who pay and parents or caretakers who receive support, including how to apply and how to ask for a change to a court order.',
      'Applying for services or asking about changing an order in Nebraska.',
      'It runs the child support program. It is not your lawyer.',
    ],
    [
      'Manutención de menores de Nebraska',
      'Departamento de Salud y Servicios Humanos de Nebraska',
      'El programa estatal para quienes pagan y quienes reciben manutención, con cómo solicitar servicios y cómo pedir un cambio de una orden judicial.',
      'Solicitar servicios o preguntar cómo cambiar una orden en Nebraska.',
      'Administra el programa de manutención. No es su abogado.',
    ],
  ),
  page(
    'ref-ga-custody',
    'GA',
    ['custody'],
    'https://georgiacourts.gov/a2j/self-help-resources/family-law/child-custody/',
    [
      'Georgia Courts: child custody',
      'Georgia Courts self-help, written by Georgia Legal Aid',
      'Explains physical and legal custody, and sole and joint custody, in Georgia.',
      'Understanding custody words before talking to the court or a lawyer.',
      'General information. A judge decides custody.',
    ],
    [
      'Tribunales de Georgia: custodia de menores',
      'Autoayuda de los Tribunales de Georgia, escrita por Georgia Legal Aid',
      'Explica la custodia física y legal, y la custodia exclusiva y compartida, en Georgia.',
      'Entender los términos antes de hablar con el tribunal o un abogado.',
      'Información general. Un juez decide la custodia.',
    ],
  ),
  page(
    'ref-ne-families',
    'NE',
    ['custody', 'divorce', 'child-support'],
    'https://nebraskajudicial.gov/self-help/families-children',
    [
      'Nebraska Courts: families and children',
      'Nebraska Judicial Branch',
      'Court instructions and forms for family matters, including divorce, paternity, changing custody or child support, and protection orders.',
      'Finding Nebraska family court forms.',
      'The court says the forms may not fit every case and urges talking to a lawyer.',
    ],
    [
      'Tribunales de Nebraska: familias y menores',
      'Rama Judicial de Nebraska',
      'Instrucciones y formularios judiciales para asuntos de familia, como divorcio, paternidad, cambios de custodia o manutención y órdenes de protección.',
      'Encontrar formularios de familia en Nebraska.',
      'El tribunal advierte que los formularios pueden no servir en todos los casos y recomienda consultar a un abogado.',
    ],
  ),
  page(
    'ref-ne-juvenile',
    'NE',
    ['juvenile'],
    'https://nebraskajudicial.gov/courts/separate-juvenile-courts',
    [
      'Nebraska juvenile courts',
      'Nebraska Judicial Branch',
      'Says which courts hear juvenile matters: separate juvenile courts in Douglas, Lancaster and Sarpy counties, and county courts elsewhere.',
      'Finding which Nebraska court handles a juvenile matter.',
      'It does not explain a particular case and is not a place to search records.',
    ],
    [
      'Tribunales de menores de Nebraska',
      'Rama Judicial de Nebraska',
      'Indica qué tribunales ven asuntos de menores: tribunales especiales en los condados de Douglas, Lancaster y Sarpy, y los tribunales de condado en el resto.',
      'Saber qué tribunal de Nebraska atiende un asunto de menores.',
      'No explica un caso concreto y no sirve para buscar registros.',
    ],
  ),
  page(
    'ref-ga-defender',
    'GA',
    ['juvenile', 'criminal'],
    'https://www.gapubdef.org/',
    [
      'Georgia Public Defender Council',
      'Georgia Public Defender Council',
      'Helps you find your public defender in Georgia and gives a client support phone line.',
      'Someone facing a charge who cannot hire a lawyer.',
      'A court decides who gets a public defender.',
    ],
    [
      'Consejo de Defensores Públicos de Georgia',
      'Georgia Public Defender Council',
      'Ayuda a encontrar a su defensor público en Georgia y ofrece un teléfono de apoyo.',
      'Alguien acusado que no puede pagar un abogado.',
      'Un tribunal decide quién recibe un defensor público.',
    ],
  ),
  page(
    'ref-dv-hotline',
    'US',
    ['protective-orders'],
    'https://www.thehotline.org/',
    [
      'National Domestic Violence Hotline',
      'National Domestic Violence Hotline',
      'Free, confidential help for people hurt, threatened or controlled by a partner or someone at home.',
      'Safety planning and finding local help.',
      'It is not a court and cannot give you an order.',
    ],
    [
      'Línea Nacional contra la Violencia Doméstica',
      'National Domestic Violence Hotline',
      'Ayuda gratuita y confidencial para personas lastimadas, amenazadas o controladas por su pareja o alguien en casa.',
      'Hacer un plan de seguridad y encontrar ayuda local.',
      'No es un tribunal y no puede darle una orden.',
    ],
    'https://espanol.thehotline.org/',
  ),
  page(
    'ref-ga-family-violence',
    'GA',
    ['protective-orders'],
    'https://gcfv.georgia.gov/',
    [
      'Georgia Commission on Family Violence',
      'Georgia Commission on Family Violence',
      'A state commission whose site lists Georgia and national family violence hotlines and certified domestic violence programs.',
      'Finding a domestic violence program in Georgia.',
      'It does not issue protective orders.',
    ],
    [
      'Comisión de Violencia Familiar de Georgia',
      'Georgia Commission on Family Violence',
      'Comisión estatal cuyo sitio indica las líneas de ayuda de Georgia y nacionales y los programas certificados contra la violencia doméstica.',
      'Encontrar un programa contra la violencia doméstica en Georgia.',
      'No dicta órdenes de protección.',
    ],
  ),
  page(
    'ref-ne-protection',
    'NE',
    ['protective-orders'],
    'https://nebraskajudicial.gov/administration/self-represented-litigant-resources/protection-order-domestic-violence',
    [
      'Nebraska Courts: protection orders',
      'Nebraska Judicial Branch',
      'Explains the kinds of protection orders and gives the court forms and steps for domestic violence.',
      'Asking a Nebraska court for a protection order.',
      'A judge decides. Local court rules may add steps.',
    ],
    [
      'Tribunales de Nebraska: órdenes de protección',
      'Rama Judicial de Nebraska',
      'Explica los tipos de órdenes de protección y da los formularios y pasos del tribunal en casos de violencia doméstica.',
      'Pedir una orden de protección a un tribunal de Nebraska.',
      'Un juez decide. Las reglas locales pueden añadir pasos.',
    ],
  ),
  page(
    'ref-ga-probate-forms',
    'GA',
    ['guardianship'],
    'https://gaprobate.gov/standard-forms/',
    [
      'Georgia Probate Court forms',
      'Council of Probate Court Judges of Georgia',
      'The recommended probate court forms, including petitions about guardians and conservators.',
      'Finding a Georgia guardianship form.',
      'Forms only. It does not say which one fits you.',
    ],
    [
      'Formularios del Tribunal Testamentario de Georgia',
      'Consejo de Jueces del Tribunal Testamentario de Georgia',
      'Los formularios recomendados del tribunal testamentario, incluidas las peticiones sobre tutores y curadores.',
      'Encontrar un formulario de tutela en Georgia.',
      'Solo formularios. No dice cuál le corresponde.',
    ],
  ),
  page(
    'ref-ne-guardianship',
    'NE',
    ['guardianship'],
    'https://nebraskajudicial.gov/administration/public/guardianship-and-conservatorship-information',
    [
      'Nebraska Courts: guardianship and conservatorship',
      'Nebraska Judicial Branch',
      'Explains what guardians and conservators do and that a petition is filed with the county court.',
      'Understanding guardianship in Nebraska.',
      'A judge decides whether to appoint someone.',
    ],
    [
      'Tribunales de Nebraska: tutela y curatela',
      'Rama Judicial de Nebraska',
      'Explica qué hacen los tutores y curadores y que la petición se presenta en el tribunal del condado.',
      'Entender la tutela en Nebraska.',
      'Un juez decide si nombra a alguien.',
    ],
  ),
  page(
    'ref-ga-divorce',
    'GA',
    ['divorce'],
    'https://georgiacourts.gov/a2j/self-help-resources/family-law/divorce-forms/',
    [
      'Georgia Courts: divorce forms',
      'Georgia Courts self-help',
      'Links to divorce forms, with and without minor children.',
      'Finding Georgia divorce forms.',
      'Forms are not advice about your situation.',
    ],
    [
      'Tribunales de Georgia: formularios de divorcio',
      'Autoayuda de los Tribunales de Georgia',
      'Enlaces a formularios de divorcio, con y sin hijos menores.',
      'Encontrar formularios de divorcio de Georgia.',
      'Los formularios no son un consejo sobre su situación.',
    ],
  ),
  page(
    'ref-dol-garnishment',
    'US',
    ['debt'],
    'https://www.dol.gov/agencies/whd/wage-garnishment',
    [
      'Wage garnishment: federal limits',
      'U.S. Department of Labor, Wage and Hour Division',
      'Explains the federal law that limits how much weekly pay can be garnished and protects against being fired over garnishment for any one debt.',
      'Understanding the limits on a wage garnishment.',
      'State and other federal rules can also apply.',
    ],
    [
      'Embargo de salario: límites federales',
      'Departamento de Trabajo de EE. UU., División de Horas y Salarios',
      'Explica la ley federal que limita cuánto del salario semanal se puede embargar y protege contra el despido por el embargo de una sola deuda.',
      'Entender los límites de un embargo de salario.',
      'También pueden aplicarse reglas estatales y otras reglas federales.',
    ],
  ),
  page(
    'ref-cfpb-debt',
    'US',
    ['debt'],
    'https://www.consumerfinance.gov/consumer-tools/debt-collection/',
    [
      'Debt collection: your rights',
      'Consumer Financial Protection Bureau',
      'Explains how debt collection works, what a collector must tell you and what your rights are.',
      'Dealing with a debt collector.',
      'General information. It cannot tell you whether you owe a debt.',
    ],
    [
      'Cobro de deudas: sus derechos',
      'Oficina para la Protección Financiera del Consumidor',
      'Explica cómo funciona el cobro de deudas, qué debe decirle un cobrador y cuáles son sus derechos.',
      'Tratar con un cobrador de deudas.',
      'Información general. No puede decirle si usted debe una deuda.',
    ],
  ),
  page(
    'ref-ada',
    'US',
    ['disability'],
    'https://www.ada.gov/',
    [
      'ADA.gov',
      'U.S. Department of Justice',
      'Explains the Americans with Disabilities Act, which protects people with disabilities from discrimination.',
      'Understanding disability rights.',
      'It does not decide whether your situation is discrimination.',
    ],
    [
      'ADA.gov',
      'Departamento de Justicia de EE. UU.',
      'Explica la Ley para Estadounidenses con Discapacidades, que protege contra la discriminación.',
      'Entender los derechos de las personas con discapacidad.',
      'No decide si su situación es discriminación.',
    ],
  ),
  page(
    'ref-usagov-disability',
    'US',
    ['disability'],
    'https://www.usa.gov/disability-rights',
    [
      'USAGov: your disability rights',
      'USAGov (federal)',
      'Summarizes rights under the Americans with Disabilities Act, where to ask questions and how to file a complaint.',
      'Finding where to ask or complain.',
      'A summary, not a decision about your case.',
    ],
    [
      'USAGov: derechos de las personas con discapacidad',
      'USAGov (federal)',
      'Resume los derechos bajo la ley de discapacidades, dónde preguntar y cómo presentar una queja.',
      'Saber dónde preguntar o quejarse.',
      'Es un resumen, no una decisión sobre su caso.',
    ],
  ),
  page(
    'ref-ga-landlord',
    'GA',
    ['housing'],
    'https://georgiacourts.gov/a2j/self-help-resources/landlord-tenant',
    [
      'Georgia Courts: landlord and tenant',
      'Georgia Courts self-help, written by Georgia Legal Aid',
      'Explains eviction, called a dispossessory case in Georgia, and that a landlord needs a court case to evict.',
      'A tenant dealing with eviction in Georgia.',
      'General information. Read the dates on your own papers.',
    ],
    [
      'Tribunales de Georgia: propietarios e inquilinos',
      'Autoayuda de los Tribunales de Georgia, escrita por Georgia Legal Aid',
      'Explica el desalojo, llamado proceso “dispossessory” en Georgia, y que el propietario necesita un proceso judicial para desalojar.',
      'Inquilinos con un desalojo en Georgia.',
      'Información general. Lea las fechas en sus propios papeles.',
    ],
  ),
  page(
    'ref-ga-self-help',
    'GA',
    ['court-papers'],
    'https://georgiacourts.gov/a2j/self-help-resources/',
    [
      'Georgia Courts: self-help resources',
      'Georgia Courts',
      'Self-help pages for family law, landlord and tenant matters and other court topics.',
      'Finding Georgia court self-help.',
      'The courts say it is information, not legal advice.',
    ],
    [
      'Tribunales de Georgia: recursos de autoayuda',
      'Tribunales de Georgia',
      'Páginas de autoayuda sobre familia, propietarios e inquilinos y otros temas judiciales.',
      'Encontrar autoayuda judicial en Georgia.',
      'Los tribunales indican que es información, no asesoría legal.',
    ],
  ),
  page(
    'ref-ne-self-help',
    'NE',
    ['court-papers', 'housing', 'criminal'],
    'https://nebraskajudicial.gov/self-help',
    [
      'Nebraska Courts: self-help center',
      'Nebraska Judicial Branch',
      'Court forms and information for people representing themselves in Nebraska courts.',
      'Finding forms and legal resources in Nebraska.',
      'It does not answer a court paper for you.',
    ],
    [
      'Tribunales de Nebraska: centro de autoayuda',
      'Rama Judicial de Nebraska',
      'Formularios e información para quienes se representan a sí mismos en los tribunales de Nebraska.',
      'Encontrar formularios y recursos legales en Nebraska.',
      'No contesta por usted un documento judicial.',
    ],
  ),
  page(
    'ref-eoir-pro-bono',
    'US',
    ['immigration'],
    'https://www.justice.gov/eoir/list-pro-bono-legal-service-providers',
    [
      'Free legal providers for immigration court',
      'U.S. Department of Justice, Executive Office for Immigration Review',
      'A list of non-profit organizations and lawyers who have committed to free legal services for people in immigration court.',
      'Someone with a case in immigration court.',
      'A listed provider may not be able to take your case.',
    ],
    [
      'Proveedores gratuitos para el tribunal de inmigración',
      'Departamento de Justicia de EE. UU., Oficina Ejecutiva de Revisión de Casos de Inmigración',
      'Lista de organizaciones sin fines de lucro y abogados que se han comprometido a dar servicios legales gratuitos ante el tribunal de inmigración.',
      'Quien tiene un caso en el tribunal de inmigración.',
      'Puede que un proveedor de la lista no pueda tomar su caso.',
    ],
  ),
  page(
    'ref-uscis-scams',
    'US',
    ['immigration'],
    'https://www.uscis.gov/avoid-scams',
    [
      'Avoid immigration scams',
      'U.S. Citizenship and Immigration Services',
      'Warns about immigration fraud and says who may represent you: a lawyer or an accredited representative.',
      'Checking that a helper is allowed to help.',
      'It is not advice about your case.',
    ],
    [
      'Evite las estafas de inmigración',
      'Servicio de Ciudadanía e Inmigración de EE. UU.',
      'Advierte sobre fraudes de inmigración y dice quién puede representarle: un abogado o un representante acreditado.',
      'Comprobar que quien le ayuda tiene permiso para hacerlo.',
      'No es un consejo sobre su caso.',
    ],
  ),
];

export interface TopicWords {
  readonly label: string;
  /** What to know before opening the pages. */
  readonly note: string;
}

/** Said wherever a custody page is offered or kept (owner decision, 2026-12-08). */
export const CUSTODY_WARNING = {
  en: 'These pages are about custody of children. If someone is being held by police or immigration, ask a lawyer or legal aid.',
  es: 'Estas páginas tratan sobre la custodia de los hijos. Si la policía o inmigración tiene detenida a una persona, consulte a un abogado o a la ayuda legal.',
};

const CANNOT = { en: 'I can’t explain this yet.', es: 'Todavía no puedo explicar esto.' };

export const TOPIC_COPY: Readonly<Record<Language, Readonly<Record<ReferralTopic, TopicWords>>>> = {
  en: {
    'child-support': {
      label: 'Child support',
      note: 'I can’t work out an amount or what you owe. These official pages are where to start.',
    },
    custody: {
      label: 'Custody and visitation',
      note: `${CUSTODY_WARNING.en} ${CANNOT.en} A court decides custody and visits. These pages and legal aid can help you prepare.`,
    },
    juvenile: {
      label: 'Juvenile matters',
      note: 'Juvenile records are not searched. Do not enter a child’s name or details. If a child is accused of something, ask the court about a lawyer right away.',
    },
    'protective-orders': {
      label: 'Domestic violence and protective orders',
      note: 'If you are in danger now, call 911. Urgent help is at the top of the screen.',
    },
    guardianship: {
      label: 'Guardianship',
      note: `${CANNOT.en} A court appoints a guardian. These pages show where to ask.`,
    },
    divorce: {
      label: 'Divorce and separation',
      note: `${CANNOT.en} Forms and legal aid are listed below.`,
    },
    debt: {
      label: 'Debt and wage garnishment',
      note: 'If you received court papers about a debt, read their dates and contact the court or legal aid now.',
    },
    disability: {
      label: 'Disability rights',
      note: `${CANNOT.en} These federal pages explain rights and where to complain.`,
    },
    housing: {
      label: 'Eviction and housing',
      note: 'Eviction papers can give very little time. Read their dates and contact the court or legal aid now.',
    },
    'court-papers': {
      label: 'Served with court papers',
      note: 'Contact the court named on your papers, or legal aid, now. I cannot work out your deadline; read the dates on the papers.',
    },
    criminal: {
      label: 'Warrants, probation and license problems',
      note: `${CANNOT.en} For a charge, warrant or violation, ask the court about a public defender.`,
    },
    immigration: {
      label: 'Immigration',
      note: `${CANNOT.en} Take advice only from a lawyer or an accredited representative.`,
    },
    other: {
      label: 'Something else',
      note: `${CANNOT.en} These services can help you find someone who can.`,
    },
  },
  es: {
    'child-support': {
      label: 'Manutención de menores',
      note: 'No puedo calcular una cantidad ni lo que usted debe. Estas páginas oficiales son el punto de partida.',
    },
    custody: {
      label: 'Custodia y visitas',
      note: `${CUSTODY_WARNING.es} ${CANNOT.es} Un tribunal decide la custodia y las visitas. Estas páginas y la ayuda legal pueden ayudarle a prepararse.`,
    },
    juvenile: {
      label: 'Asuntos de menores',
      note: 'No se buscan registros de menores. No escriba el nombre ni los datos de un niño. Si acusan a un menor, pida al tribunal un abogado de inmediato.',
    },
    'protective-orders': {
      label: 'Violencia doméstica y órdenes de protección',
      note: 'Si corre peligro ahora, llame al 911. La ayuda urgente está en la parte de arriba de la pantalla.',
    },
    guardianship: {
      label: 'Tutela',
      note: `${CANNOT.es} Un tribunal nombra al tutor. Estas páginas indican dónde preguntar.`,
    },
    divorce: {
      label: 'Divorcio y separación',
      note: `${CANNOT.es} Abajo hay formularios y ayuda legal.`,
    },
    debt: {
      label: 'Deudas y embargo de salario',
      note: 'Si recibió papeles del tribunal por una deuda, lea las fechas y comuníquese ahora con el tribunal o con ayuda legal.',
    },
    disability: {
      label: 'Derechos por discapacidad',
      note: `${CANNOT.es} Estas páginas federales explican los derechos y dónde quejarse.`,
    },
    housing: {
      label: 'Desalojo y vivienda',
      note: 'Los papeles de desalojo pueden dar muy poco tiempo. Lea las fechas y comuníquese ahora con el tribunal o con ayuda legal.',
    },
    'court-papers': {
      label: 'Le entregaron papeles del tribunal',
      note: 'Comuníquese ahora con el tribunal que aparece en sus papeles o con ayuda legal. No puedo calcular su plazo; lea las fechas en los papeles.',
    },
    criminal: {
      label: 'Órdenes de arresto, libertad condicional y licencia',
      note: `${CANNOT.es} Ante una acusación, una orden o una violación, pida al tribunal un defensor público.`,
    },
    immigration: {
      label: 'Inmigración',
      note: `${CANNOT.es} Acepte consejos solo de un abogado o un representante acreditado.`,
    },
    other: {
      label: 'Otro asunto',
      note: `${CANNOT.es} Estos servicios pueden ayudarle a encontrar a quien sí pueda.`,
    },
  },
};

export const isReferralTopic = (topic: string): topic is ReferralTopic =>
  (REFERRAL_TOPICS as readonly string[]).includes(topic);

export function referralPagesFor(topic: ReferralTopic): readonly ReferralPage[] {
  return REFERRAL_PAGES.filter((entry) => entry.topics.includes(topic));
}
