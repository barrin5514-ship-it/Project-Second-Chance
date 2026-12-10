/**
 * Anam client-tool definitions for the assistance framework. The control
 * choices are built from the registry, so the model can only name a listed
 * id; the same text is what the owner adds to the saved persona in Anam Lab
 * (docs/planning/MYRA-ASSIST-PERSONA-OWNER-STEPS-2026-12-09.md, kept in step
 * by a test). The app never trusts these definitions: every call is checked
 * again against the registry and the tier policy.
 */
import { liveJourneyTools } from '../liveJourneyActions';
import { DOCUMENT_TYPE_IDS } from './documents';
import { FIELD_IDS, lookupField } from './forms';
import { controlsForAction } from './registry';
import { WORKFLOW_NAMES } from './workflows';

const RESULT_RULE =
  'The reply has a status. Say it happened only when the status is done; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed.';

/** Fresh copy of the three new tools. */
export function assistTools(): readonly Record<string, unknown>[] {
  return [
    {
      type: 'client',
      name: 'highlight_control',
      description: `Point at one control on the page the person is looking at, by its listed id, so they can find it. Use it after the person asks to be shown something, or while they have turned on "Let Myra guide me around the site". It only outlines the control for a few seconds; it never presses it. ${RESULT_RULE}`,
      parameters: {
        type: 'object',
        properties: {
          control: {
            type: 'string',
            enum: controlsForAction('highlight').map((control) => control.id),
            description: 'The id of the control to point at.',
          },
        },
        required: ['control'],
      },
    },
    {
      type: 'client',
      name: 'press_control',
      description: `Press one approved control on the page, by its listed id (a read-only topic or a document tab), after the person asked or while they have turned on "Let Myra guide me around the site". Controls that clear or change data are never pressed on their own: the app asks the person to confirm first. ${RESULT_RULE}`,
      parameters: {
        type: 'object',
        properties: {
          control: {
            type: 'string',
            enum: controlsForAction('press').map((control) => control.id),
            description: 'The id of the control to press.',
          },
        },
        required: ['control'],
      },
    },
    {
      type: 'client',
      name: 'get_page_state',
      description: `Ask which section is open and which listed controls are visible on it. It returns no page text and no personal details. It works only after the person has turned on "Let Myra guide me around the site"; otherwise the status is rejected and you should not ask them to turn it on for you. ${RESULT_RULE}`,
      parameters: { type: 'object', properties: {} },
    },
  ];
}

/** Stage 2: document types, form edits and multistep walkthroughs. Fresh copies. */
export function stage2Tools(): readonly Record<string, unknown>[] {
  return [
    {
      type: 'client',
      name: 'select_document_type',
      description: `Open one of the made-up sample documents on the Document assistance page, by type: a court hearing notice, an employment notice or a reentry appointment notice. Use it only after the person asked to look at that kind of document, or while they have turned on "Let Myra guide me around the site". It works only at the start of Document assistance. It opens a fictional sample; it can never upload a document or read what is in one. ${RESULT_RULE}`,
      parameters: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: [...DOCUMENT_TYPE_IDS],
            description: 'The kind of sample document to open.',
          },
        },
        required: ['type'],
      },
    },
    {
      type: 'client',
      name: 'propose_field_value',
      description: `Propose words for one listed field: a detail on the document review screen (organization name, case or reference number, court name) or an addition to the response draft. Use only words the person told you; never invent a detail, a date, a deadline or a legal conclusion, and never include passwords, identification or card numbers. The app shows the exact words on a card and the person must press Confirm before anything is written. Even then the words are only put in the box and are NOT saved; saving is a separate step. ${RESULT_RULE}`,
      parameters: {
        type: 'object',
        properties: {
          field: {
            type: 'string',
            enum: [...FIELD_IDS],
            description: 'The field to fill in.',
          },
          text: {
            type: 'string',
            description: 'Plain text the person told you for this field.',
            maxLength: 4000,
          },
        },
        required: ['field', 'text'],
      },
    },
    {
      type: 'client',
      name: 'save_field_value',
      description: `Ask to save the correction that is already in the box for one document review detail. The app reads the box, shows the person the exact words on a card, and saves only if they press Confirm. Say it was saved only when the status is done; the app reads the saved value back from the page. The response draft has no save here: the page saves it itself. ${RESULT_RULE}`,
      parameters: {
        type: 'object',
        properties: {
          field: {
            type: 'string',
            enum: FIELD_IDS.filter((id) => lookupField(id)!.kind === 'correction'),
            description: 'The document review detail whose box holds the correction.',
          },
        },
        required: ['field'],
      },
    },
    {
      type: 'client',
      name: 'workflow_start',
      description: `Start one named step-by-step walkthrough, only after the person asked for it and while they have turned on "Let Myra guide me around the site". The app runs and checks the first step. ${RESULT_RULE}`,
      parameters: {
        type: 'object',
        properties: {
          workflow: {
            type: 'string',
            enum: [...WORKFLOW_NAMES],
            description: 'The walkthrough to start.',
          },
        },
        required: ['workflow'],
      },
    },
    {
      type: 'client',
      name: 'workflow_next',
      description: `Move the running walkthrough to its next step. It works only when the previous step was verified, and it never moves past a pause: at a pause the app asks the person to confirm, or they press Next step themselves. Do not call it again until you have the result. ${RESULT_RULE}`,
      parameters: { type: 'object', properties: {} },
    },
    {
      type: 'client',
      name: 'workflow_status',
      description: `Ask which walkthrough is running, which step it is on and whether the app verified that step. It returns no page text. ${RESULT_RULE}`,
      parameters: { type: 'object', properties: {} },
    },
    {
      type: 'client',
      name: 'workflow_stop',
      description: `Stop the running walkthrough when the person says to stop, or if anything is unclear. Nothing further runs. ${RESULT_RULE}`,
      parameters: { type: 'object', properties: {} },
    },
  ];
}

