import { createContext, useContext } from 'react';

// Context for providing a custom portal container (useful for fullscreen mode)
export const PortalContainerContext = createContext<HTMLElement | null>(null);

export function usePortalContainer(): HTMLElement {
  const container = useContext(PortalContainerContext);
  return container || document.body;
}
