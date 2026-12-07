import type { Language } from '../i18n/languages';

const en = {
  title: 'Document walkthrough',
  regionLabel: 'Document journey',
  about: 'Choose a fictional demonstration document. Myra reads it, and you check what was found.',
  fictionalOnly: 'Fictional documents only.',
  fictionalOnlyDetail:
    'Real documents cannot be added here. The one you open is kept in your account, with your corrections, until you delete it.',
  listLabel: 'Fictional demonstration documents',
  open: (title: string): string => `Open: ${title}`,
  openAt: (title: string, step: number): string => `Open at step ${step}: ${title}`,
  opening: 'Opening the document…',
  openProblem: 'That document could not be opened right now.',
  readProblem: 'This document could not be read right now. Your account may still hold the stored copy.',
  seePlan: 'See your action plan',
  showing: (title: string): string => `Showing the fictional document: ${title}`,
  mayBe: 'What this document may be',
  explain: {
    'court-notice':
      'This fictional example is laid out as a court hearing notice. Check the court, the number and the date against the document itself. Myra does not confirm that a hearing is scheduled or what you must do.',
    'appointment-notice':
      'This fictional example is laid out as an appointment notice. Check the office, the number and the date against the document itself. Myra does not confirm that an appointment exists or what you must do.',
  },
  next: {
    'court-notice': [
      'Read the whole document yourself.',
      'For a real notice, confirm the date, time and place with the court clerk, using contact details you find on the court’s official website.',
      'If you have questions about what a notice means for you, a legal aid organization or a qualified lawyer can help.',
    ],
    'appointment-notice': [
      'Read the whole document yourself.',
      'For a real notice, confirm the appointment with the office, using contact details you already trust.',
      'Write down what you were asked to bring, and ask the office if anything is unclear.',
    ],
  },
};

export const DOCUMENT_COPY: Record<Language, typeof en> = {
  en,
  es: {
    title: 'Recorrido del documento',
    regionLabel: 'Recorrido del documento',
    about: 'Elija un documento ficticio de demostración. Myra lo lee y usted revisa lo que se encontró.',
    fictionalOnly: 'Solo documentos ficticios.',
    fictionalOnlyDetail:
      'Aquí no se pueden agregar documentos reales. El que abra se guarda en su cuenta, con sus correcciones, hasta que lo elimine. El texto de los documentos está en inglés.',
    listLabel: 'Documentos ficticios de demostración',
    open: (title) => `Abrir: ${title}`,
    openAt: (title, step) => `Abrir en el paso ${step}: ${title}`,
    opening: 'Abriendo el documento…',
    openProblem: 'No se pudo abrir ese documento en este momento.',
    readProblem: 'No se pudo leer este documento en este momento. Es posible que su cuenta conserve la copia guardada.',
    seePlan: 'Ver su plan de acción',
    showing: (title) => `Documento ficticio que se muestra: ${title}`,
    mayBe: 'Qué puede ser este documento',
    explain: {
      'court-notice':
        'Este ejemplo ficticio tiene la forma de un aviso de audiencia judicial. Compare el tribunal, el número y la fecha con el propio documento. Myra no confirma que haya una audiencia programada ni lo que usted debe hacer.',
      'appointment-notice':
        'Este ejemplo ficticio tiene la forma de un aviso de cita. Compare la oficina, el número y la fecha con el propio documento. Myra no confirma que exista una cita ni lo que usted debe hacer.',
    },
    next: {
      'court-notice': [
        'Lea usted mismo todo el documento.',
        'Si fuera un aviso real, confirme la fecha, la hora y el lugar con la secretaría del tribunal, con los datos de contacto de su sitio web oficial.',
        'Si tiene preguntas sobre lo que un aviso significa para usted, una organización de ayuda legal o un abogado calificado puede ayudarle.',
      ],
      'appointment-notice': [
        'Lea usted mismo todo el documento.',
        'Si fuera un aviso real, confirme la cita con la oficina, con datos de contacto en los que ya confíe.',
        'Anote lo que le pidieron llevar y pregunte a la oficina si algo no está claro.',
      ],
    },
  },
};
