/**
 * Owner live test, December 13: the call ended at the app's 4:30 limit with no
 * spoken warning and no clock in the corner window. The SDK is mocked; no
 * provider session is started and no minutes are used.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => {
  const listeners = new Map<string, ((...args: unknown[]) => void)[]>();
  const client = {
    registerToolCallHandler: vi.fn(() => () => undefined),
    addListener: vi.fn((event: string, callback: (...args: unknown[]) => void) => {
      listeners.set(event, [...(listeners.get(event) ?? []), callback]);
    }),
    removeListener: vi.fn(),
    streamToVideoElement: vi.fn(async (): Promise<void> => undefined),
    stopStreaming: vi.fn((): Promise<void> => Promise.resolve()),
    sendUserMessage: vi.fn(),
    addContext: vi.fn(),
    talk: vi.fn(async (_content: string): Promise<void> => undefined),
    muteInputAudio: vi.fn(() => ({ isMuted: true })),
    unmuteInputAudio: vi.fn(() => ({ isMuted: false })),
    emit(event: string, ...args: unknown[]) {
      for (const callback of listeners.get(event) ?? []) callback(...args);
    },
    reset() {
      listeners.clear();
      client.talk.mockClear();
      client.stopStreaming.mockClear();
    },
  };
  return {
    client,
    createClient: vi.fn(() => client),
    AnamEvent: {
      CONNECTION_ESTABLISHED: 'CONNECTION_ESTABLISHED',
      SESSION_READY: 'SESSION_READY',
      CONNECTION_CLOSED: 'CONNECTION_CLOSED',
      MIC_PERMISSION_DENIED: 'MIC_PERMISSION_DENIED',
      MESSAGE_HISTORY_UPDATED: 'MESSAGE_HISTORY_UPDATED',
      MESSAGE_STREAM_EVENT_RECEIVED: 'MESSAGE_STREAM_EVENT_RECEIVED',
    },
  };
});
const anam = vi.hoisted(() => ({
  requestAnamToken: vi.fn(async () => ({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_1', csrf: 'csrf_1', providerSessionSeconds: 300 })),
  reportAnamAttempt: vi.fn(async (_input: { attemptId: string; action: 'started' | 'stop'; csrf: string }) => true),
}));

vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));
vi.mock('./anamClient', () => anam);

import AnamMyraPanel from './AnamMyraPanel';
import { callMayBeOpen, resetCallGuardForTests } from './callGuard';
import { isMyraSpeechActive, resetBrowserSpeechStateForTests } from '../voice/browserSpeech';
import { en } from '../i18n/messages/en';

beforeEach(() => {
  sdk.client.reset();
  sdk.createClient.mockClear();
  resetBrowserSpeechStateForTests();
  resetCallGuardForTests();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

async function goLive(faceOnly = false): Promise<ReturnType<typeof render>> {
  const view = render(<AnamMyraPanel faceOnly={faceOnly} />);
  if (faceOnly) view.rerender(<AnamMyraPanel faceOnly={false} />);
  fireEvent.click(screen.getByRole('checkbox', { name: /I agree to a live video call/i }));
  fireEvent.click(screen.getByRole('button', { name: en.live.start }));
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    sdk.client.emit(sdk.AnamEvent.SESSION_READY);
  });
  if (faceOnly) view.rerender(<AnamMyraPanel faceOnly />);
  return view;
}

/** Keeps the call from ending as "quiet" while time passes. */
async function talkFor(seconds: number): Promise<void> {
  for (let i = 0; i < seconds; i += 20) {
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [{ id: `u${i}`, role: 'user', content: `still here ${i}` }]);
      await vi.advanceTimersByTimeAsync(Math.min(20, seconds - i) * 1000);
    });
  }
}

const spoken = () => sdk.client.talk.mock.calls.map((call) => String(call[0]));


