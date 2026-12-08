import { useCallback, useState } from 'react';

// Page index (0-based) that falls back to 0 whenever resetKey changes (e.g. new search or filter).
// Derived during render instead of resetting in an effect, so no request is ever made for a stale page.
export function useResettablePage(resetKey: string): [number, (page: number) => void] {
  const [state, setState] = useState({ key: resetKey, page: 0 });
  const page = state.key === resetKey ? state.page : 0;

  const setPage = useCallback((next: number) => setState({ key: resetKey, page: next }), [resetKey]);

  return [page, setPage];
}