/** Case Review: the five tools for the practice case screen. Fresh copies. */
export function caseTools(): readonly Record<string, unknown>[] {
  const item = (key: string, text: string) => ({
    type: 'object',
    properties: { [key]: { type: 'string', maxLength: 64, pattern: '^[A-Za-z0-9_.-]+$', description: text } },
    required: [key],
  });
  return [
    {
      type: 'client',
      name: 'case_review_open',
      description: `Open the practice case on the Case Review page. This keeps a stored practice case record in the person's account, so the app always shows a Confirm card first and nothing is created until the person presses Confirm. It works only after the person has turned on "Let Myra guide me around the site", and only with the made-up fictional case. It never uploads or reads a real document. ${RESULT_RULE}`,
      parameters: { type: 'object', properties: {} },
    },
    {
      type: 'client',
      name: 'case_review_status',
      description: `Ask whether the practice case is open, how many events, concerns and missing items it has, whether a report is previewed or approved, and the event ids and concern ids with short neutral labels. It returns no page text, nothing from the papers and nothing the person typed. It works only after the person has turned on "Let Myra guide me around the site". ${RESULT_RULE}`,
      parameters: { type: 'object', properties: {} },
    },
    {
      type: 'client',
      name: 'case_go_to_event',
      description: `Point at one event in the practice case timeline, by an event id from case_review_status, so the person can find it. It only outlines the event for a few seconds. It works only after the person has turned on "Let Myra guide me around the site". ${RESULT_RULE}`,
      parameters: item('event', 'The id of the event, as listed by case_review_status.'),
    },
    {
      type: 'client',
      name: 'case_highlight_evidence',
      description: `Open and point at the page of a paper that one event or concern comes from, by its id from case_review_status. The words of the page stay on the person's screen; the app does not give them to you. It works only after the person has turned on "Let Myra guide me around the site". ${RESULT_RULE}`,
      parameters: item('item', 'The id of the event or concern, as listed by case_review_status.'),
    },
    {
      type: 'client',
      name: 'case_explain_event',
      description: `Open the plain-words explanation of one event on the person's screen, by its id from case_review_status. The app does not give you the explanation text, so tell the person it is on screen and ask them to read it; never describe what it says, and never predict what an event means for them. It works only after the person has turned on "Let Myra guide me around the site". ${RESULT_RULE}`,
      parameters: item('event', 'The id of the event, as listed by case_review_status.'),
    },
  ];
}

/** Every client tool the saved persona needs: the existing three, the assistance tools, stage 2, then Case Review. */
export function allLiveTools(): readonly Record<string, unknown>[] {
  return [...liveJourneyTools(), ...assistTools(), ...stage2Tools(), ...caseTools()];
}
