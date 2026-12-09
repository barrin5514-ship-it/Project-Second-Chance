import { createContext, useContext } from 'react';

export interface CompanionState {
  /** True when the page is rendered inside the persistent shell, which owns the Myra companion. */
  readonly inShell: boolean;
  /** True while the companion's live session is connecting, live, stopping or awaiting confirmed teardown. */
  readonly companionActive: boolean;
  /**
   * True when this page was mounted by an in-document shell navigation. The
   * shell then owns focus (it moves it to the page's h1), so page code must not
   * move focus as part of its initial load. Direct loads report false.
   */
  readonly arrivedByNavigation: boolean;
  /** Expands the shell's Myra video companion and moves focus into it. */
  readonly openCompanion: () => void;
  /**
   * Like openCompanion, for use just before the page that docks her is drawn:
   * the open is applied once that page has offered its dock slot, because
   * arriving at a docked placement always settles on her face. If no slot is
   * offered by the next page change, the request is dropped. Never starts a
   * session or a microphone.
   */
  readonly openCompanionOnArrival?: () => void;
  /**
   * A page may offer an in-layout column for the companion (the dashboard
   * welcome area). The companion is positioned over that column on wide
   * screens; it is never re-parented or remounted, so a live session survives.
   */
  readonly registerDockSlot?: (element: HTMLElement | null) => void;
}

const OUTSIDE_SHELL: CompanionState = {
  inShell: false,
  companionActive: false,
  arrivedByNavigation: false,
  openCompanion: () => undefined,
};

export const CompanionContext = createContext<CompanionState>(OUTSIDE_SHELL);

export function useCompanion(): CompanionState {
  return useContext(CompanionContext);
}
