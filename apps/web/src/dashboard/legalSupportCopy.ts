/**
 * Legal Support Center wording and official links, in both interface languages.
 * Organization names stay as the organizations write them. The Spanish wording
 * has not had a human translation review.
 */
import type { Language } from '../i18n/languages';

export interface SupportResource {
  readonly title: string;
  readonly official: string;
  readonly url: string;
  readonly description: string;
  readonly bestFor: string;
  readonly limitation: string;
  /** Set when the linked page is not in the interface language. */
  readonly pageNote?: string;
}

export interface LegalSupportCopy {
  readonly boundary: string;
  readonly eyebrow: string;
  readonly heading: string;
  readonly intro: string;
  readonly stopReading: string;
  readonly readIntro: string;
  readonly summary: string;
  readonly urgentHeading: string;
  readonly urgent: readonly string[];
  readonly topicsHeading: string;
  readonly topicsIntro: string;
  readonly topicsAid: string;
  readonly bestFor: string;
  readonly keepInMind: string;
  readonly openDirectory: string;
  readonly openPage: string;
  readonly newTab: string;
  readonly directories: readonly SupportResource[];
  readonly recordsHeading: string;
  readonly records: readonly SupportResource[];
  readonly prepHeading: string;
  readonly preparation: readonly string[];
  readonly prepNote: string;
  readonly checkLabel: string;
  readonly checkHeading: string;
  readonly checkNote: string;
}

const URLS = {
  lsc: 'https://www.lsc.gov/about-lsc/what-legal-aid/i-need-legal-help',
  lawhelp: 'https://www.lawhelp.org/',
  usagov: 'https://www.usa.gov/legal-aid',
  fla: 'https://www.americanbar.org/groups/probono_public_service/projects_awards/free-legal-answers/',
  referral: 'https://www.americanbar.org/groups/lawyer_referral/resources/lawyer-referral-directory/',
  nlada: 'https://www.nlada.org/',
  ftcEn: 'https://consumer.ftc.gov/articles/employer-background-checks-your-rights',
  ftcEs: 'https://consumidor.ftc.gov/articulos/verificaciones-de-antecedentes-y-sus-derechos',
  eeoc: 'https://www.eeoc.gov/arrest-and-conviction-records-resources-job-seekers-workers-and-employers',
  cfpb: 'https://www.consumerfinance.gov/complaint/',
  cleanSlate: 'https://nationalreentryresourcecenter.org/cleanslate',
} as const;

// Link check of 2026-12-07. Remove once the site is back.
const ABA_DOWN = 'When checked on 7 December 2026, this website showed an outage notice.';
const ABA_DOWN_ES = 'Al revisarlo el 7 de diciembre de 2026, este sitio mostraba un aviso de interrupción.';

