/**
 * Wording for the document walkthrough and review in both interface languages.
 * Text taken from a document is never translated; only the application's own
 * words are. The Spanish wording has not had a human translation review.
 */
import type { Language } from '../i18n/languages';
import type { FieldKey, UnknownReason } from './extractionTypes';

const pagesEn = (pages: number[]) => (pages.length === 1 ? `page ${pages[0]}` : `pages ${pages.join(', ')}`);
const pagesEs = (pages: number[]) => (pages.length === 1 ? `la página ${pages[0]}` : `las páginas ${pages.join(', ')}`);

const en = {
  fields: {
    'document-type': 'Type of document',
    'pre-adverse-notice-marker': 'Pre-adverse action notice wording',
    'adverse-notice-marker': 'Adverse action notice wording',
    'case-number': 'Case or reference number',
    'court-name': 'Court name',
    'organization-name': 'Organization name',
    'stated-date': 'Date stated in the document',
    'quoted-passage': 'Quoted passage',
  } as Record<FieldKey, string>,
  journey: {
    regionLabel: 'Employment notice journey',
    progressLabel: 'Progress',
    steps: ['Add the notice', 'Reading the notice', 'Look at the evidence', 'Check and correct', 'Summary and next steps'],
    heading: (step: number, name: string) => `Step ${step} of 5: ${name}`,
    about:
      'An employment notice is a letter from an employer or a background-check company, for example a notice before or after a decision based on a background report.',
    sampleOnly: 'Sample only.',
    sampleOnlyDetail:
      'Real documents cannot be added here.',
    useSample: 'Use the sample notice',
    stoppedAt: (step: number, name: string) => `You stopped at step ${step} of 5: ${name}.`,
    continueSaved: 'Continue where you stopped',
    reading: 'Myra is reading the sample notice on this device…',
    readProblem: 'The sample notice could not be read right now. Nothing was saved.',
    notAvailableOnServer:
      'Document review is not available on this server. The original document is unchanged.',
    tryAgain: 'Try again',
    back: 'Back',
    pagesLabel: 'Pages in this document',
    page: (page: number, description: string) => `Page ${page} — ${description}`,
    pageState: {
      text: 'read',
      blank: 'blank',
      imageOnly: 'not read (images only, no text recognition)',
      unreadable: 'not read (text could not be read reliably)',
    },
    unreadableNow: 'This document could not be read this time.',
    found: 'What was found',
    foundItem: (label: string, excerpt: string, page: number) => `${label}: “${excerpt}” (page ${page})`,
    toReview: 'Continue to check and correct',
    toSummary: 'Continue to summary',
    mayBe: 'What this notice may be',
    explain: {
      'pre-adverse':
        'The text that could be read includes a pre-adverse action notice wording. This may mean the employer or background-check company is considering a decision based on a background report and may give you a chance to respond before a final decision. Myra does not decide whether this notice applies to you.',
      adverse:
        'The text that could be read includes adverse action notice wording. This may mean a decision was made based on a background report. You can ask for information about the report and your options. Myra does not decide whether this notice applies to you.',
      unclear:
        'The notice type is not clear from the text that could be read. Do not assume it is a pre-adverse or adverse action notice. Read the original notice and ask a legal aid organization or qualified lawyer if you need help.',
    },
    dates: 'Dates in the notice and your corrections',
    onPage: (page: number) => ` (page ${page})`,
    yourCorrection: ' (your correction)',
    youConfirmed: ' (you confirmed)',
    noDate: 'No explicit date was found in the pages that could be read. Do not infer one.',
    datesBoundary:
      'Dates marked with a page are written in the notice. Dates marked “your correction” are your own edits. Neither is a deadline calculation.',
    correctionsBoundary: 'These are your corrections, not text written in the notice, and not a deadline calculation.',
    checked: 'Details you checked',
    noneChecked: 'You have not checked any details yet.',
    needChecking: (count: number) =>
      count === 1 ? '1 detail still needs checking.' : `${count} details still need checking.`,
    notRead: (pages: number[]) =>
      `${pages.length === 1 ? 'Page' : 'Pages'} ${pages.join(', ')} ${pages.length === 1 ? 'was' : 'were'} not read. Please read ${pages.length === 1 ? 'it' : 'them'} yourself.`,
    nextSteps: 'Possible next steps',
    next: [
      'Read the whole notice yourself, including any pages that were not read.',
      'Keep the original notice somewhere safe and compare any dates in it against the original.',
      'If you have questions about what the notice means for you, a legal aid organization or a qualified lawyer can help.',
    ],
    boundary: 'Myra does not decide eligibility or work out deadlines, and nothing has been sent or filed.',
    /** Shown only where the interface language differs from the letter's. */
    letterLanguage: '',
  },
  review: {
    heading: 'Review what Myra found',
    uiOnly: 'Not connected to a server. Nothing here is a real record.',
    intro:
      'These are possible details read from the document. Check each one against the page it came from. Nothing here is legal advice or a decision about your situation.',
    deletedDuringChange: 'This document is no longer available. Your change was not saved, and nothing from it is shown.',
    errorState:
      'This document could not be read this time. The original document is unchanged, and you can try again later.',
    load: {
      loading: 'Loading what Myra found…',
      none: 'This document has not been reviewed yet.',
      stale: 'The saved review no longer matches the document, so it is not shown. Please run the review again.',
      deleted: 'This document is no longer available. Nothing from it is shown.',
      unavailable: 'The results cannot be shown right now. The original document is unchanged.',
      'not-available-on-server':
        'Document review is not available on this server. The original document is unchanged.',
      'acknowledged-unrefreshed':
        'The earlier review was deleted as you asked, but Myra could not load the current state just now. Reload the page to see it.',
      'upgrade-invalidated':
        "Myra's document reader was updated, so the earlier review is not shown. The original document is unchanged.",
    },
    pageCount: (count: number): string => (count === 1 ? 'page' : 'pages'),
    readAloud: 'Read this review aloud with the browser voice',
    stopReading: 'Stop reading',
    spoken: (name: string, parts: string) =>
      `Review of ${name}. ${parts} These are possible details, not legal advice. Nothing has been sent or filed.`,
    noValueSpoken: 'no value was found',
    proposed: (label: string) =>
      `Myra proposed text for ${label}. Review it and choose Save correction only if it is right.`,
    saved: (label: string) => `${label} saved.`,
    conflict: 'This review changed since you opened it, so your change was not saved. Reload to see the latest version.',
    invalid: 'That change could not be saved. Please check the value and try again.',
    failed: 'Your change could not be saved right now. Please try again.',
    somePagesNotRead: 'Some pages were not read',
    withheld: (page: number, description: string) => `Page ${page} ${description}`,
    withheldState: {
      imageOnly: 'contains images only (for example, a scan). There is no text recognition, so it was not read.',
      unsupported: 'has text in a format this tool cannot read yet.',
      uncertain: 'has text that could not be read reliably, so it was held back rather than guessed.',
      other: 'was not read.',
    },
    withheldAdvice:
      'These pages may still contain important information. Please read them yourself, and use “Enter it yourself” for anything that is missing below.',
    allRead: 'Every page with text was read.',
    warnings: {
      images: (pages: number[]) => `Images on ${pagesEn(pages)} were not read.`,
      annotations: (pages: number[]) => `Notes or stamps added on ${pagesEn(pages)} were not read.`,
      blank: (pages: number[]) => `${pagesEn(pages)} appeared blank.`.replace(/^./, (c) => c.toUpperCase()),
      ambiguousDate: 'Some dates could be read more than one way (for example 03/04), so they were not converted.',
      invalidDate: 'Some dates are not real calendar dates. They are shown exactly as written.',
      heldBack: 'Some text was held back because it could not be shown safely.',
    },
    certainty: {
      extracted: 'Found automatically — not yet checked by you.',
      confirmed: 'You confirmed this.',
      corrected: 'You corrected this.',
      markedAbsent: 'You marked this as not in the document. The original finding is kept for reference.',
    },
    unknown: {
      'not-found': 'Not found in the readable text of this document.',
      'not-found-in-extracted-pages':
        'Not found in the pages that could be read. It may be on a page that was not read.',
      'candidates-withheld':
        'Something was found but held back because it could not be shown safely. Please check the document yourself.',
    } as Record<UnknownReason, string>,
    notAvailable: 'Not available',
    originallyFound: (value: string) => `Originally found: ${value}`,
    originallyNone: 'Originally: not found automatically.',
    foundOnPage: (page: number) => `Found on page ${page}`,
    dateNote: 'This is a date written in the document. It is not a deadline, and Myra does not work out deadlines.',
    correctedLabel: (label: string) => `Corrected ${label.toLowerCase()}`,
    calendar: 'Or pick from a calendar',
    enterValue: 'Enter a value, or cancel.',
    tooLong: (max: number) => `Keep it to ${max} characters or fewer.`,
    saveCorrection: 'Save correction',
    cancel: 'Cancel',
    enterYourself: 'Enter it yourself',
    correct: 'This is correct',
    fix: 'Correct this',
    absent: 'Not in this document',
    unsupportedIntro:
      'No readable text was found in this document, so nothing was filled in automatically. This can happen with scanned pages; there is no text recognition in this tool.',
    unsupportedManual:
      'You can type the details yourself below, after reading the document. Anything you type is labelled as provided by you and is not independently verified. Your original document is unchanged.',
  },
};

