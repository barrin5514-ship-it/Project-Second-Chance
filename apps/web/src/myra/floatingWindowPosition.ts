/**
 * FW-1 W8: where the floating call window sits. The position is a viewport
 * corner, clamped below the page header so it can never cover Urgent help or
 * Leave quickly, and remembered for this browser session only.
 */
export const CALL_CORNERS = ['bottom-right', 'bottom-left', 'top-left', 'top-right'] as const;
export type CallCorner = (typeof CALL_CORNERS)[number];

export const CALL_CORNER_KEY = 'psc.myra.callCorner';
export const CALL_GAP = 16;

export function readCallCorner(storage: Pick<Storage, 'getItem'> | null = safeStorage()): CallCorner {
  try {
    const value = storage?.getItem(CALL_CORNER_KEY);
    return CALL_CORNERS.find((corner) => corner === value) ?? 'bottom-right';
  } catch {
    return 'bottom-right';
  }
}

export function rememberCallCorner(
  corner: CallCorner,
  storage: Pick<Storage, 'setItem'> | null = safeStorage(),
): void {
  try {
    storage?.setItem(CALL_CORNER_KEY, corner);
  } catch {
    // The corner still holds for this page when storage is unavailable.
  }
}

export function nextCallCorner(corner: CallCorner): CallCorner {
  const index = CALL_CORNERS.indexOf(corner);
  return CALL_CORNERS[(index + 1) % CALL_CORNERS.length]!;
}

function safeStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export interface ClampedPosition {
  readonly left: number;
  readonly top: number;
}

/**
 * Keeps a dragged window fully inside the viewport and below the header. A
 * window too large for the space goes to the top-left of the usable area; the
 * stylesheet caps its height there.
 */
export function clampCallPosition(input: {
  left: number;
  top: number;
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
  headerBottom: number;
}): ClampedPosition {
  const minLeft = CALL_GAP;
  const minTop = Math.max(CALL_GAP, input.headerBottom + CALL_GAP);
  const maxLeft = Math.max(minLeft, input.viewportWidth - input.width - CALL_GAP);
  const maxTop = Math.max(minTop, input.viewportHeight - input.height - CALL_GAP);
  return {
    left: Math.min(Math.max(input.left, minLeft), maxLeft),
    top: Math.min(Math.max(input.top, minTop), maxTop),
  };
}

export function nearestCallCorner(input: {
  left: number;
  top: number;
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
}): CallCorner {
  const left = input.left + input.width / 2 < input.viewportWidth / 2;
  const top = input.top + input.height / 2 < input.viewportHeight / 2;
  if (top) return left ? 'top-left' : 'top-right';
  return left ? 'bottom-left' : 'bottom-right';
}

/** The stream's own ratio, or the 3:2 measured on 2026-12-13 before metadata. */
export function videoAspectRatio(videoWidth: number, videoHeight: number): string {
  if (!Number.isFinite(videoWidth) || !Number.isFinite(videoHeight) || videoWidth <= 0 || videoHeight <= 0) {
    return '3 / 2';
  }
  return `${videoWidth} / ${videoHeight}`;
}
