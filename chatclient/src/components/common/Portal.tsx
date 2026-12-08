import { createPortal } from 'react-dom';

interface PortalProps {
  children: React.ReactNode;
  container?: HTMLElement;
}

/**
 * Portal component - Renders children outside the DOM hierarchy
 *
 * Uses React's createPortal to render content to document.body or a custom container.
 * This breaks out of parent stacking contexts, solving z-index issues.
 * The app is client-rendered only, so document.body is always available on first render.
 */
export function Portal({ children, container }: PortalProps) {
  return createPortal(children, container || document.body);
}
