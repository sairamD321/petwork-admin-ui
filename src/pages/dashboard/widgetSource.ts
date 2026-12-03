import type { DashboardDataSource, DashboardResponse } from '../../api/dashboard';
import { buildApiPath, type DashboardVariables } from './dashboardData';
import type { DashboardLoader } from './useDashboard';

/** What every widget needs to fetch its data. */
export interface WidgetContext {
  loader: DashboardLoader;
  /** Goes up on every refresh: widgets reload when it changes. */
  version: number;
  variables: DashboardVariables;
  filterValues: Record<string, string>;
  dataSources: Record<string, DashboardDataSource>;
}

interface SourceRef {
  dataSource?: string;
  dataApi?: string;
  applyFilters?: string[];
}

/**
 * The URL a widget reads: its own `dataApi` (with its own filters), or its shared `dataSource` (with
 * the source's filters, so e.g. `ordersTodayAllLocations` ignores the location filter).
 */
export function sourcePath(ctx: WidgetContext, ref: SourceRef, inheritedFilters?: string[]): string | undefined {
  if (ref.dataApi) {
    return buildApiPath(ref.dataApi, ctx.variables, ref.applyFilters ?? inheritedFilters, ctx.filterValues);
  }
  const source = ref.dataSource ? ctx.dataSources[ref.dataSource] : undefined;
  return source ? buildApiPath(source.dataApi, ctx.variables, source.applyFilters, ctx.filterValues) : undefined;
}

export function fetchSource(ctx: WidgetContext, path: string | undefined): Promise<DashboardResponse> {
  return path ? ctx.loader(path) : Promise.reject(new Error('This widget has no data source.'));
}
