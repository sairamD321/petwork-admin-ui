import { useCallback, useEffect, useRef, useState } from 'react';
import { searchRecords, type DataRecord } from '../../api/records';

/** Typing waits this long after the last keystroke; dropdown picks go out immediately. */
const TYPING_DELAY_MS = 350;

export type SearchResults =
  | { status: 'idle' }
  | { status: 'loading'; records?: DataRecord[] }
  | { status: 'error'; message: string }
  | { status: 'ready'; records: DataRecord[]; page: number; hasNext: boolean; totalPages?: number };

/**
 * Fetches `{dataApi}?field=value&page={page}&size=24` from the backend whenever the filters or the page
 * change. New filters start again at page 0. `debounce` delays the request while the user is still typing.
 * `version` refetches the current page after a change (a save, a delete, an order placed).
 */
export function useSearchResults(
  dataApi: string,
  filters: Record<string, string>,
  debounce: boolean,
  version: unknown,
) {
  const [results, setResults] = useState<SearchResults>({ status: 'idle' });
  const [page, setPage] = useState(0);
  // Each request gets an id; responses from an older request are ignored.
  const requestId = useRef(0);
  const key = JSON.stringify(filters);
  const active = key !== '{}';

  // Different filters: back to the first page.
  const [pageKey, setPageKey] = useState(key);
  if (pageKey !== key) {
    setPageKey(key);
    setPage(0);
  }

  useEffect(() => {
    const id = ++requestId.current;
    if (!active) {
      setResults({ status: 'idle' });
      return;
    }
    // Keep the previous results on screen (dimmed) while the new ones load.
    setResults((prev) => ({
      status: 'loading',
      records: prev.status === 'ready' || prev.status === 'loading' ? prev.records : undefined,
    }));
    const timer = setTimeout(
      () => {
        searchRecords(dataApi, JSON.parse(key) as Record<string, string>, page)
          .then((result) => {
            if (id === requestId.current) setResults({ status: 'ready', page, ...result });
          })
          .catch((err: unknown) => {
            if (id === requestId.current) {
              setResults({ status: 'error', message: err instanceof Error ? err.message : 'Search failed.' });
            }
          });
      },
      debounce && page === 0 ? TYPING_DELAY_MS : 0,
    );
    return () => clearTimeout(timer);
    // `debounce` only shapes the delay; it must not trigger a request of its own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataApi, key, active, version, page]);

  const goToPage = useCallback((next: number) => {
    if (next >= 0) setPage(next);
  }, []);

  return { results, page, goToPage };
}
