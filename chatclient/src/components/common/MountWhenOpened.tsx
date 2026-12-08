import { Suspense, useState, type ReactNode } from 'react';

interface MountWhenOpenedProps {
  open: boolean;
  children: ReactNode;
}

/**
 * Renders a lazily-loaded dialog only once it has been opened for the first time, then keeps it
 * mounted (so later opens/closes behave exactly like an always-mounted dialog). Until the first
 * open, the dialog's chunk is not needed at all.
 */
export function MountWhenOpened({ open, children }: MountWhenOpenedProps) {
  const [hasOpened, setHasOpened] = useState(open);
  if (open && !hasOpened) {
    setHasOpened(true);
  }
  if (!hasOpened && !open) return null;
  return <Suspense fallback={null}>{children}</Suspense>;
}
