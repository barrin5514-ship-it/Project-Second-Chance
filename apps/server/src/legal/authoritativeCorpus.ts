/**
 * Authoritative legal source catalog — owner-approved 2026-12-06.
 *
 * These entries point at real, publicly reachable official or authoritative
 * legal-aid pages. They are curated summaries, not quotations of law, and they
 * are explicitly NOT synthetic. The synthetic demonstration corpus stays
 * separate and must never be merged into this list.
 *
 * Every URL below was fetched and confirmed reachable (HTTP 200) on 2026-12-06.
 * Summaries state only what the linked page is for; they make no eligibility,
 * deadline or outcome claim.
 */

export type Scenario =
  | 'employment'
  | 'court-notices'
  | 'expungement'
  | 'reentry'
  | 'housing'
  | 'probation';

export const SCENARIOS: readonly Scenario[] = Object.freeze([
  'employment',
  'court-notices',
  'expungement',
  'reentry',
  'housing',
  'probation',
]);

export interface AuthoritativeSource {
  readonly sourceId: string;
  readonly authority: string;
  readonly title: string;
  readonly officialUrl: string;
  readonly jurisdiction: 'GA' | 'NE' | 'US';
  readonly scenarios: readonly Scenario[];
  readonly retrievedAt: string;
  readonly reviewedAt: string;
  readonly summaryEn: string;
  readonly summaryEs: string;
  readonly limitationsEn: string;
  readonly limitationsEs: string;
  /** Bilingual keywords used for deterministic retrieval. */
  readonly topics: readonly string[];
}

const REVIEWED_AT = '2026-12-06T00:00:00.000Z';
const RETRIEVED_AT = '2026-12-06T00:00:00.000Z';

const LIMITS_EN =
  'This is a short description of an official page, not legal advice. Rules, forms and eligibility change; confirm on the linked page or with a qualified legal-aid organization.';
const LIMITS_ES =
  'Esta es una descripción breve de una página oficial, no asesoría legal. Las reglas, formularios y requisitos cambian; confirme en la página enlazada o con una organización de ayuda legal calificada.';

