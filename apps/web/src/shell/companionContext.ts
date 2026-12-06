import { createContext, useContext } from 'react';

export interface CompanionState {
  /** True when the page is rendered inside the persistent shell, which owns the Myra companion. */
  readonly inShell: boolean;
  /** True while the companion's live session is connecting, live, stopping or awaiting confirmed teardown. */
  readonly companionActive: boolean;
}

const OUTSIDE_SHELL: CompanionState = { inShell: false, companionActive: false };

export const CompanionContext = createContext<CompanionState>(OUTSIDE_SHELL);

export function useCompanion(): CompanionState {
  return useContext(CompanionContext);
}
