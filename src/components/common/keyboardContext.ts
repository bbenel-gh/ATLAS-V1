import { createContext, useContext } from 'react';

/**
 * Lets a TextField ask the Screen around it to keep the focused box above the
 * keyboard (D-58). Outside a Screen it does nothing.
 */
export const KeepInViewContext = createContext<() => void>(() => undefined);

export function useKeepInView(): () => void {
  return useContext(KeepInViewContext);
}
