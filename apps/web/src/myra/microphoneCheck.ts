/**
 * Microphone setup before live Myra (owner directive, 2026-12-13).
 *
 * The person opens the microphone themselves with a button, sees which one is
 * used, can choose another, and sees a level that proves their voice reaches
 * the browser. Live Myra then receives this same verified stream, so the Anam
 * SDK never opens a microphone on its own. Nothing here contacts Anam or sends
 * audio anywhere; the meter only reads levels inside this browser tab.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export interface MicrophoneMeter {
  /** Peak level of the latest audio, 0 (silence) to 1 (full scale). */
  read(): number;
  close(): void;
}

export interface MicrophoneCheckDeps {
  mediaDevices?: Pick<MediaDevices, 'getUserMedia' | 'enumerateDevices'>;
  createMeter?: (stream: MediaStream) => MicrophoneMeter;
}

export type MicrophoneErrorKind = 'denied' | 'busy' | 'notFound' | 'unsupported' | 'other';

export interface MicrophoneCheck {
  status: 'idle' | 'requesting' | 'ready' | 'error';
  devices: { id: string; label: string }[];
  deviceId: string | null;
  /** 0 to 1, refreshed several times a second while ready. */
  level: number;
  /** True once real sound above the speaking threshold reached the meter. */
  heard: boolean;
  error: { kind: MicrophoneErrorKind; detail: string } | null;
  stream: MediaStream | null;
  enable(): Promise<void>;
  select(deviceId: string): Promise<void>;
  release(): void;
}

/** Peak level that counts as a voice rather than room noise (about -22 dBFS). */
export const VOICE_THRESHOLD = 0.08;
const POLL_MS = 100;

/** The same processing the Anam SDK asks for, so Myra hears an echo-cancelled voice. */
const PROCESSING: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: { ideal: 1 },
};

function classify(error: unknown): { kind: MicrophoneErrorKind; detail: string } {
  const name = (error as { name?: unknown } | null)?.name;
  const message = (error as { message?: unknown } | null)?.message;
  const detail = `${typeof name === 'string' ? name : 'Error'}: ${typeof message === 'string' ? message : String(error)}`.slice(0, 200);
  if (name === 'NotAllowedError' || name === 'SecurityError') return { kind: 'denied', detail };
  if (name === 'NotReadableError' || name === 'AbortError' || name === 'TrackStartError') return { kind: 'busy', detail };
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') return { kind: 'notFound', detail };
  return { kind: 'other', detail };
}

/** Browser meter: an analyser on the stream, read on demand. Never records or sends audio. */
export function createAudioContextMeter(stream: MediaStream): MicrophoneMeter {
  const scope = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Context = scope.AudioContext ?? scope.webkitAudioContext;
  if (Context === undefined) return { read: () => 0, close: () => undefined };
  const context = new Context();
  void context.resume().catch(() => undefined);
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);
  return {
    read() {
      analyser.getFloatTimeDomainData(buffer);
      let peak = 0;
      for (const sample of buffer) peak = Math.max(peak, Math.abs(sample));
      return Math.min(1, peak);
    },
    close() {
      source.disconnect();
      void context.close().catch(() => undefined);
    },
  };
}

export function useMicrophoneCheck(deps: MicrophoneCheckDeps = {}): MicrophoneCheck {
  const [status, setStatus] = useState<MicrophoneCheck['status']>('idle');
  const [devices, setDevices] = useState<MicrophoneCheck['devices']>([]);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);
  const [error, setError] = useState<MicrophoneCheck['error']>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);

  const depsRef = useRef(deps);
  depsRef.current = deps;
  const streamRef = useRef<MediaStream | null>(null);
  const meterRef = useRef<MicrophoneMeter | null>(null);
  const timerRef = useRef<number | null>(null);
  const requestRef = useRef(0);
  const mountedRef = useRef(true);

  const stopCurrent = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    meterRef.current?.close();
    meterRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const resetToIdle = useCallback(() => {
    stopCurrent();
    setStream(null);
    setHeard(false);
    setLevel(0);
    setStatus('idle');
  }, [stopCurrent]);

  const open = useCallback(
    async (wanted: string | null) => {
      const request = ++requestRef.current;
      stopCurrent();
      setStream(null);
      setHeard(false);
      setLevel(0);
      setError(null);
      setStatus('requesting');
      const media = depsRef.current.mediaDevices ?? (typeof navigator === 'undefined' ? undefined : navigator.mediaDevices);
      if (media === undefined || typeof media.getUserMedia !== 'function') {
        setError({ kind: 'unsupported', detail: 'navigator.mediaDevices is not available' });
        setStatus('error');
        return;
      }
      let opened: MediaStream;
      try {
        opened = await media.getUserMedia({
          audio: wanted === null ? { ...PROCESSING } : { ...PROCESSING, deviceId: { exact: wanted } },
        });
      } catch (caught) {
        if (request !== requestRef.current || !mountedRef.current) return;
        setError(classify(caught));
        setStatus('error');
        return;
      }
      if (request !== requestRef.current || !mountedRef.current) {
        opened.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = opened;
      const track = opened.getAudioTracks()[0];
      // Labels are only readable once permission is granted, so list after opening.
      let inputs: MicrophoneCheck['devices'] = [];
      try {
        inputs = (await media.enumerateDevices())
          .filter((device) => device.kind === 'audioinput')
          .map((device, index) => ({ id: device.deviceId, label: device.label || `Microphone ${index + 1}` }));
      } catch {
        inputs = [];
      }
      if (request !== requestRef.current || !mountedRef.current) return;
      // Windows lists "Default" and "Communications" entries that repeat real devices.
      const listed = inputs.filter((device) => device.id !== 'default' && device.id !== 'communications');
      const shown = listed.length > 0 ? listed : inputs;
      let settingsId: string | null = null;
      try {
        settingsId = track?.getSettings?.().deviceId ?? null;
      } catch {
        settingsId = null;
      }
      const current =
        (wanted !== null && shown.some((device) => device.id === wanted) ? wanted : null) ??
        (settingsId !== null && shown.some((device) => device.id === settingsId) ? settingsId : null) ??
        shown.find((device) => device.label === track?.label)?.id ??
        shown[0]?.id ??
        null;
      setDevices(shown);
      setDeviceId(current);
      // Live Myra stops this track when her session ends; then the check starts over.
      track?.addEventListener?.('ended', () => {
        if (streamRef.current !== opened || !mountedRef.current) return;
        requestRef.current += 1;
        resetToIdle();
      });
      const meter = (depsRef.current.createMeter ?? createAudioContextMeter)(opened);
      meterRef.current = meter;
      timerRef.current = window.setInterval(() => {
        // track.stop() (used by the SDK when a call ends) fires no "ended" event:
        // a microphone that is no longer live is not a verified microphone.
        if (track !== undefined && track.readyState !== 'live') {
          if (streamRef.current !== opened || !mountedRef.current) return;
          requestRef.current += 1;
          resetToIdle();
          return;
        }
        const value = meter.read();
        setLevel(value);
        if (value >= VOICE_THRESHOLD) setHeard(true);
      }, POLL_MS);
      setStream(opened);
      setStatus('ready');
    },
    [resetToIdle, stopCurrent],
  );

  const release = useCallback(() => {
    requestRef.current += 1;
    setError(null);
    resetToIdle();
  }, [resetToIdle]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestRef.current += 1;
      stopCurrent();
    };
  }, [stopCurrent]);

  return {
    status,
    devices,
    deviceId,
    level,
    heard,
    error,
    stream,
    enable: () => open(deviceId),
    select: (id: string) => open(id),
    release,
  };
}
