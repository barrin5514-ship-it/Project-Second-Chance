/**
 * Anam client tools for the website tour (stage 3), and the handlers that
 * answer them. The tour choice is built from the script, so Myra can only name
 * a tour that exists. The same text is what the owner adds to the saved persona
 * in Anam Lab (docs/planning/MYRA-ASSIST-PERSONA-OWNER-STEPS-2026-12-09.md,
 * stage 3 section, kept in step by a test). The app trusts none of it: a tour
 * runs only inside an assistance session the person turned on, every stop is
 * read back before it counts, and every reply is a guarded result.
 */
import { es } from '../../i18n/messages/es';
import type { AssistAuthorization } from '../assist/authorization';
import type { ToolClient } from '../assist/registerAssistTools';
import { notDone, serializeResult } from '../assist/result';
import { allLiveTools } from '../assist/tools';
import type { ActionResult, TourToolName } from '../assist/types';
import type { TourController } from './controller';
import { TOUR_IDS, isTourId } from './script';

const SWITCH = 'Let Myra guide me around the site';

const RESULT_RULE =
  'The reply has a status. Say a stop is showing only when the status is done and the reply names that stop; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed. The tour ends by itself if anything cannot be confirmed.';

/** Fresh copy of the four tour tools. */
export function tourTools(): readonly Record<string, unknown>[] {
  return [
    {
      type: 'client',
      name: 'start_tour',
      description: `Start a guided tour of this website for the person, only after they have asked to be shown around and have turned on "${SWITCH}". Use "site_tour" for a walk through every section, or "guided_demo" for the short presentation demo (about four minutes, fictional data only). The app opens each stop and checks it before it says so. Narrate only the stop named in the reply, in your own short words, using its narration text; never describe a stop that has not been confirmed. ${RESULT_RULE} En español: Inicie el recorrido guiado solo si la persona pidió que se lo muestren y activó "${es.live.assistLabel}". Cuente solo la parada que indique la respuesta.`,
      parameters: {
        type: 'object',
        properties: {
          tour: {
            type: 'string',
            enum: [...TOUR_IDS],
            description: 'site_tour is the walk through every section. guided_demo is the short presentation demo.',
          },
        },
        required: ['tour'],
      },
    },
    {
      type: 'client',
      name: 'tour_next',
      description: `Move the running tour to its next stop, after the person says next, asks to continue or is ready for more. The app opens the next stop and checks it before it says so. Narrate only the stop named in the reply. ${RESULT_RULE} En español: Pase a la siguiente parada del recorrido cuando la persona lo pida.`,
      parameters: { type: 'object', properties: {} },
    },
    {
      type: 'client',
      name: 'tour_stop',
      description: `End the running tour right away. Use it whenever the person asks to stop, pause the tour or leave it, in any words. Nothing on any page is changed. ${RESULT_RULE} En español: Termine el recorrido de inmediato cuando la persona pida detenerlo.`,
      parameters: { type: 'object', properties: {} },
    },
    {
      type: 'client',
      name: 'tour_status',
      description: `Ask whether a tour is running and which stop is open. It returns no page text and no personal details. ${RESULT_RULE} En español: Pregunte si hay un recorrido en curso y qué parada está abierta.`,
      parameters: { type: 'object', properties: {} },
    },
  ];
}

/** Every client tool the saved persona needs: the existing three, the assistance tools, then the tour tools. */
export function allToolsWithTour(): readonly Record<string, unknown>[] {
  return [...allLiveTools(), ...tourTools()];
}

export interface TourToolContext {
  /** True only while this registration still belongs to the live session that made it. */
  isCurrent(): boolean;
  auth: Pick<AssistAuthorization, 'isGranted'>;
  tour: TourController;
  /** A confirmation card is waiting on the person; no new tour should start meanwhile. */
  confirmationWaiting?: () => boolean;
}

const ENDED = (action: TourToolName): ActionResult =>
  notDone('rejected', action, 'The live session is no longer active. Nothing changed.');

async function answer(context: TourToolContext, action: TourToolName, run: () => ActionResult | Promise<ActionResult>): Promise<string> {
  if (!context.isCurrent()) return serializeResult(ENDED(action));
  try {
    return serializeResult(await run());
  } catch {
    return serializeResult(notDone('failed', action, 'The app hit a problem and could not confirm the result. Nothing is confirmed.'));
  }
}

/** Registers the four tools; call each returned function to unregister. */
export function registerTourTools(client: ToolClient, context: TourToolContext): Array<() => void> {
  return [
    client.registerToolCallHandler('start_tour', {
      onStart: (payload) =>
        answer(context, 'start_tour', async () => {
          const tour = payload.arguments?.['tour'];
          if (!isTourId(tour)) return notDone('rejected', 'start_tour', 'That is not a tour Myra can start. Nothing changed.');
          if (context.confirmationWaiting?.() === true) {
            return notDone('rejected', 'start_tour', 'A confirmation is waiting for the person to answer. Nothing changed. Do not say a tour started.');
          }
          return context.tour.start(tour);
        }),
    }),
    client.registerToolCallHandler('tour_next', {
      onStart: () =>
        answer(context, 'tour_next', () =>
          context.confirmationWaiting?.() === true
            ? notDone('rejected', 'tour_next', 'A confirmation is waiting for the person to answer. Nothing changed. Do not say the tour moved on.')
            : context.tour.next(),
        ),
    }),
    client.registerToolCallHandler('tour_stop', { onStart: () => answer(context, 'tour_stop', () => context.tour.stop('stopped')) }),
    client.registerToolCallHandler('tour_status', { onStart: () => answer(context, 'tour_status', () => context.tour.status()) }),
  ];
}