const en: LegalSupportCopy = {
  boundary:
    'General legal information, not legal advice. This directory does not check eligibility, guarantee representation or share your information with any provider automatically. Confirm current hours, coverage and limits directly with each organization.',
  eyebrow: 'Legal Support Center',
  heading: 'Find qualified human support',
  intro:
    'A directory is a starting point, not a decision about your case. Ask whether an organization handles your kind of matter, whether it serves your area, and what information it needs before you share details.',
  stopReading: 'Stop reading',
  readIntro: 'Read this introduction aloud with the browser voice',
  summary:
    'This page lists official directories for civil legal aid, free legal answers and lawyer referrals, and explains how to prepare for a conversation. It does not decide whether you qualify, does not promise representation and does not share your information automatically.',
  topicsHeading: 'Help by topic',
  topicsIntro: 'Open your topic for official pages. Georgia and Nebraska pages are listed where they exist.',
  topicsAid: 'Free or low-cost legal help:',
  urgentHeading: 'If something is urgent',
  urgent: [
    'If your papers show a court date or another date that is close, contact the court or office named on your papers now, and a legal aid organization.',
    'This app does not work out deadlines. Read the dates on the original papers.',
    'If you are charged with a crime, ask the court about a public defender.',
  ],
  bestFor: 'Best for:',
  keepInMind: 'Keep in mind:',
  openDirectory: 'Open the official directory',
  openPage: 'Open the official page',
  newTab: ' (opens in a new tab)',
  directories: [
    {
      title: 'Find LSC-funded civil legal aid',
      official: 'Legal Services Corporation (federal)',
      url: URLS.lsc,
      description:
        'The Legal Services Corporation directory helps you find a nonprofit civil legal-aid office near you by address, city or ZIP code.',
      bestFor: 'Civil legal problems such as housing, benefits, family or consumer issues.',
      limitation: 'Income and service limits vary. LSC-funded programs do not handle most criminal cases.',
    },
    {
      title: 'LawHelp.org',
      official: 'Pro Bono Net / LawHelp.org',
      url: URLS.lawhelp,
      description:
        'A national nonprofit directory of free legal-aid organizations, legal-rights information, court forms and self-help tools in every state and territory.',
      bestFor: 'Finding a local nonprofit legal-aid provider and plain-language information.',
      limitation: 'Services and eligibility vary by state and organization.',
    },
    {
      title: 'USAGov legal-aid directory',
      official: 'USAGov (federal)',
      url: URLS.usagov,
      description:
        'A government guide to free and low-cost legal help, including legal-aid programs and lawyer-referral options.',
      bestFor: 'A starting directory when you are not sure which kind of help you need.',
      limitation: 'A directory is not legal advice or a guarantee that a provider can take your case.',
    },
    {
      title: 'ABA Free Legal Answers',
      official: 'American Bar Association',
      url: URLS.fla,
      description:
        'A virtual civil legal-advice clinic where eligible people can submit a question to a volunteer lawyer in their jurisdiction.',
      bestFor: 'Brief civil legal questions when you cannot afford a lawyer.',
      limitation: 'Not available in every state; income eligibility rules apply; it is not full representation.',
      pageNote: ABA_DOWN,
    },
    {
      title: 'State and local lawyer-referral directory',
      official: 'American Bar Association',
      url: URLS.referral,
      description:
        'Find a state or local bar association referral service that can connect you with a lawyer, often including low-cost consultations.',
      bestFor: 'Finding a private lawyer or a low-cost initial consultation.',
      limitation: 'Referral services may charge a small fee; a referral is not a promise of representation or a result.',
      pageNote: ABA_DOWN,
    },
    {
      title: 'NLADA — legal aid and defender organizations',
      official: 'National Legal Aid & Defender Association',
      url: URLS.nlada,
      description:
        'A national organization connecting legal-aid and public-defense providers; use it to understand the kinds of defender and legal-aid services available.',
      bestFor: 'Understanding public-defense and legal-aid services; finding organizational context.',
      limitation:
        'NLADA is not a direct-representation hotline. For a criminal case, contact the court or local public-defender office on your papers.',
    },
  ],
  recordsHeading: 'Background reports and records',
  records: [
    {
      title: 'Employer background checks and your rights',
      official: 'Federal Trade Commission',
      url: URLS.ftcEn,
      description:
        'Explains the notice and permission an employer needs for a background check, what to do if you are turned down, and how to dispute errors in a report.',
      bestFor: 'Understanding a notice about a background report.',
      limitation: 'The page says it is not legal advice. State and local rules may also apply.',
    },
    {
      title: 'Arrest and conviction records at work',
      official: 'U.S. Equal Employment Opportunity Commission',
      url: URLS.eeoc,
      description:
        'Resources on federal anti-discrimination rules about arrest and conviction records, and how to file a discrimination charge.',
      bestFor: 'Concerns that a record was used unfairly in employment.',
      limitation:
        'Covers private employers with 15 or more employees, and filing time limits apply. Check the page for the limit that fits your situation.',
    },
    {
      title: 'Submit a complaint about a credit report',
      official: 'Consumer Financial Protection Bureau',
      url: URLS.cfpb,
      description:
        'Submit a complaint about a listed financial product or service, including credit reports. The agency forwards it to the company.',
      bestFor: 'A reporting company that has not fixed a problem.',
      limitation: 'Only the listed product types are accepted, and the company generally replies only to you or your representative.',
    },
    {
      title: 'Clean Slate Clearinghouse',
      official: 'National Reentry Resource Center (CSG Justice Center)',
      url: URLS.cleanSlate,
      description:
        'Search record-clearance policies by state, compare them, and use its tool for finding a lawyer.',
      bestFor: 'Learning what record clearing is available where you live.',
      limitation: 'It describes policies. It does not decide whether your record qualifies.',
    },
  ],
  prepHeading: 'Prepare for a conversation',
  preparation: [
    'Bring the notice, court papers or letter and any envelope that shows the date it was sent.',
    'Write down the court, case number and important dates exactly as they appear.',
    'Prepare one short question about what you most need help with.',
    'Ask whether the organization handles your kind of case and whether there are income or residency limits.',
    'Ask what information they need, how long they may take and what to do if they cannot help.',
    'Do not share passwords, full government identifiers or records that are not necessary for the question.',
  ],
  prepNote:
    'If you cannot get through to an organization, the clerk of the court on your papers may be able to explain court processes. A public defender is appointed by the court for eligible criminal cases; this page cannot appoint one or decide eligibility.',
  checkLabel: 'Resource verification note',
  checkHeading: 'Checking these directories',
  checkNote:
    'Official directories and organization names were identified from their official pages or official search results on 4 December 2026. The pages about background reports and records were opened on 7 December 2026. Some sites block automated checks, so availability, hours, contact details and service limits must be confirmed in your browser. Nothing on this page is a partnership, referral guarantee, ranking or claim about a particular provider’s results.',
};