const close = () => sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED, 'CONNECTION_CLOSED_CODE_SIGNALLING_CLIENT_CONNECTION_FAILURE', 'synthetic');
const stops = () => anam.reportAnamAttempt.mock.calls.filter(([x]) => x.action === 'stop');
function deferred() { let resolve!: () => void; const promise = new Promise<void>(r => { resolve = r; }); return { promise, resolve }; }
const consent=()=>fireEvent.click(screen.getByRole('checkbox', { name: /I agree to a live video call/i }));
it('probe: duplicate remote closes stop exactly once and report after teardown', async () => {
 const d=deferred(); sdk.client.stopStreaming.mockReturnValueOnce(d.promise); await goLive();
 await act(async()=>{close();close();});
 expect(sdk.client.stopStreaming).toHaveBeenCalledTimes(1); expect(stops()).toHaveLength(0);
 consent(); expect(screen.getByRole('button',{name:en.live.startNew})).toBeDisabled();
 await act(async()=>{d.resolve();}); expect(stops()).toHaveLength(1);
 expect(screen.getByRole('button',{name:en.live.startNew})).toBeEnabled();
});
it('probe: rejected stop retains guard without a stop report',async()=>{
 sdk.client.stopStreaming.mockRejectedValueOnce(new Error('synthetic'));
 await goLive(); await act(async()=>{close();});
 expect(screen.getByRole('alert')).toHaveTextContent(en.live.errors.closing);
 expect(stops()).toHaveLength(0); expect(isMyraSpeechActive()).toBe(true);
});
it('probe: unmount pending teardown must preserve timeout and cross-panel hold',async()=>{
 sdk.client.stopStreaming.mockReturnValueOnce(new Promise<void>(()=>undefined));
 const view=await goLive(); await act(async()=>{close();}); view.unmount();
 await act(async()=>{await vi.advanceTimersByTimeAsync(10001);});
 expect(stops()).toHaveLength(0); expect(isMyraSpeechActive()).toBe(true);
 expect(callMayBeOpen()).toBe(true);
});
it('probe: unmount pending teardown that resolves releases speech',async()=>{
 const d=deferred(); sdk.client.stopStreaming.mockReturnValueOnce(d.promise);
 const view=await goLive(); await act(async()=>{close();}); view.unmount();
 await act(async()=>{d.resolve();}); expect(stops()).toHaveLength(1); expect(isMyraSpeechActive()).toBe(false);
});
it('probe: close during pending startup must wait to release attempt',async()=>{
 const d=deferred(); sdk.client.streamToVideoElement.mockReturnValueOnce(d.promise);
 render(<AnamMyraPanel/>); consent(); fireEvent.click(screen.getByRole('button',{name:en.live.start}));
 await act(async()=>{await Promise.resolve();}); await act(async()=>{close();});
 const early=stops().length; await act(async()=>{d.resolve();});
 console.log('CONNECTING_PROBE',JSON.stringify({earlyReports:early,totalStops:sdk.client.stopStreaming.mock.calls.length}));
 expect(early).toBe(0); expect(stops()).toHaveLength(1); expect(sdk.client.stopStreaming).toHaveBeenCalledTimes(1);
});
it('probe: failed token start permits retry',async()=>{
 anam.requestAnamToken.mockRejectedValueOnce(new Error('synthetic'));
 render(<AnamMyraPanel/>); consent(); await act(async()=>{fireEvent.click(screen.getByRole('button',{name:en.live.start}));});
 consent(); await act(async()=>{fireEvent.click(screen.getByRole('button',{name:en.live.startNew}));});
 expect(anam.requestAnamToken).toHaveBeenCalledTimes(2);
});
it('probe: generation mismatch token return permits retry',async()=>{
 let resolve!: (g:any)=>void; anam.requestAnamToken.mockReturnValueOnce(new Promise(r=>{resolve=r;}));
 const view=render(<AnamMyraPanel/>); consent(); fireEvent.click(screen.getByRole('button',{name:en.live.start}));
 await act(async()=>{ for(let turn=0;turn<4;turn+=1) await Promise.resolve(); });
 expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);
 view.rerender(<AnamMyraPanel lowData/>);
 await act(async()=>{resolve({token:'synthetic',attemptId:'att_late',csrf:'csrf_late',providerSessionSeconds:300});});
 view.rerender(<AnamMyraPanel/>); consent(); await act(async()=>{fireEvent.click(screen.getByRole('button',{name:en.live.startNew}));});
 expect(anam.requestAnamToken).toHaveBeenCalledTimes(2); expect(sdk.createClient).toHaveBeenCalledTimes(1);
});
it('probe: old generation close callback ignored',async()=>{
 await goLive(); const old=sdk.client.addListener.mock.calls.find(([e])=>e===sdk.AnamEvent.CONNECTION_CLOSED)![1];
 await act(async()=>{close();}); consent(); await act(async()=>{fireEvent.click(screen.getByRole('button',{name:en.live.startNew}));});
 const count=sdk.client.stopStreaming.mock.calls.length;
 await act(async()=>{old('CONNECTION_CLOSED_CODE_WEBRTC_FAILURE','stale');});
 expect(sdk.client.stopStreaming).toHaveBeenCalledTimes(count); expect(anam.requestAnamToken).toHaveBeenCalledTimes(2);
});

