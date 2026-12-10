/**
 * Every English and Spanish user-visible string for Case Review lives here so
 * the web client can render exactly what the server returns. The wording is
 * deliberately hedged: an item is a question for an attorney ("potential
 * concern to review"), never a finding, conclusion or outcome.
 */

export const CASE_REVIEW_COPY = {
  pack: {
    titleEn: 'State v. Casey Ortiz (fictional)',
    titleEs: 'Estado contra Casey Ortiz (ficticio)',
    caseNumber: 'FICT-CR-2027-0412',
    courtNameEn: 'Cedar County Fictional Superior Court',
    courtNameEs: 'Tribunal Superior Ficticio del Condado de Cedar',
    partyEn: 'Casey Ortiz (fictional)',
    partyEs: 'Casey Ortiz (ficticio)',
    indexSourceEn: 'From the fictional case index',
    indexSourceEs: 'Del índice ficticio del caso',
  },
  documents: {
    'notice-of-hearing': {
      titleEn: 'Notice of Hearing (Fictional)',
      titleEs: 'Aviso de audiencia (ficticio)',
      summaryEn: 'A fictional notice that states one hearing date for the invented case.',
      summaryEs: 'Un aviso ficticio que indica una fecha de audiencia para el caso inventado.',
    },
    'charging-summary': {
      titleEn: 'Charging Summary (Fictional)',
      titleEs: 'Resumen de cargos (ficticio)',
      summaryEn: 'A fictional summary of the allegation and the case number.',
      summaryEs: 'Un resumen ficticio de la alegación y el número de caso.',
    },
    'order-setting-hearing': {
      titleEn: 'Order Setting Hearing (Fictional)',
      titleEs: 'Orden que fija la audiencia (ficticia)',
      summaryEn: 'A fictional order that states a different hearing date from the notice.',
      summaryEs: 'Una orden ficticia que indica una fecha de audiencia diferente del aviso.',
    },
    'probation-conditions-order': {
      titleEn: 'Probation Conditions Order (Fictional)',
      titleEs: 'Orden de condiciones de libertad condicional (ficticia)',
      summaryEn: 'A fictional order that lists invented supervision conditions.',
      summaryEs: 'Una orden ficticia que enumera condiciones de supervisión inventadas.',
    },
    'employment-adverse-action-letter': {
      titleEn: 'Employment Adverse-Action Letter (Fictional)',
      titleEs: 'Carta laboral de acción adversa (ficticia)',
      summaryEn: 'A fictional letter from an invented employer that references the case.',
      summaryEs: 'Una carta ficticia de un empleador inventado que menciona el caso.',
    },
    'continuance-order': {
      titleEn: 'Continuance Order (Fictional)',
      titleEs: 'Orden de aplazamiento (ficticia)',
      summaryEn: 'A fictional order whose case number differs by one digit.',
      summaryEs: 'Una orden ficticia cuyo número de caso difiere en un dígito.',
    },
    'notice-of-hearing-copy': {
      titleEn: 'Notice of Hearing - Second Copy (Fictional)',
      titleEs: 'Aviso de audiencia - segunda copia (ficticio)',
      summaryEn: 'An exact second copy of the fictional notice of hearing.',
      summaryEs: 'Una segunda copia exacta del aviso de audiencia ficticio.',
    },
    'proof-of-service': {
      titleEn: 'Proof of Service (Fictional)',
      titleEs: 'Prueba de notificación (ficticia)',
    },
    'disposition-order': {
      titleEn: 'Disposition Order (Fictional)',
      titleEs: 'Orden de disposición (ficticia)',
    },
  },
  eventKinds: {
    allegation: { en: 'Allegation', es: 'Alegación' },
    'court-finding': { en: 'Court finding', es: 'Decisión del tribunal' },
    confirmed: { en: 'Confirmed', es: 'Confirmado' },
    uncertain: { en: 'Uncertain', es: 'Incierto' },
  },
  events: {
    'ev-notice-hearing-date': {
      labelEn: 'Hearing date stated in the notice',
      labelEs: 'Fecha de audiencia indicada en el aviso',
      plainEn: 'The fictional notice states this hearing date.',
      plainEs: 'El aviso ficticio indica esta fecha de audiencia.',
    },
    'ev-notice-case-number': {
      labelEn: 'Case number in the notice',
      labelEs: 'Número de caso en el aviso',
      plainEn: 'The fictional notice states this case number.',
      plainEs: 'El aviso ficticio indica este número de caso.',
    },
    'ev-charge-filed': {
      labelEn: 'Charging summary filed',
      labelEs: 'Resumen de cargos presentado',
      plainEn: 'The fictional charging summary states this filing date.',
      plainEs: 'El resumen de cargos ficticio indica esta fecha de presentación.',
    },
    'ev-charge-allegation': {
      labelEn: 'Allegation in the charging summary',
      labelEs: 'Alegación en el resumen de cargos',
      plainEn: 'This is an allegation only. It is not a finding by any court.',
      plainEs: 'Esto es solo una alegación. No es una decisión de ningún tribunal.',
    },
    'ev-order-issued': {
      labelEn: 'Order setting hearing issued',
      labelEs: 'Orden que fija la audiencia emitida',
      plainEn: 'The fictional order states this issue date.',
      plainEs: 'La orden ficticia indica esta fecha de emisión.',
    },
    'ev-order-hearing-date': {
      labelEn: 'Hearing date stated in the order',
      labelEs: 'Fecha de audiencia indicada en la orden',
      plainEn: 'The fictional order states a different hearing date.',
      plainEs: 'La orden ficticia indica una fecha de audiencia diferente.',
    },
    'ev-probation-condition': {
      labelEn: 'Probation condition',
      labelEs: 'Condición de libertad condicional',
      plainEn: 'The fictional order lists this invented supervision condition.',
      plainEs: 'La orden ficticia enumera esta condición de supervisión inventada.',
    },
    'ev-employment-date': {
      labelEn: 'Employment letter date',
      labelEs: 'Fecha de la carta laboral',
      plainEn: 'The fictional employer letter states this date.',
      plainEs: 'La carta del empleador ficticio indica esta fecha.',
    },
    'ev-employment-action': {
      labelEn: 'Employment action stated by the fictional employer',
      labelEs: 'Acción laboral indicada por el empleador ficticio',
      plainEn: 'The letter says the employer took an action. This app does not verify it.',
      plainEs: 'La carta dice que el empleador tomó una acción. Esta aplicación no la verifica.',
    },
    'ev-continuance-case-number': {
      labelEn: 'Case number on the continuance order',
      labelEs: 'Número de caso en la orden de aplazamiento',
      plainEn: 'The fictional continuance order shows this case number.',
      plainEs: 'La orden de aplazamiento ficticia muestra este número de caso.',
    },
    'ev-continuance-hearing-date': {
      labelEn: 'New hearing date in the continuance order',
      labelEs: 'Nueva fecha de audiencia en la orden de aplazamiento',
      plainEn: 'The fictional order states this new hearing date.',
      plainEs: 'La orden ficticia indica esta nueva fecha de audiencia.',
    },
    'ev-copy-hearing-date': {
      labelEn: 'Hearing date in the second copy',
      labelEs: 'Fecha de audiencia en la segunda copia',
      plainEn: 'The second copy repeats the hearing date from the notice.',
      plainEs: 'La segunda copia repite la fecha de audiencia del aviso.',
    },
    'ev-missing-proof-of-service': {
      labelEn: 'Proof of service noted as absent',
      labelEs: 'Prueba de notificación indicada como ausente',
      plainEn: 'The fictional packet states that proof of service is not included.',
      plainEs: 'El paquete ficticio indica que la prueba de notificación no está incluida.',
    },
    'ev-missing-disposition': {
      labelEn: 'Disposition order noted as absent',
      labelEs: 'Orden de disposición indicada como ausente',
      plainEn: 'The fictional packet states that no disposition order is included.',
      plainEs: 'El paquete ficticio indica que no se incluye una orden de disposición.',
    },
  },
  issues: {
    'date-conflict': {
      titleEn: 'Two hearing dates need review',
      titleEs: 'Dos fechas de audiencia necesitan revisión',
      explanationEn:
        'The documents state different hearing dates ({dateA} and {dateB}). This is a question for an attorney: check which date is current before relying on either one.',
      explanationEs:
        'Los documentos indican fechas de audiencia diferentes ({dateA} y {dateB}). Esta es una pregunta para un abogado: confirme cuál fecha está vigente antes de confiar en cualquiera de las dos.',
      questionEn:
        'Which hearing date is current, and how should the difference between {dateA} and {dateB} be handled?',
      questionEs:
        '¿Cuál fecha de audiencia está vigente y cómo se debe tratar la diferencia entre {dateA} y {dateB}?',
    },
    'case-number-mismatch': {
      titleEn: 'Case number differs between documents',
      titleEs: 'El número de caso difiere entre documentos',
      explanationEn:
        'One document shows case number {value}, while the reviewed case number is {caseNumber}. This is a question for an attorney: confirm the correct case number before using either document.',
      explanationEs:
        'Un documento muestra el número de caso {value}, mientras que el número de caso revisado es {caseNumber}. Esta es una pregunta para un abogado: confirme el número de caso correcto antes de usar cualquiera de los documentos.',
      questionEn:
        'Which case number is correct, and does the difference between {value} and {caseNumber} need to be corrected?',
      questionEs:
        '¿Cuál número de caso es correcto y la diferencia entre {value} y {caseNumber} necesita corrección?',
    },
    'duplicate-document': {
      titleEn: 'Two documents look like the same document',
      titleEs: 'Dos documentos parecen ser el mismo documento',
      explanationEn:
        'The same document bytes and key fields appear twice ({title}). This is a question for an attorney: decide whether the second copy adds anything or should be set aside.',
      explanationEs:
        'Los mismos bytes y campos clave aparecen dos veces ({title}). Esta es una pregunta para un abogado: decida si la segunda copia aporta algo o se debe apartar.',
      questionEn: 'Is the second copy of {title} needed, or can it be set aside?',
      questionEs: '¿Se necesita la segunda copia de {title} o se puede apartar?',
    },
    'missing-record': {
      titleEn: 'A record may be missing: {labelEn}',
      titleEs: 'Puede faltar un registro: {labelEs}',
      explanationEn:
        'The reviewed fictional packet does not include {labelEn}. This is a question for an attorney: ask whether it is needed and where an official copy would come from.',
      explanationEs:
        'El paquete ficticio revisado no incluye {labelEs}. Esta es una pregunta para un abogado: pregunte si se necesita y de dónde vendría una copia oficial.',
      questionEn:
        'Is {labelEn} needed, and where would an official copy come from if it is?',
      questionEs:
        '¿Se necesita {labelEs} y, de ser así, de dónde vendría una copia oficial?',
    },
    'sequence-anomaly': {
      titleEn: 'Document dates are out of order',
      titleEs: 'Las fechas de los documentos están fuera de orden',
      explanationEn:
        'The {documentTitle} is dated {documentDate}, before the {referenceTitle} dated {referenceDate} that it relies on. This is a question for an attorney: confirm the order of events.',
      explanationEs:
        'El documento {documentTitle} tiene fecha {documentDate}, antes del documento {referenceTitle} con fecha {referenceDate} en el que se basa. Esta es una pregunta para un abogado: confirme el orden de los hechos.',
      questionEn:
        'Does the date order between {documentTitle} ({documentDate}) and {referenceTitle} ({referenceDate}) need to be explained?',
      questionEs:
        '¿Se debe explicar el orden de fechas entre {documentTitle} ({documentDate}) y {referenceTitle} ({referenceDate})?',
    },
  },
  report: {
    bannerEn: 'FICTIONAL DEMONSTRATION - NOT A REAL LEGAL RECORD',
    bannerEs: 'DEMOSTRACIÓN FICTICIA - NO ES UN REGISTRO LEGAL REAL',
    draftEn: 'Draft for attorney review',
    draftEs: 'Borrador para revisión de un abogado',
    titleEn: 'Case Review Report',
    titleEs: 'Informe de revisión del caso',
    sectionTitles: {
      overview: { en: 'Case overview', es: 'Resumen del caso' },
      documents: { en: 'Document inventory', es: 'Inventario de documentos' },
      timeline: { en: 'Timeline', es: 'Cronología' },
      concerns: { en: 'Potential concerns to review', es: 'Posibles preocupaciones a revisar' },
      missing: { en: 'Missing information', es: 'Información faltante' },
      questions: { en: 'Suggested questions for an attorney', es: 'Preguntas sugeridas para un abogado' },
      limitations: { en: 'Limitations and disclaimer', es: 'Limitaciones y aviso' },
    },
    disclaimerEn: 'Not legal advice. Not a finding of any kind. Fictional data only.',
    disclaimerEs: 'No es asesoría legal. No es una decisión de ningún tipo. Solo datos ficticios.',
    pageLabelEn: 'Page {page} of {total}',
    pageLabelEs: 'Página {page} de {total}',
    caseNumber: { en: 'Case number: {value}', es: 'Número de caso: {value}' },
    court: { en: 'Court: {value}', es: 'Tribunal: {value}' },
    party: { en: 'Party: {value}', es: 'Parte: {value}' },
    reviewedDocuments: {
      en: 'Documents reviewed: {value}',
      es: 'Documentos revisados: {value}',
    },
    timelineEvents: { en: 'Timeline events: {value}', es: 'Eventos en la cronología: {value}' },
    potentialConcerns: {
      en: 'Potential concerns to review: {value}',
      es: 'Posibles preocupaciones a revisar: {value}',
    },
    missingRecords: { en: 'Missing records noted: {value}', es: 'Registros faltantes indicados: {value}' },
    duplicateDocuments: {
      en: 'Duplicate documents: {value}',
      es: 'Documentos duplicados: {value}',
    },
    overviewNote: {
      en: 'This case was opened from the fictional Case Review pack. Every document and event is synthetic.',
      es: 'Este caso se abrió desde el paquete ficticio de revisión del caso. Cada documento y evento es sintético.',
    },
    documentLine: {
      en: '{title} - {pages} page(s) - from the fictional case index',
      es: '{title} - {pages} página(s) - del índice ficticio del caso',
    },
    extractedFields: {
      en: 'Read from the document:',
      es: 'Leído del documento:',
    },
    extractedFieldLine: {
      en: '{value} (page {page})',
      es: '{value} (página {page})',
    },
    noDate: { en: 'No date in the index', es: 'Sin fecha en el índice' },
    eventLine: {
      en: '{date} - {kind} - {label} - {document}, page {page}',
      es: '{date} - {kind} - {label} - {document}, página {page}',
    },
    issueEvidence: {
      en: 'Evidence: {document}, page {page}: {excerpt}',
      es: 'Evidencia: {document}, página {page}: {excerpt}',
    },
    citationLine: {
      en: 'Verified source: {authority} - {title} - {url}',
      es: 'Fuente verificada: {authority} - {title} - {url}',
    },
    noIssues: {
      en: 'No potential concerns were found by the deterministic rules on this fictional packet.',
      es: 'Las reglas deterministas no encontraron posibles preocupaciones en este paquete ficticio.',
    },
    missingLine: { en: '{label} - not in the reviewed packet', es: '{label} - no está en el paquete revisado' },
    duplicateLine: {
      en: '{title} - same bytes in {count} documents',
      es: '{title} - los mismos bytes en {count} documentos',
    },
    correctionNote: {
      en: 'Corrected by you; not verified.',
      es: 'Corregido por usted; no verificado.',
    },
    correctionNoteLabel: {
      en: 'Your note',
      es: 'Su nota',
    },
    questionsByRule: {
      'date-conflict': {
        en: 'Which hearing date is current?',
        es: '¿Cuál fecha de audiencia está vigente?',
      },
      'case-number-mismatch': {
        en: 'Which case number is correct?',
        es: '¿Cuál número de caso es correcto?',
      },
      'duplicate-document': {
        en: 'Is the second copy of this document needed?',
        es: '¿Se necesita la segunda copia de este documento?',
      },
      'missing-record': {
        en: 'Is the missing record needed, and where would an official copy come from?',
        es: '¿Se necesita el registro faltante y de dónde vendría una copia oficial?',
      },
      'sequence-anomaly': {
        en: 'Does the order of these documents need to be explained?',
        es: '¿Se debe explicar el orden de estos documentos?',
      },
    },
    reportNotStored: {
      en: 'This report was generated on request. The server does not store a copy of the PDF.',
      es: 'Este informe se generó a solicitud. El servidor no guarda una copia del PDF.',
    },
  },
  limitsEn: [
    'This app uses fictional data only. No real person, court, employer or case is shown.',
    'A flagged item is a potential concern to review, not a finding of any kind.',
    'Citations are source-level links to official pages, not statute text or pinpoint references.',
    'This is not legal advice and it does not predict any outcome.',
    'The timeline uses the reviewed fictional case index. Check every date against the original document.',
  ],
  limitsEs: [
    'Esta aplicación usa solo datos ficticios. No se muestra ninguna persona, tribunal, empleador ni caso real.',
    'Un elemento marcado es una posible preocupación a revisar, no una decisión de ningún tipo.',
    'Las citas son enlaces a páginas oficiales a nivel de fuente, no texto de leyes ni referencias precisas.',
    'Esto no es asesoría legal y no predice ningún resultado.',
    'La cronología usa el índice ficticio revisado del caso. Verifique cada fecha con el documento original.',
  ],
  noSourceEn: 'No verified source is available in this app for this point.',
  noSourceEs: 'No hay una fuente verificada disponible en esta aplicación para este punto.',
  correctedByYouEn: 'Corrected by you',
  correctedByYouEs: 'Corregido por usted',
  error: {
    invalidRequest: { en: 'Invalid request', es: 'Solicitud no válida' },
    notFound: { en: 'Not found', es: 'No encontrado' },
    unavailable: { en: 'Unavailable', es: 'No disponible' },
  },
} as const;

/** Bounded placeholder fill; never invents text outside the reviewed templates. */
export function fillTemplate(template: string, params: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (whole, key: string) => {
    const value = params[key];
    return value === undefined ? whole : String(value);
  });
}

/** Recursively collect every string exported by the copy module (test aid). */
export function collectUserVisibleStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') {
    out.push(value);
    return out;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectUserVisibleStrings(item, out);
    return out;
  }
  if (typeof value === 'object' && value !== null) {
    for (const item of Object.values(value)) collectUserVisibleStrings(item, out);
  }
  return out;
}
