import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

export const SEARCH_PARAM = 'q';

// Keeps a page's search text in the URL (?q=...) so the header search can open a page pre-filtered
export function useUrlSearchQuery(): [string, (value: string) => void] {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get(SEARCH_PARAM) ?? '';

  const setQuery = useCallback(
    (value: string) => {
      setSearchParams(
        (params) => {
          const next = new URLSearchParams(params);
          if (value) {
            next.set(SEARCH_PARAM, value);
          } else {
            next.delete(SEARCH_PARAM);
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  return [query, setQuery];
}
