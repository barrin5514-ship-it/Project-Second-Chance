/**
 * Anam client tools for the tour: the definitions Myra's persona needs and the
 * handlers that answer them. Every reply is a guarded, verified JSON result.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { es } from '../../i18n/messages/es';
import { createAssistAuthorization } from '../assist/authorization';
import { doneResult, evidence, notDone } from '../assist/result';
import { allLiveTools } from '../assist/tools';
import type { ActionResult } from '../assist/types';
import type { TourController } from './controller';
import { TOURS, TOUR_IDS, titleFor } from './script';
import { allToolsWithTour, registerTourTools, tourTools } from './tourTools';

type Tool = {
  type: string;
  name: string;
  description: string;
  parameters: { type: string; properties: Record<string, { type?: string; enum?: string[]; description?: string }>; required?: string[] };
};
const tools = () => tourTools() as unknown as Tool[];
const byName = (name: string) => tools().find((tool) => tool.name === name)!;

describe('the tour tool definitions', () => {
  it('adds exactly start_tour, tour_next, tour_stop and tour_status, all client tools', () => {
    expect(tools().map((tool) => tool.name)).toEqual(['start_tour', 'tour_next', 'tour_stop', 'tour_status']);
    for (const tool of tools()) {
      expect(tool.type).toBe('client');
      expect(tool.parameters.type).toBe('object');
    }
  });

  it('builds the tour choice from the script, so Myra can only name a tour that exists', () => {
    const start = byName('start_tour');
    expect(start.parameters.properties['tour']!.enum).toEqual([...TOUR_IDS]);
    expect(start.parameters.properties['tour']!.type).toBe('string');
    expect(start.parameters.required).toEqual(['tour']);
    for (const name of ['tour_next', 'tour_stop', 'tour_status']) expect(byName(name).parameters.properties).toEqual({});
  });

  it('describes each tool in English and Spanish and tells Myra to rely on the result status', () => {
    for (const tool of tools()) {
      expect(tool.description.length).toBeGreaterThan(80);
      expect(tool.description).toMatch(/status/i);
      expect(tool.description).toMatch(/done/);
      expect(tool.description).toContain('En español:');
    }
    expect(byName('start_tour').description).toContain(es.live.assistLabel);
    expect(byName('start_tour').description).toContain('Let Myra guide me around the site');
  });

  it('says a tour starts only after the person asks and has turned guidance on, and that Myra narrates only the verified stop', () => {
    const start = byName('start_tour').description;
    expect(start).toMatch(/only after/i);
    expect(start).toMatch(/narrate only/i);
    expect(byName('tour_stop').description).toMatch(/stop|pause/i);
    expect(byName('tour_next').description).toMatch(/next/i);
  });

  it('lists the existing tools first, then the tour tools, with no duplicate names', () => {
    const names = allToolsWithTour().map((tool) => tool['name']);
    expect(names).toEqual([...allLiveTools().map((tool) => tool['name']), 'start_tour', 'tour_next', 'tour_stop', 'tour_status']);
    expect(new Set(names).size).toBe(names.length);
  });

  it('returns fresh copies, so nothing can alter the definitions', () => {
    (tools()[0] as unknown as { name: string }).name = 'changed';
    expect(tools()[0]!.name).toBe('start_tour');
  });
});

// ---- handlers -------------------------------------------------------------

type Handler = { onStart?: (payload: { arguments: Record<string, unknown> }) => Promise<string | void> };

function harness(overrides: { current?: boolean; waiting?: boolean; granted?: boolean } = {}) {
  const handlers = new Map<string, Handler>();
  const unregistered: string[] = [];
  const client = {
    registerToolCallHandler: (name: string, handler: Handler) => {
      handlers.set(name, handler);
      return () => {
        unregistered.push(name);
      };
    },
  };
  const ok = (action: ActionResult['action']): ActionResult => doneResult(action, 'fine', evidence('tour-state'), { stop: 'dashboard' });
  const tour = {
    start: vi.fn(async (_id: string) => ok('start_tour')),
    next: vi.fn(async () => ok('tour_next')),
    stop: vi.fn(() => ok('tour_stop')),
    status: vi.fn(() => ok('tour_status')),
  } as unknown as TourController & Record<'start' | 'next' | 'stop' | 'status', ReturnType<typeof vi.fn>>;
  const auth = createAssistAuthorization(() => true);
  if (overrides.granted !== false) auth.grant();
  const unregister = registerTourTools(client, {
    isCurrent: () => overrides.current !== false,
    auth,
    tour,
    confirmationWaiting: () => overrides.waiting === true,
  });
  const call = async (name: string, args: Record<string, unknown> = {}) =>
    JSON.parse(String(await handlers.get(name)!.onStart!({ arguments: args }))) as Record<string, unknown>;
  return { handlers, tour, call, unregister, unregistered, auth };
}

describe('the tour tool handlers', () => {
  it('registers the four tools and returns a function that unregisters each', () => {
    const { handlers, unregister, unregistered } = harness();
    expect([...handlers.keys()]).toEqual(['start_tour', 'tour_next', 'tour_stop', 'tour_status']);
    expect(unregister).toHaveLength(4);
    for (const off of unregister) off();
    expect(unregistered).toEqual(['start_tour', 'tour_next', 'tour_stop', 'tour_status']);
  });

  it('starts the named tour and answers with the controller’s verified result as JSON', async () => {
    const { call, tour } = harness();
    const reply = await call('start_tour', { tour: 'guided_demo' });
    expect(tour.start).toHaveBeenCalledWith('guided_demo');
    expect(reply).toMatchObject({ status: 'done', action: 'start_tour', verifiedBy: 'tour-state', data: { stop: 'dashboard' } });
  });

  it.each(['', 'demo', 'site tour', '__proto__', 'constructor', 42, null, undefined, { a: 1 }, ['site_tour']])(
    'rejects a tour that is not in the script (%j) without starting anything',
    async (bad) => {
      const { call, tour } = harness();
      const reply = await call('start_tour', { tour: bad });
      expect(reply).toMatchObject({ status: 'rejected', action: 'start_tour', verifiedBy: 'none' });
      expect(tour.start).not.toHaveBeenCalled();
    },
  );

  it('rejects a call with no arguments at all', async () => {
    const { handlers, tour } = harness();
    const reply = JSON.parse(String(await handlers.get('start_tour')!.onStart!({} as never)));
    expect(reply.status).toBe('rejected');
    expect(tour.start).not.toHaveBeenCalled();
  });

  it('moves, stops and reads the tour through the controller', async () => {
    const { call, tour } = harness();
    expect(await call('tour_next')).toMatchObject({ status: 'done', action: 'tour_next' });
    expect(await call('tour_status')).toMatchObject({ status: 'done', action: 'tour_status' });
    expect(await call('tour_stop')).toMatchObject({ status: 'done', action: 'tour_stop' });
    expect(tour.next).toHaveBeenCalledTimes(1);
    expect(tour.status).toHaveBeenCalledTimes(1);
    expect(tour.stop).toHaveBeenCalledTimes(1);
  });

  it('refuses everything once the live session has ended, and touches nothing', async () => {
    const { call, tour } = harness({ current: false });
    for (const [name, args] of [['start_tour', { tour: 'site_tour' }], ['tour_next', {}], ['tour_stop', {}], ['tour_status', {}]] as const) {
      expect(await call(name, args)).toMatchObject({ status: 'rejected', verifiedBy: 'none' });
    }
    expect(tour.start).not.toHaveBeenCalled();
    expect(tour.next).not.toHaveBeenCalled();
    expect(tour.stop).not.toHaveBeenCalled();
    expect(tour.status).not.toHaveBeenCalled();
  });

  it('will not start a tour while a confirmation is waiting for the person', async () => {
    const { call, tour } = harness({ waiting: true });
    const reply = await call('start_tour', { tour: 'site_tour' });
    expect(reply).toMatchObject({ status: 'rejected' });
    expect(String(reply['detail'])).toMatch(/confirmation is waiting/i);
    expect(tour.start).not.toHaveBeenCalled();
  });

  it('will not move the tour while a confirmation is waiting for the person', async () => {
    const { call, tour } = harness({ waiting: true });
    const reply = await call('tour_next');
    expect(reply).toMatchObject({ status: 'rejected', action: 'tour_next' });
    expect(String(reply['detail'])).toMatch(/confirmation is waiting/i);
    expect(tour.next).not.toHaveBeenCalled();
  });

  it('answers a failure from the controller as failed, never as done', async () => {
    const { call, tour } = harness();
    tour.start.mockResolvedValueOnce(notDone('failed', 'start_tour', 'The app could not confirm that Dashboard opened.'));
    expect(await call('start_tour', { tour: 'site_tour' })).toMatchObject({ status: 'failed', verifiedBy: 'none' });
  });

  it('downgrades an unverified done result before it leaves the app', async () => {
    const { call, tour } = harness();
    tour.next.mockResolvedValueOnce({ status: 'done', action: 'tour_next', detail: 'Moved on.', verifiedBy: 'none' });
    expect(await call('tour_next')).toMatchObject({ status: 'failed', verifiedBy: 'none' });
  });

  it('turns a controller that throws into a failure, not a crash', async () => {
    const { call, tour } = harness();
    tour.status.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    expect(await call('tour_status')).toMatchObject({ status: 'failed' });
    tour.start.mockRejectedValueOnce(new Error('boom'));
    expect(await call('start_tour', { tour: 'site_tour' })).toMatchObject({ status: 'failed' });
  });
});

describe('the owner steps document', () => {
  const doc = readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../docs/planning/MYRA-ASSIST-PERSONA-OWNER-STEPS-2026-12-09.md'),
    'utf8',
  ).replace(/\r\n/g, '\n');
  const stage3 = doc.slice(doc.indexOf('## 6. Stage 3'));

  it('has a dated stage 3 section', () => {
    expect(doc).toContain('## 6. Stage 3');
    expect(stage3).toContain('2026-12-09');
  });

  it('copies the exact JSON of every tour tool, in the stage 3 section', () => {
    for (const tool of tourTools()) expect(stage3).toContain(JSON.stringify(tool, null, 2));
  });

  it('lists every stop of both tours by id and English title', () => {
    for (const id of TOUR_IDS) {
      for (const stop of TOURS[id].stops) {
        expect(stage3).toContain('`' + stop.id + '`');
        expect(stage3).toContain(titleFor(stop, 'en'));
      }
    }
  });

  it('explains the call caps and the rollback', () => {
    expect(stage3).toMatch(/270 seconds/);
    expect(stage3).toMatch(/60 seconds/);
    expect(stage3).toMatch(/### 6\.\d Rollback/);
  });
});
