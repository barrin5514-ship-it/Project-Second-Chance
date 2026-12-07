/**
 * Legal Support Center directory catalog.
 *
 * These are directories and informational pages, not law sources. Their wording
 * is copied verbatim from `apps/web/src/dashboard/legalSupportCopy.ts` and they
 * are deliberately kept out of `AUTHORITATIVE_LEGAL_SOURCES` so the legal
 * retrieval corpus does not change.
 */

export interface SupportDirectoryEntry {
  readonly sourceId: string;
  readonly authority: string;
  readonly authorityEs: string;
  readonly title: string;
  readonly titleEs: string;
  readonly officialUrl: string;
  /** Present only when the Spanish page URL differs from the English one. */
  readonly officialUrlEs?: string;
  readonly jurisdiction: 'US';
  readonly summaryEn: string;
  readonly summaryEs: string;
  readonly bestForEn: string;
  readonly bestForEs: string;
  readonly limitationsEn: string;
  readonly limitationsEs: string;
}

/** Ordered like the web directory: directories first, then records. */
export const SUPPORT_DIRECTORY: readonly SupportDirectoryEntry[] = Object.freeze([
  {
    sourceId: 'dir-lsc',
    authority: 'Legal Services Corporation (federal)',
    authorityEs: 'Legal Services Corporation (federal)',
    title: 'Find LSC-funded civil legal aid',
    titleEs: 'Ayuda legal civil financiada por la LSC',
    officialUrl: 'https://www.lsc.gov/about-lsc/what-legal-aid/i-need-legal-help',
    jurisdiction: 'US',
    summaryEn:
      'The Legal Services Corporation directory helps you find a nonprofit civil legal-aid office near you by address, city or ZIP code.',
    summaryEs:
      'El directorio de la Legal Services Corporation ayuda a encontrar una oficina sin fines de lucro de ayuda legal civil por dirección, ciudad o código postal.',
    bestForEn: 'Civil legal problems such as housing, benefits, family or consumer issues.',
    bestForEs: 'Problemas civiles como vivienda, beneficios, familia o consumo.',
    limitationsEn:
      'Income and service limits vary. LSC-funded programs do not handle most criminal cases.',
    limitationsEs:
      'Los límites de ingresos y servicios varían. Estos programas no llevan la mayoría de los casos penales.',
  },
  {
    sourceId: 'dir-lawhelp',
    authority: 'Pro Bono Net / LawHelp.org',
    authorityEs: 'Pro Bono Net / LawHelp.org',
    title: 'LawHelp.org',
    titleEs: 'LawHelp.org',
    officialUrl: 'https://www.lawhelp.org/',
    jurisdiction: 'US',
    summaryEn:
      'A national nonprofit directory of free legal-aid organizations, legal-rights information, court forms and self-help tools in every state and territory.',
    summaryEs:
      'Directorio nacional sin fines de lucro de organizaciones de ayuda legal gratuita, información sobre derechos, formularios judiciales y herramientas de autoayuda.',
    bestForEn: 'Finding a local nonprofit legal-aid provider and plain-language information.',
    bestForEs: 'Encontrar un proveedor local de ayuda legal e información en lenguaje sencillo.',
    limitationsEn: 'Services and eligibility vary by state and organization.',
    limitationsEs: 'Los servicios y requisitos varían según el estado y la organización.',
  },
  {
    sourceId: 'dir-usagov',
    authority: 'USAGov (federal)',
    authorityEs: 'USAGov (federal)',
    title: 'USAGov legal-aid directory',
    titleEs: 'Directorio de ayuda legal de USAGov',
    officialUrl: 'https://www.usa.gov/legal-aid',
    jurisdiction: 'US',
    summaryEn:
      'A government guide to free and low-cost legal help, including legal-aid programs and lawyer-referral options.',
    summaryEs:
      'Guía del gobierno sobre ayuda legal gratuita o de bajo costo, incluidos programas de ayuda legal y referencias a abogados.',
    bestForEn: 'A starting directory when you are not sure which kind of help you need.',
    bestForEs: 'Empezar cuando no sabe qué tipo de ayuda necesita.',
    limitationsEn:
      'A directory is not legal advice or a guarantee that a provider can take your case.',
    limitationsEs:
      'Un directorio no es asesoría legal ni garantiza que un proveedor pueda tomar su caso.',
  },
  {
    sourceId: 'dir-fla',
    authority: 'American Bar Association',
    authorityEs: 'American Bar Association',
    title: 'ABA Free Legal Answers',
    titleEs: 'ABA Free Legal Answers',
    officialUrl:
      'https://www.americanbar.org/groups/probono_public_service/projects_awards/free-legal-answers/',
    jurisdiction: 'US',
    summaryEn:
      'A virtual civil legal-advice clinic where eligible people can submit a question to a volunteer lawyer in their jurisdiction.',
    summaryEs:
      'Consultorio virtual de asuntos civiles donde las personas que califican pueden enviar una pregunta a un abogado voluntario de su jurisdicción.',
    bestForEn: 'Brief civil legal questions when you cannot afford a lawyer.',
    bestForEs: 'Preguntas civiles breves cuando no puede pagar un abogado.',
    limitationsEn:
      'Not available in every state; income eligibility rules apply; it is not full representation.',
    limitationsEs:
      'No está disponible en todos los estados; hay requisitos de ingresos; no es representación completa.',
  },
  {
    sourceId: 'dir-referral',
    authority: 'American Bar Association',
    authorityEs: 'American Bar Association',
    title: 'State and local lawyer-referral directory',
    titleEs: 'Directorio de referencias a abogados',
    officialUrl:
      'https://www.americanbar.org/groups/lawyer_referral/resources/lawyer-referral-directory/',
    jurisdiction: 'US',
    summaryEn:
      'Find a state or local bar association referral service that can connect you with a lawyer, often including low-cost consultations.',
    summaryEs:
      'Encuentre un servicio de referencias de un colegio de abogados estatal o local, a menudo con consultas de bajo costo.',
    bestForEn: 'Finding a private lawyer or a low-cost initial consultation.',
    bestForEs: 'Encontrar un abogado particular o una primera consulta de bajo costo.',
    limitationsEn:
      'Referral services may charge a small fee; a referral is not a promise of representation or a result.',
    limitationsEs:
      'El servicio puede cobrar una pequeña tarifa; una referencia no promete representación ni resultados.',
  },
  {
    sourceId: 'dir-nlada',
    authority: 'National Legal Aid & Defender Association',
    authorityEs: 'National Legal Aid & Defender Association',
    title: 'NLADA — legal aid and defender organizations',
    titleEs: 'NLADA: organizaciones de ayuda legal y defensoría',
    officialUrl: 'https://www.nlada.org/',
    jurisdiction: 'US',
    summaryEn:
      'A national organization connecting legal-aid and public-defense providers; use it to understand the kinds of defender and legal-aid services available.',
    summaryEs:
      'Organización nacional que conecta a proveedores de ayuda legal y defensa pública; sirve para entender qué servicios existen.',
    bestForEn:
      'Understanding public-defense and legal-aid services; finding organizational context.',
    bestForEs: 'Entender los servicios de defensa pública y ayuda legal.',
    limitationsEn:
      'NLADA is not a direct-representation hotline. For a criminal case, contact the court or local public-defender office on your papers.',
    limitationsEs:
      'NLADA no es una línea de representación directa. En un caso penal, comuníquese con el tribunal o la oficina del defensor público que aparece en sus papeles.',
  },
  {
    sourceId: 'dir-ftc',
    authority: 'Federal Trade Commission',
    authorityEs: 'Federal Trade Commission',
    title: 'Employer background checks and your rights',
    titleEs: 'Verificaciones de antecedentes y sus derechos',
    officialUrl: 'https://consumer.ftc.gov/articles/employer-background-checks-your-rights',
    officialUrlEs:
      'https://consumidor.ftc.gov/articulos/verificaciones-de-antecedentes-y-sus-derechos',
    jurisdiction: 'US',
    summaryEn:
      'Explains the notice and permission an employer needs for a background check, what to do if you are turned down, and how to dispute errors in a report.',
    summaryEs:
      'Explica el aviso y el permiso que necesita un empleador para verificar antecedentes, qué hacer si lo rechazan y cómo disputar errores en un informe.',
    bestForEn: 'Understanding a notice about a background report.',
    bestForEs: 'Entender un aviso sobre un informe de antecedentes.',
    limitationsEn: 'The page says it is not legal advice. State and local rules may also apply.',
    limitationsEs:
      'Es información general, no asesoría legal. También pueden aplicarse reglas estatales y locales.',
  },
  {
    sourceId: 'dir-eeoc',
    authority: 'U.S. Equal Employment Opportunity Commission',
    authorityEs: 'U.S. Equal Employment Opportunity Commission',
    title: 'Arrest and conviction records at work',
    titleEs: 'Arrestos y condenas en el trabajo',
    officialUrl:
      'https://www.eeoc.gov/arrest-and-conviction-records-resources-job-seekers-workers-and-employers',
    jurisdiction: 'US',
    summaryEn:
      'Resources on federal anti-discrimination rules about arrest and conviction records, and how to file a discrimination charge.',
    summaryEs:
      'Recursos sobre las reglas federales contra la discriminación relacionadas con arrestos y condenas, y cómo presentar un cargo de discriminación.',
    bestForEn: 'Concerns that a record was used unfairly in employment.',
    bestForEs: 'Preocupaciones de que un antecedente se usó injustamente en el empleo.',
    limitationsEn:
      'Covers private employers with 15 or more employees, and filing time limits apply. Check the page for the limit that fits your situation.',
    limitationsEs:
      'Cubre empleadores privados con 15 o más empleados y hay plazos para presentar. Consulte en la página el plazo que corresponda.',
  },
  {
    sourceId: 'dir-cfpb',
    authority: 'Consumer Financial Protection Bureau',
    authorityEs: 'Consumer Financial Protection Bureau',
    title: 'Submit a complaint about a credit report',
    titleEs: 'Presentar una queja sobre un informe de crédito',
    officialUrl: 'https://www.consumerfinance.gov/complaint/',
    jurisdiction: 'US',
    summaryEn:
      'Submit a complaint about a listed financial product or service, including credit reports. The agency forwards it to the company.',
    summaryEs:
      'Presente una queja sobre un producto o servicio financiero de la lista, incluidos los informes de crédito. La agencia la envía a la empresa.',
    bestForEn: 'A reporting company that has not fixed a problem.',
    bestForEs: 'Una empresa de informes que no ha corregido un problema.',
    limitationsEn:
      'Only the listed product types are accepted, and the company generally replies only to you or your representative.',
    limitationsEs:
      'Solo se aceptan los tipos de producto de la lista, y la empresa normalmente responde solo a usted o a su representante.',
  },
  {
    sourceId: 'dir-cleanslate',
    authority: 'National Reentry Resource Center (CSG Justice Center)',
    authorityEs: 'National Reentry Resource Center (CSG Justice Center)',
    title: 'Clean Slate Clearinghouse',
    titleEs: 'Clean Slate Clearinghouse',
    officialUrl: 'https://nationalreentryresourcecenter.org/cleanslate',
    jurisdiction: 'US',
    summaryEn:
      'Search record-clearance policies by state, compare them, and use its tool for finding a lawyer.',
    summaryEs:
      'Busque las políticas de limpieza de antecedentes por estado, compárelas y use su herramienta para encontrar un abogado.',
    bestForEn: 'Learning what record clearing is available where you live.',
    bestForEs: 'Saber qué opciones de limpieza de antecedentes existen donde usted vive.',
    limitationsEn: 'It describes policies. It does not decide whether your record qualifies.',
    limitationsEs: 'Describe políticas. No decide si su registro califica.',
  },
]);