const ENGLISH_PAGE = 'Página en inglés.';

const es: LegalSupportCopy = {
  boundary:
    'Información legal general, no asesoría legal. Este directorio no comprueba si usted califica, no garantiza representación ni comparte su información automáticamente con ningún proveedor. Confirme horarios, cobertura y límites actuales directamente con cada organización.',
  eyebrow: 'Centro de apoyo legal',
  heading: 'Busque ayuda humana calificada',
  intro:
    'Un directorio es un punto de partida, no una decisión sobre su caso. Pregunte si la organización atiende su tipo de asunto, si atiende su zona y qué información necesita antes de compartir detalles.',
  stopReading: 'Dejar de leer',
  readIntro: 'Leer esta introducción con la voz del navegador',
  summary:
    'Esta página reúne directorios oficiales de ayuda legal civil, respuestas legales gratuitas y referencias a abogados, y explica cómo prepararse para una conversación. No decide si usted califica, no promete representación y no comparte su información automáticamente.',
  topicsHeading: 'Ayuda por tema',
  topicsIntro: 'Abra su tema para ver páginas oficiales. Se indican las de Georgia y Nebraska cuando existen.',
  topicsAid: 'Ayuda legal gratuita o de bajo costo:',
  urgentHeading: 'Si algo es urgente',
  urgent: [
    'Si sus papeles muestran una audiencia u otra fecha cercana, comuníquese ahora con el tribunal u oficina que aparece en ellos y con una organización de ayuda legal.',
    'Esta aplicación no calcula plazos. Lea las fechas en los papeles originales.',
    'Si le acusan de un delito, pregunte en el tribunal por un defensor público.',
  ],
  bestFor: 'Sirve para:',
  keepInMind: 'Tenga presente:',
  openDirectory: 'Abrir el directorio oficial',
  openPage: 'Abrir la página oficial',
  newTab: ' (se abre en una pestaña nueva)',
  directories: [
    {
      title: 'Ayuda legal civil financiada por la LSC',
      official: 'Legal Services Corporation (federal)',
      url: URLS.lsc,
      description:
        'El directorio de la Legal Services Corporation ayuda a encontrar una oficina sin fines de lucro de ayuda legal civil por dirección, ciudad o código postal.',
      bestFor: 'Problemas civiles como vivienda, beneficios, familia o consumo.',
      limitation: 'Los límites de ingresos y servicios varían. Estos programas no llevan la mayoría de los casos penales.',
      pageNote: ENGLISH_PAGE,
    },
    {
      title: 'LawHelp.org',
      official: 'Pro Bono Net / LawHelp.org',
      url: URLS.lawhelp,
      description:
        'Directorio nacional sin fines de lucro de organizaciones de ayuda legal gratuita, información sobre derechos, formularios judiciales y herramientas de autoayuda.',
      bestFor: 'Encontrar un proveedor local de ayuda legal e información en lenguaje sencillo.',
      limitation: 'Los servicios y requisitos varían según el estado y la organización.',
    },
    {
      title: 'Directorio de ayuda legal de USAGov',
      official: 'USAGov (federal)',
      url: URLS.usagov,
      description:
        'Guía del gobierno sobre ayuda legal gratuita o de bajo costo, incluidos programas de ayuda legal y referencias a abogados.',
      bestFor: 'Empezar cuando no sabe qué tipo de ayuda necesita.',
      limitation: 'Un directorio no es asesoría legal ni garantiza que un proveedor pueda tomar su caso.',
      pageNote: ENGLISH_PAGE,
    },
    {
      title: 'ABA Free Legal Answers',
      official: 'American Bar Association',
      url: URLS.fla,
      description:
        'Consultorio virtual de asuntos civiles donde las personas que califican pueden enviar una pregunta a un abogado voluntario de su jurisdicción.',
      bestFor: 'Preguntas civiles breves cuando no puede pagar un abogado.',
      limitation: 'No está disponible en todos los estados; hay requisitos de ingresos; no es representación completa.',
      pageNote: `${ENGLISH_PAGE} ${ABA_DOWN_ES}`,
    },
    {
      title: 'Directorio de referencias a abogados',
      official: 'American Bar Association',
      url: URLS.referral,
      description:
        'Encuentre un servicio de referencias de un colegio de abogados estatal o local, a menudo con consultas de bajo costo.',
      bestFor: 'Encontrar un abogado particular o una primera consulta de bajo costo.',
      limitation: 'El servicio puede cobrar una pequeña tarifa; una referencia no promete representación ni resultados.',
      pageNote: `${ENGLISH_PAGE} ${ABA_DOWN_ES}`,
    },
    {
      title: 'NLADA: organizaciones de ayuda legal y defensoría',
      official: 'National Legal Aid & Defender Association',
      url: URLS.nlada,
      description:
        'Organización nacional que conecta a proveedores de ayuda legal y defensa pública; sirve para entender qué servicios existen.',
      bestFor: 'Entender los servicios de defensa pública y ayuda legal.',
      limitation:
        'NLADA no es una línea de representación directa. En un caso penal, comuníquese con el tribunal o la oficina del defensor público que aparece en sus papeles.',
      pageNote: ENGLISH_PAGE,
    },
  ],
  recordsHeading: 'Informes y registros de antecedentes',
  records: [
    {
      title: 'Verificaciones de antecedentes y sus derechos',
      official: 'Federal Trade Commission',
      url: URLS.ftcEs,
      description:
        'Explica el aviso y el permiso que necesita un empleador para verificar antecedentes, qué hacer si lo rechazan y cómo disputar errores en un informe.',
      bestFor: 'Entender un aviso sobre un informe de antecedentes.',
      limitation: 'Es información general, no asesoría legal. También pueden aplicarse reglas estatales y locales.',
    },
    {
      title: 'Arrestos y condenas en el trabajo',
      official: 'U.S. Equal Employment Opportunity Commission',
      url: URLS.eeoc,
      description:
        'Recursos sobre las reglas federales contra la discriminación relacionadas con arrestos y condenas, y cómo presentar un cargo de discriminación.',
      bestFor: 'Preocupaciones de que un antecedente se usó injustamente en el empleo.',
      limitation:
        'Cubre empleadores privados con 15 o más empleados y hay plazos para presentar. Consulte en la página el plazo que corresponda.',
      pageNote: ENGLISH_PAGE,
    },
    {
      title: 'Presentar una queja sobre un informe de crédito',
      official: 'Consumer Financial Protection Bureau',
      url: URLS.cfpb,
      description:
        'Presente una queja sobre un producto o servicio financiero de la lista, incluidos los informes de crédito. La agencia la envía a la empresa.',
      bestFor: 'Una empresa de informes que no ha corregido un problema.',
      limitation: 'Solo se aceptan los tipos de producto de la lista, y la empresa normalmente responde solo a usted o a su representante.',
      pageNote: ENGLISH_PAGE,
    },
    {
      title: 'Clean Slate Clearinghouse',
      official: 'National Reentry Resource Center (CSG Justice Center)',
      url: URLS.cleanSlate,
      description:
        'Busque las políticas de limpieza de antecedentes por estado, compárelas y use su herramienta para encontrar un abogado.',
      bestFor: 'Saber qué opciones de limpieza de antecedentes existen donde usted vive.',
      limitation: 'Describe políticas. No decide si su registro califica.',
      pageNote: ENGLISH_PAGE,
    },
  ],
  prepHeading: 'Prepárese para una conversación',
  preparation: [
    'Lleve el aviso, los papeles del tribunal o la carta, y el sobre que muestre la fecha de envío.',
    'Anote el tribunal, el número de caso y las fechas importantes tal como aparecen.',
    'Prepare una pregunta corta sobre lo que más necesita.',
    'Pregunte si la organización atiende su tipo de caso y si hay límites de ingresos o de residencia.',
    'Pregunte qué información necesitan, cuánto pueden tardar y qué hacer si no pueden ayudar.',
    'No comparta contraseñas, números de identificación completos ni registros que no sean necesarios.',
  ],
  prepNote:
    'Si no logra comunicarse con una organización, el secretario del tribunal que aparece en sus papeles quizá pueda explicar los trámites. El tribunal asigna un defensor público en los casos penales que califican; esta página no puede asignarlo ni decidir si califica.',
  checkLabel: 'Nota sobre la verificación de recursos',
  checkHeading: 'Cómo se revisaron estos directorios',
  checkNote:
    'Los directorios y nombres de organizaciones se identificaron en sus páginas oficiales o en resultados de búsqueda oficiales el 4 de diciembre de 2026. Las páginas sobre informes y registros de antecedentes se abrieron el 7 de diciembre de 2026. Algunos sitios bloquean las comprobaciones automáticas, así que confirme en su navegador la disponibilidad, los horarios, el contacto y los límites. Nada aquí es una alianza, una garantía de referencia, una clasificación ni una afirmación sobre los resultados de un proveedor.',
};

export const LEGAL_SUPPORT_COPY: Readonly<Record<Language, LegalSupportCopy>> = { en, es };
