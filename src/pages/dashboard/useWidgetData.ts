import { useEffect, useRef, useState } from 'react';

export interface WidgetData<T> {
  data?: T;
  error?: string;
  loading: boolean;
}

interface Loaded<T> {
  key?: string;
  data?: T;
  error?: string;
}

/**
 * Runs `load` whenever `key` changes (a refresh or a new URL). While reloading, the previous data
 * stays on screen, so an automatic refresh never blanks the dashboard.
 */
export function useWidgetData<T>(load: () => Promise<T>, key: string): WidgetData<T> {
  const [state, setState] = useState<Loaded<T>>({});
  // `load` is rebuilt every render; only `key` says it asks for something new.
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    let cancelled = false;
    loadRef.current().then(
      (data) => {
        if (!cancelled) setState({ key, data });
      },
      (err: unknown) => {
        if (!cancelled) setState({ key, error: err instanceof Error ? err.message : 'Could not load.' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key]);

  const current = state.key === key;
  return { data: state.data, error: current ? state.error : undefined, loading: !current };
}
