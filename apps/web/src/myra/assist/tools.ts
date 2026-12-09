/**
 * Anam client-tool definitions for the assistance framework. The control
 * choices are built from the registry, so the model can only name a listed
 * id; the same text is what the owner adds to the saved persona in Anam Lab
 * (docs/planning/MYRA-ASSIST-PERSONA-OWNER-STEPS-2026-12-09.md, kept in step
 * by a test). The app never trusts these definitions: every call is checked
 * again against the registry and the tier policy.
 */
import { liveJourneyTools } from '../liveJourneyActions';
import { controlsForAction } from './registry';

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

/** Every client tool the saved persona needs: the existing three, then the assistance tools. */
export function allLiveTools(): readonly Record<string, unknown>[] {
  return [...liveJourneyTools(), ...assistTools()];
}
