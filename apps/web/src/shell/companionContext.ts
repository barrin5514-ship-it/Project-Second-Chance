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
