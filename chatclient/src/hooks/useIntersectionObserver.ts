import { useEffect, useRef, useCallback } from 'react';

interface UseIntersectionObserverOptions {
  onIntersect: (entries: IntersectionObserverEntry[]) => void;
  threshold?: number;
  debounceMs?: number;
}

export function useIntersectionObserver({
  onIntersect,
  threshold = 0.5,
  debounceMs = 500,
}: UseIntersectionObserverOptions) {
  const observerRef = useRef<IntersectionObserver | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const pendingEntriesRef = useRef<IntersectionObserverEntry[]>([]);
  const onIntersectRef = useRef(onIntersect);

  // Keep callback ref updated without recreating the observer
  useEffect(() => {
    onIntersectRef.current = onIntersect;
  });

  useEffect(() => {
    observerRef.current = new IntersectionObserver(
      (entries) => {
        const intersectingEntries = entries.filter(entry => entry.isIntersecting);

        if (intersectingEntries.length === 0) return;

        pendingEntriesRef.current.push(...intersectingEntries);

        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
        }

        timeoutRef.current = window.setTimeout(() => {
          if (pendingEntriesRef.current.length > 0) {
            onIntersectRef.current(pendingEntriesRef.current);
            pendingEntriesRef.current = [];
          }
        }, debounceMs);
      },
      { threshold }
    );

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [threshold, debounceMs]);

  const observe = useCallback((element: HTMLElement | null) => {
    if (element && observerRef.current) {
      observerRef.current.observe(element);
    }
  }, []);

  const unobserve = useCallback((element: HTMLElement | null) => {
    if (element && observerRef.current) {
      observerRef.current.unobserve(element);
    }
  }, []);

  return { observe, unobserve };
}
