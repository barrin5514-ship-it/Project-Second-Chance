import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// Live Myra needs a microphone the person enabled and that heard their voice
// (owner directive 2026-12-13). jsdom has no microphone, so other tests get one
// that is already verified; the check itself is tested in MicrophoneSetup.test.tsx
// and AnamMyraPanel.micGate.test.tsx, which unmock this module.
vi.mock('../apps/web/src/myra/microphoneCheck', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../apps/web/src/myra/microphoneCheck')>();
  const track = { kind: 'audio', label: 'Test microphone', readyState: 'live', stop() {}, addEventListener() {}, removeEventListener() {} };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] } as unknown as MediaStream;
  return {
    ...actual,
    useMicrophoneCheck: () => ({
      status: 'ready' as const,
      devices: [{ id: 'test-mic', label: 'Test microphone' }],
      deviceId: 'test-mic',
      level: 0.3,
      heard: true,
      error: null,
      stream,
      enable: async () => undefined,
      select: async () => undefined,
      release: () => undefined,
    }),
  };
});
