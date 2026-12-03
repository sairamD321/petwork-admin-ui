import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createDashboardLoader,
  fetchDashboardBlueprint,
  type DashboardBlueprint,
  type DashboardResponse,
} from '../../api/dashboard';
import { fetchSessionLocationCode } from '../../api/userLocation';
import { resolveVariables, type DashboardVariables } from './dashboardData';

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; blueprint: DashboardBlueprint; variables: DashboardVariables };

export type DashboardLoader = (path: string) => Promise<DashboardResponse>;

/**
 * The dashboard's layout and the shared data loader its widgets read through. `refresh` (and every
 * `refreshIntervalSeconds`, while the tab is visible) swaps in a new loader so every widget reloads.
 */
export function useDashboard(blueprintUrl: string | null | undefined, label: string, paused: boolean) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  // A new loader (and version) per refresh: widgets reading the same URL still share one request.
  const [{ loader, version }, setLoader] = useState(() => ({ loader: createDashboardLoader() as DashboardLoader, version: 0 }));
  const [updatedAt, setUpdatedAt] = useState(() => new Date());
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const blueprint = await fetchDashboardBlueprint(blueprintUrl, label);
      // The user's location is only looked up when the layout uses it.
      const needsLocation = JSON.stringify(blueprint).includes('session.locationCode');
      const locationCode = needsLocation ? await fetchSessionLocationCode() : undefined;
      if (cancelled) return;
      setFilterValues(
        Object.fromEntries((blueprint.filters ?? []).map((f) => [f.field, f.rules?.[0]?.default ?? ''])),
      );
      setLoad({ status: 'ready', blueprint, variables: resolveVariables(blueprint.variables, { locationCode }) });
    })().catch((err: unknown) => {
      if (!cancelled) setLoad({ status: 'error', message: err instanceof Error ? err.message : 'Could not load the dashboard.' });
    });
    return () => {
      cancelled = true;
    };
  }, [blueprintUrl, label, attempt]);

  const refresh = useCallback(() => {
    setLoader((prev) => ({ loader: createDashboardLoader(), version: prev.version + 1 }));
    setUpdatedAt(new Date());
  }, []);

  const seconds = load.status === 'ready' ? load.blueprint.dashboard.refreshIntervalSeconds ?? 0 : 0;
  useEffect(() => {
    if (!seconds || paused) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, Math.max(seconds, 15) * 1000);
    return () => window.clearInterval(timer);
  }, [seconds, paused, refresh]);

  const setFilter = useCallback((field: string, value: string) => {
    setFilterValues((prev) => ({ ...prev, [field]: value }));
    setUpdatedAt(new Date());
  }, []);

  const retry = useCallback(() => {
    setLoad({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return useMemo(
    () => ({ load, loader, version, updatedAt, filterValues, setFilter, refresh, retry }),
    [load, loader, version, updatedAt, filterValues, setFilter, refresh, retry],
  );
}