export type JourneyCopy = typeof en;

const es: JourneyCopy = {
  fields: {
    'document-type': 'Tipo de documento',
    'pre-adverse-notice-marker': 'Texto de aviso previo a una acción adversa',
    'adverse-notice-marker': 'Texto de aviso de acción adversa',
    'case-number': 'Número de caso o de referencia',
    'court-name': 'Nombre del tribunal',
    'organization-name': 'Nombre de la organización',
    'stated-date': 'Fecha indicada en el documento',
    'quoted-passage': 'Pasaje citado',
  },
  journey: {
    regionLabel: 'Recorrido del aviso de empleo',
    progressLabel: 'Avance',
    steps: ['Agregue el aviso', 'Lectura del aviso', 'Vea la evidencia', 'Revise y corrija', 'Resumen y próximos pasos'],
    heading: (step, name) => `Paso ${step} de 5: ${name}`,
    about:
      'Un aviso de empleo es una carta de un empleador o de una empresa de verificación de antecedentes, por ejemplo un aviso antes o después de una decisión basada en un informe de antecedentes.',
    sampleOnly: 'Solo ejemplo.',
    sampleOnlyDetail:
      'Aquí no se pueden agregar documentos reales.',
    useSample: 'Usar el aviso de ejemplo',
    stoppedAt: (step, name) => `Se quedó en el paso ${step} de 5: ${name}.`,
    continueSaved: 'Continuar donde se quedó',
    reading: 'Myra está leyendo el aviso de ejemplo en este dispositivo…',
    readProblem: 'No se pudo leer el aviso de ejemplo en este momento. No se guardó nada.',
    notAvailableOnServer:
      'La revisión de documentos no está disponible en este servidor. El documento original no cambió.',
    tryAgain: 'Intentar de nuevo',
    back: 'Atrás',
    pagesLabel: 'Páginas de este documento',
    page: (page, description) => `Página ${page} — ${description}`,
    pageState: {
      text: 'leída',
      blank: 'en blanco',
      imageOnly: 'no leída (solo imágenes, sin reconocimiento de texto)',
      unreadable: 'no leída (el texto no se pudo leer con seguridad)',
    },
    unreadableNow: 'Esta vez no se pudo leer el documento.',
    found: 'Lo que se encontró',
    foundItem: (label, excerpt, page) => `${label}: “${excerpt}” (página ${page})`,
    toReview: 'Continuar para revisar y corregir',
    toSummary: 'Continuar al resumen',
    mayBe: 'Qué puede ser este aviso',
    explain: {
      'pre-adverse':
        'El texto que se pudo leer incluye redacción de un aviso previo a una acción adversa. Esto puede significar que el empleador o la empresa de verificación está considerando una decisión basada en un informe de antecedentes y puede darle la oportunidad de responder antes de una decisión final. Myra no decide si este aviso se aplica a usted.',
      adverse:
        'El texto que se pudo leer incluye redacción de un aviso de acción adversa. Esto puede significar que se tomó una decisión basada en un informe de antecedentes. Puede pedir información sobre el informe y sus opciones. Myra no decide si este aviso se aplica a usted.',
      unclear:
        'El tipo de aviso no está claro en el texto que se pudo leer. No suponga que es un aviso previo o un aviso de acción adversa. Lea el aviso original y consulte a una organización de ayuda legal o a un abogado calificado si necesita ayuda.',
    },
    dates: 'Fechas del aviso y sus correcciones',
    onPage: (page) => ` (página ${page})`,
    yourCorrection: ' (su corrección)',
    youConfirmed: ' (usted la confirmó)',
    noDate: 'No se encontró ninguna fecha explícita en las páginas que se pudieron leer. No deduzca una.',
    datesBoundary:
      'Las fechas con número de página están escritas en el aviso. Las marcadas como “su corrección” son cambios suyos. Ninguna es un cálculo de plazos.',
    correctionsBoundary: 'Estas son sus correcciones, no texto escrito en el aviso, y no son un cálculo de plazos.',
    checked: 'Datos que usted revisó',
    noneChecked: 'Todavía no ha revisado ningún dato.',
    needChecking: (count) => (count === 1 ? 'Falta revisar 1 dato.' : `Faltan por revisar ${count} datos.`),
    notRead: (pages) =>
      pages.length === 1
        ? `La página ${pages[0]} no se leyó. Por favor, léala usted.`
        : `Las páginas ${pages.join(', ')} no se leyeron. Por favor, léalas usted.`,
    nextSteps: 'Posibles próximos pasos',
    next: [
      'Lea usted el aviso completo, incluidas las páginas que no se leyeron.',
      'Guarde el aviso original en un lugar seguro y compare con él cualquier fecha.',
      'Si tiene preguntas sobre lo que el aviso significa para usted, una organización de ayuda legal o un abogado calificado puede ayudarle.',
    ],
    boundary: 'Myra no decide si usted tiene derecho ni calcula plazos, y no se ha enviado ni presentado nada.',
    letterLanguage:
      'La carta se escribe en español. El aviso está en inglés, así que quien lo envió quizá espere inglés: si lo prefiere, cambie a English antes de escribirla.',
  },
  review: {
    heading: 'Revise lo que Myra encontró',
    uiOnly: 'No está conectada a un servidor. Nada de esto es un registro real.',
    intro:
      'Estos son posibles datos leídos en el documento. Compare cada uno con la página de donde salió. Nada aquí es asesoría legal ni una decisión sobre su situación.',
    deletedDuringChange:
      'Este documento ya no está disponible. Su cambio no se guardó y no se muestra nada del documento.',
    errorState:
      'Esta vez no se pudo leer el documento. El documento original no cambió y puede intentarlo más tarde.',
    load: {
      loading: 'Cargando lo que Myra encontró…',
      none: 'Este documento todavía no se ha revisado.',
      stale: 'La revisión guardada ya no coincide con el documento, por eso no se muestra. Vuelva a hacer la revisión.',
      deleted: 'Este documento ya no está disponible. No se muestra nada del documento.',
      unavailable: 'No se pueden mostrar los resultados en este momento. El documento original no cambió.',
      'not-available-on-server':
        'La revisión de documentos no está disponible en este servidor. El documento original no cambió.',
      'acknowledged-unrefreshed':
        'La revisión anterior se eliminó como usted pidió, pero Myra no pudo cargar el estado actual. Vuelva a cargar la página para verlo.',
      'upgrade-invalidated':
        'El lector de documentos de Myra se actualizó, por eso no se muestra la revisión anterior. El documento original no cambió.',
    },
    pageCount: (count) => (count === 1 ? 'página' : 'páginas'),
    readAloud: 'Leer esta revisión con la voz del navegador',
    stopReading: 'Dejar de leer',
    spoken: (name, parts) =>
      `Revisión de ${name}. ${parts} Son posibles datos, no asesoría legal. No se ha enviado ni presentado nada.`,
    noValueSpoken: 'no se encontró ningún valor',
    proposed: (label) =>
      `Myra propuso un texto para ${label}. Revíselo y elija Guardar corrección solo si es correcto.`,
    saved: (label) => `${label}: guardado.`,
    conflict:
      'Esta revisión cambió desde que la abrió, así que su cambio no se guardó. Vuelva a cargar para ver la versión más reciente.',
    invalid: 'No se pudo guardar ese cambio. Revise el valor e inténtelo de nuevo.',
    failed: 'No se pudo guardar su cambio en este momento. Inténtelo de nuevo.',
    somePagesNotRead: 'Algunas páginas no se leyeron',
    withheld: (page, description) => `La página ${page} ${description}`,
    withheldState: {
      imageOnly: 'solo contiene imágenes (por ejemplo, un escaneo). No hay reconocimiento de texto, así que no se leyó.',
      unsupported: 'tiene texto en un formato que esta herramienta todavía no puede leer.',
      uncertain: 'tiene texto que no se pudo leer con seguridad, así que se retuvo en lugar de adivinarlo.',
      other: 'no se leyó.',
    },
    withheldAdvice:
      'Estas páginas pueden contener información importante. Léalas usted y use “Escribirlo yo” para lo que falte abajo.',
    allRead: 'Se leyeron todas las páginas con texto.',
    warnings: {
      images: (pages) => `No se leyeron las imágenes de ${pagesEs(pages)}.`,
      annotations: (pages) => `No se leyeron las notas o sellos añadidos en ${pagesEs(pages)}.`,
      blank: (pages) =>
        pages.length === 1 ? `La página ${pages[0]} parece estar en blanco.` : `Las páginas ${pages.join(', ')} parecen estar en blanco.`,
      ambiguousDate: 'Algunas fechas se pueden leer de más de una manera (por ejemplo 03/04), así que no se convirtieron.',
      invalidDate: 'Algunas fechas no son fechas reales del calendario. Se muestran tal como están escritas.',
      heldBack: 'Se retuvo parte del texto porque no se podía mostrar con seguridad.',
    },
    certainty: {
      extracted: 'Encontrado automáticamente; usted todavía no lo ha revisado.',
      confirmed: 'Usted confirmó este dato.',
      corrected: 'Usted corrigió este dato.',
      markedAbsent: 'Usted indicó que no está en el documento. Se conserva lo encontrado como referencia.',
    },
    unknown: {
      'not-found': 'No se encontró en el texto legible de este documento.',
      'not-found-in-extracted-pages':
        'No se encontró en las páginas que se pudieron leer. Puede estar en una página que no se leyó.',
      'candidates-withheld':
        'Se encontró algo, pero se retuvo porque no se podía mostrar con seguridad. Revise usted el documento.',
    },
    notAvailable: 'No disponible',
    originallyFound: (value) => `Encontrado originalmente: ${value}`,
    originallyNone: 'Originalmente no se encontró de forma automática.',
    foundOnPage: (page) => `Encontrado en la página ${page}`,
    dateNote: 'Esta es una fecha escrita en el documento. No es un plazo, y Myra no calcula plazos.',
    correctedLabel: (label) => `Corrección: ${label.toLowerCase()}`,
    calendar: 'O elija en un calendario',
    enterValue: 'Escriba un valor o cancele.',
    tooLong: (max) => `Use ${max} caracteres como máximo.`,
    saveCorrection: 'Guardar corrección',
    cancel: 'Cancelar',
    enterYourself: 'Escribirlo yo',
    correct: 'Es correcto',
    fix: 'Corregir',
    absent: 'No está en este documento',
    unsupportedIntro:
      'No se encontró texto legible en este documento, así que no se completó nada automáticamente. Esto puede pasar con páginas escaneadas; esta herramienta no reconoce texto en imágenes.',
    unsupportedManual:
      'Puede escribir usted los datos abajo, después de leer el documento. Todo lo que escriba se marca como proporcionado por usted y no se verifica de forma independiente. El documento original no cambió.',
  },
};

export const JOURNEY_COPY: Readonly<Record<Language, JourneyCopy>> = { en, es };