export const AUTHORITATIVE_LEGAL_SOURCES: readonly AuthoritativeSource[] = Object.freeze([
  {
    sourceId: 'off-ga-dol',
    authority: 'Georgia Department of Labor',
    title: 'Georgia Department of Labor',
    officialUrl: 'https://dol.georgia.gov/',
    jurisdiction: 'GA',
    scenarios: ['employment'],
    retrievedAt: RETRIEVED_AT,
    reviewedAt: REVIEWED_AT,
    summaryEn:
      'The Georgia Department of Labor publishes unemployment-insurance and employment-service information, including how to file a claim and where to find reemployment help. Eligibility decisions are made by the agency, not by this demonstration.',
    summaryEs:
      'El Departamento de Trabajo de Georgia publica información sobre el seguro de desempleo y servicios de empleo, incluido cómo presentar una solicitud y dónde encontrar ayuda para volver a trabajar. Las decisiones de elegibilidad las toma la agencia, no esta demostración.',
    limitationsEn: LIMITS_EN,
    limitationsEs: LIMITS_ES,
    topics: [
      'employment', 'job', 'jobs', 'unemployment', 'work', 'background', 'employer',
      'empleo', 'trabajo', 'desempleo', 'solicitud', 'empleador', 'antecedentes',
    ],
  },
  {
    sourceId: 'off-ga-courts',
    authority: 'Judicial Council of Georgia / Georgia Courts',
    title: 'Georgia Courts',
    officialUrl: 'https://georgiacourts.gov/',
    jurisdiction: 'GA',
    scenarios: ['court-notices'],
    retrievedAt: RETRIEVED_AT,
    reviewedAt: REVIEWED_AT,
    summaryEn:
      'The Georgia Courts website publishes court information, forms and self-help resources for the public, including how to find a court and understand common court processes. It cannot tell you what will happen in a specific case.',
    summaryEs:
      'El sitio web de los Tribunales de Georgia publica información, formularios y recursos de autoayuda para el público, incluido cómo encontrar un tribunal y entender procesos judiciales comunes. No puede decirle qué pasará en un caso específico.',
    limitationsEn: LIMITS_EN,
    limitationsEs: LIMITS_ES,
    topics: [
      'court', 'notice', 'hearing', 'date', 'summons', 'citation', 'judge', 'case',
      'corte', 'tribunal', 'aviso', 'audiencia', 'fecha', 'citación', 'caso',
    ],
  },
  {
    sourceId: 'off-ne-courts',
    authority: 'Nebraska Judicial Branch',
    title: 'Nebraska Judicial Branch',
    officialUrl: 'https://supremecourt.nebraska.gov/',
    jurisdiction: 'NE',
    scenarios: ['expungement'],
    retrievedAt: RETRIEVED_AT,
    reviewedAt: REVIEWED_AT,
    summaryEn:
      'The Nebraska Judicial Branch publishes court information, forms and self-help resources, including material about court records and asking a court about record relief. Filing rules and eligibility are set by Nebraska law and the court.',
    summaryEs:
      'La Rama Judicial de Nebraska publica información, formularios y recursos de autoayuda, incluido material sobre registros judiciales y cómo pedir al tribunal un alivio del registro. Las reglas de presentación y la elegibilidad las establece la ley de Nebraska y el tribunal.',
    limitationsEn: LIMITS_EN,
    limitationsEs: LIMITS_ES,
    topics: [
      'expungement', 'expunge', 'record', 'records', 'seal', 'set aside', 'nebraska',
      'antecedentes', 'registro', 'expediente', 'sellar', 'borrar', 'nebraska',
    ],
  },
  {
    sourceId: 'off-ga-dcs',
    authority: 'Georgia Department of Community Supervision',
    title: 'Georgia Department of Community Supervision',
    officialUrl: 'https://dcs.georgia.gov/',
    jurisdiction: 'GA',
    scenarios: ['reentry', 'probation'],
    retrievedAt: RETRIEVED_AT,
    reviewedAt: REVIEWED_AT,
    summaryEn:
      'The Georgia Department of Community Supervision supervises adults on probation and parole and publishes information about supervision, reporting and reentry resources. Conditions of supervision are set in each case.',
    summaryEs:
      'El Departamento de Supervisión Comunitaria de Georgia supervisa a adultos en libertad condicional y bajo palabra y publica información sobre supervisión, presentación de informes y recursos para la reintegración. Las condiciones de supervisión se establecen en cada caso.',
    limitationsEn: LIMITS_EN,
    limitationsEs: LIMITS_ES,
    topics: [
      'probation', 'parole', 'supervision', 'officer', 'report', 'reentry', 'reintegrate',
      'libertad condicional', 'palabra', 'supervisión', 'oficial', 'reintegrarse', 'reinserción',
    ],
  },
  {
    sourceId: 'off-hud-rental',
    authority: 'U.S. Department of Housing and Urban Development',
    title: 'HUD rental assistance',
    officialUrl: 'https://www.hud.gov/topics/rental_assistance',
    jurisdiction: 'US',
    scenarios: ['housing'],
    retrievedAt: RETRIEVED_AT,
    reviewedAt: REVIEWED_AT,
    summaryEn:
      'HUD publishes an overview of rental-assistance programs and links to local housing agencies and assistance. Waiting lists, eligibility and availability are decided locally.',
    summaryEs:
      'HUD publica una descripción general de los programas de asistencia para el alquiler y enlaces a agencias locales de vivienda y asistencia. Las listas de espera, la elegibilidad y la disponibilidad se deciden localmente.',
    limitationsEn: LIMITS_EN,
    limitationsEs: LIMITS_ES,
    topics: [
      'housing', 'rent', 'rental', 'eviction', 'landlord', 'tenant', 'voucher', 'shelter',
      'vivienda', 'alquiler', 'desalojo', 'arrendador', 'inquilino', 'vale', 'refugio',
    ],
  },
  {
    sourceId: 'off-ga-dca',
    authority: 'Georgia Department of Community Affairs',
    title: 'Georgia Department of Community Affairs',
    officialUrl: 'https://dca.ga.gov/',
    jurisdiction: 'GA',
    scenarios: ['housing'],
    retrievedAt: RETRIEVED_AT,
    reviewedAt: REVIEWED_AT,
    summaryEn:
      'The Georgia Department of Community Affairs publishes state housing and community-development program information, including affordable-housing and rental-assistance programs it administers.',
    summaryEs:
      'El Departamento de Asuntos Comunitarios de Georgia publica información sobre programas estatales de vivienda y desarrollo comunitario, incluidos programas de vivienda asequible y asistencia para el alquiler que administra.',
    limitationsEn: LIMITS_EN,
    limitationsEs: LIMITS_ES,
    topics: [
      'housing', 'rent', 'rental', 'affordable', 'assistance', 'georgia',
      'vivienda', 'alquiler', 'asequible', 'asistencia', 'georgia',
    ],
  },
]);

/** Guard: no synthetic or placeholder URL may enter the authoritative catalog. */
export function assertAuthoritativeCatalog(): void {
  const ids = new Set<string>();
  const urls = new Set<string>();
  for (const source of AUTHORITATIVE_LEGAL_SOURCES) {
    if (ids.has(source.sourceId)) throw new Error(`duplicate authoritative source: ${source.sourceId}`);
    ids.add(source.sourceId);
    let url: URL;
    try { url = new URL(source.officialUrl); } catch { throw new Error(`invalid url: ${source.sourceId}`); }
    if (url.protocol !== 'https:') throw new Error(`non-https url: ${source.sourceId}`);
    if (url.hostname.endsWith('example.invalid') || url.hostname.endsWith('example.test')) {
      throw new Error(`placeholder url in authoritative catalog: ${source.sourceId}`);
    }
    if (urls.has(source.officialUrl)) throw new Error(`duplicate authoritative url: ${source.officialUrl}`);
    urls.add(source.officialUrl);
    if (source.summaryEn.trim().length === 0 || source.summaryEs.trim().length === 0) {
      throw new Error(`missing bilingual summary: ${source.sourceId}`);
    }
    if (source.scenarios.length === 0) throw new Error(`no scenario: ${source.sourceId}`);
  }
  for (const scenario of SCENARIOS) {
    if (!AUTHORITATIVE_LEGAL_SOURCES.some((source) => source.scenarios.includes(scenario))) {
      throw new Error(`scenario not covered: ${scenario}`);
    }
  }
}