it('probe: remount cannot mint while old remote stop never settled',async()=>{
 sdk.client.stopStreaming.mockReturnValueOnce(new Promise<void>(()=>undefined));
 const view=await goLive(); await act(async()=>{close();}); view.unmount();
 await act(async()=>{await vi.advanceTimersByTimeAsync(10001);});
 render(<AnamMyraPanel microphoneMayBeOpen={callMayBeOpen()}/>); consent();
 const button=screen.getByRole('button',{name:en.live.startNew});
 const enabled=!button.hasAttribute('disabled');
 await act(async()=>{fireEvent.click(button);});
 console.log('REMOUNT_PROBE',JSON.stringify({enabled,newTokenRequests:anam.requestAnamToken.mock.calls.length,oldSpeechStillActive:isMyraSpeechActive()}));
 expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);
});
it('probe: End concurrent with remote close must keep pending teardown guard',async()=>{
 sdk.client.stopStreaming.mockReturnValueOnce(new Promise<void>(()=>undefined));
 await goLive(); const end=screen.getByRole('button',{name:en.live.end});
 await act(async()=>{close();fireEvent.click(end);}); consent();
 const enabled=!screen.getByRole('button',{name:en.live.startNew}).hasAttribute('disabled');
 await act(async()=>{await vi.advanceTimersByTimeAsync(10001);});
 console.log('END_RACE_PROBE',JSON.stringify({enabled,speech:isMyraSpeechActive(),warning:screen.queryByRole('alert')?.textContent,stopReports:stops().length}));
 expect(screen.getByRole('button',{name:en.live.startNew})).toBeDisabled();
 expect(screen.getByRole('alert')).toHaveTextContent(en.live.errors.closing);
});

it('probe: close during connecting after SDK initiation stops exactly once',async()=>{
 render(<AnamMyraPanel/>); consent(); fireEvent.click(screen.getByRole('button',{name:en.live.start}));
 await act(async()=>{await Promise.resolve();});
 // FW-1 call window: while connecting, no Start control exists at all (was a disabled 'Connecting...' button).
  expect(screen.getByRole('region',{name:en.live.regionLabel})).toHaveAttribute('data-anam-phase','connecting'); expect(screen.queryByRole('button',{name:en.live.start})).not.toBeInTheDocument();
 await act(async()=>{close();close();});
 expect(sdk.client.stopStreaming).toHaveBeenCalledTimes(1); expect(stops()).toHaveLength(1);
 expect(anam.requestAnamToken).toHaveBeenCalledTimes(1); expect(sdk.createClient).toHaveBeenCalledTimes(1);
});
it('probe: synchronous createClient throw permits retry',async()=>{
 sdk.createClient.mockImplementationOnce(()=>{throw new Error('synthetic create failure');});
 render(<AnamMyraPanel/>); consent(); await act(async()=>{fireEvent.click(screen.getByRole('button',{name:en.live.start}));});
 consent(); await act(async()=>{fireEvent.click(screen.getByRole('button',{name:en.live.startNew}));});
 expect(anam.requestAnamToken).toHaveBeenCalledTimes(2); expect(sdk.createClient).toHaveBeenCalledTimes(2);
});
