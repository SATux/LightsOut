import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Hook for lazy loading off-screen panels using IntersectionObserver.
 * Returns a ref to attach to the panel element and a boolean indicating
 * whether the panel has been visible (and should render its content).
 */
export function useLazyPanel(options?: IntersectionObserverInit) {
  const ref = useRef<HTMLDivElement>(null);
  const [hasBeenVisible, setHasBeenVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || hasBeenVisible) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setHasBeenVisible(true);
          observer.disconnect();
        }
      },
      {
        rootMargin: '200px', // Start loading 200px before entering viewport
        threshold: 0,
        ...options,
      }
    );

    observer.observe(element);

    return () => observer.disconnect();
  }, [hasBeenVisible, options]);

  const reset = useCallback(() => {
    setHasBeenVisible(false);
  }, []);

  return { ref, hasBeenVisible, reset };
}
