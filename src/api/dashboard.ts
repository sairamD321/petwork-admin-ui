import { ApiError, apiRequestWithHeaders } from './client';
import { resolveApiPath, type SearchField } from './blueprint';
import { BUILT_IN_DASHBOARDS } from '../pages/dashboard/builtInDashboards';

// --- Dashboard blueprint (GET {dataTableBluePrintUrl} of the Dashboard menu) ---

export type ValueFormat = 'currency' | 'number' | 'relativeTime';
export type AlertTone = 'info' | 'warning' | 'critical';

export interface AlertRule {
  operator: '>' | '>=' | '<' | '<=' | '==' | '!=';
  value: number;
  tone: AlertTone;
}

export interface ViewAll {
  blueprintApi: string;
}

/** Shared by every widget type. */
interface WidgetBase {
  widgetId: string;
  displayName?: string;
  toolTip?: string;
  /** Width in a 12-column grid. */
  colSpan?: number;
  /** `false` hides the widget on phones. */
  mobileDisplay?: boolean;
  /** Filters (by field) added to this widget's query string. */
  applyFilters?: string[];
  viewAll?: ViewAll;
}

/** Where a widget's numbers come from: a shared `dataSource`, or its own `dataApi`. */
interface WidgetSource {
  dataSource?: string;
  dataApi?: string;
  /** `header`: the value is the `countHeader` response header (e.g. `X-Total-Count`). */
  valueSource?: 'header' | 'body';
  countHeader?: string;
}

export interface KpiWidget extends WidgetBase, WidgetSource {
  widgetType: 'kpi';
  iconName?: string;
  valuePath?: string;
  format?: ValueFormat;
  currency?: string;
  alertWhen?: AlertRule;
}

export interface ChartSeries extends WidgetSource {
  label: string;
}

export interface ChartWidget extends WidgetBase, WidgetSource {
  widgetType: 'chart';
  chartType: 'bar' | 'horizontalBar' | 'line' | 'donut';
  itemsPath?: string;
  labelField?: string;
  fallbackLabelField?: string;
  /** Code -> display label, e.g. `{ CASH: 'Cash' }`. */
  labels?: Record<string, string>;
  labelFormat?: 'hour' | 'dayMonth';
  valueField?: string;
  /** One value per entry, each from its own API (e.g. transfer counts by status). */
  series?: ChartSeries[];
  xAxisLabel?: string;
  yAxisLabel?: string;
  format?: ValueFormat;
  currency?: string;
  emptyMessage?: string;
}

export interface TableColumn {
  field: string;
  displayName: string;
  mobileDisplay?: boolean;
  format?: ValueFormat;
}

export interface TableRowAction {
  action: string;
  displayName: string;
  iconToolTip?: string;
  iconName?: string;
  dataApi?: string;
  blueprintApi?: string;
  visibilityCriteria?: string;
}

export interface TableWidget extends WidgetBase {
  widgetType: 'dataTable';
  dataApi: string;
  dataGrid: TableColumn[];
  rowLevelactions?: TableRowAction[];
  mappings?: Record<string, string>;
  emptyMessage?: string;
}

export interface QuickAction {
  action: string;
  displayName: string;
  iconName?: string;
  blueprintApi: string;
}

export interface QuickActionsWidget extends WidgetBase {
  widgetType: 'quickActions';
  actions: QuickAction[];
}

export type DashboardWidget = KpiWidget | ChartWidget | TableWidget | QuickActionsWidget;

export interface DashboardSection {
  sectionId: string;
  title?: string;
  widgets: DashboardWidget[];
}

export interface DashboardDataSource {
  dataApi: string;
  applyFilters?: string[];
  toolTip?: string;
}

export interface DashboardBlueprint {
  dashboard: {
    code: string;
    title: string;
    subTitle?: string;
    audience?: string;
    schemaVersion?: number;
    refreshIntervalSeconds?: number;
    layout?: { columns?: number; mobileColumns?: number };
    notes?: string;
  };
  /** Numbers are used as-is; text values describe values the screen works out (dates, the user's location). */
  variables?: Record<string, string | number>;
  dataSources?: Record<string, DashboardDataSource>;
  filters?: SearchField[];
  sections: DashboardSection[];
}

export const isDashboardBlueprint = (body: unknown): body is DashboardBlueprint =>
  !!body &&
  typeof body === 'object' &&
  Array.isArray((body as { sections?: unknown }).sections) &&
  !!(body as { dashboard?: unknown }).dashboard;

/** The bundled dashboard whose code is named in the blueprint URL or menu label, if any. */
function builtInFor(url: string | null | undefined, label: string): DashboardBlueprint | undefined {
  const hint = `${url ?? ''} ${label}`.toLowerCase();
  return BUILT_IN_DASHBOARDS.find((d) => hint.includes(d.dashboard.code.toLowerCase()))
    ?? BUILT_IN_DASHBOARDS.find((d) => hint.includes((d.dashboard.audience ?? '').toLowerCase()));
}

/**
 * The dashboard layout: the menu's blueprint from the backend; while the backend doesn't serve it yet
 * (404 / not a dashboard), the bundled copy with the same code (`storeDashboard`, `adminDashboard`).
 */
export async function fetchDashboardBlueprint(url: string | null | undefined, label: string): Promise<DashboardBlueprint> {
  const fallback = builtInFor(url, label);
  if (!url) {
    if (fallback) return fallback;
    throw new Error('No dashboard is set up for this menu.');
  }
  try {
    const { data } = await apiRequestWithHeaders<unknown>(resolveApiPath(url));
    if (isDashboardBlueprint(data)) return data;
    if (fallback) return fallback;
    throw new Error('The dashboard layout from the server could not be read.');
  } catch (err) {
    if (fallback && err instanceof ApiError && err.status !== 401) return fallback;
    throw err;
  }
}

// --- Widget data ---

export interface DashboardResponse {
  body: unknown;
  headers: Headers;
}

/**
 * Loads widget data, sharing requests: widgets reading the same URL (e.g. three KPIs on
 * `orders/summary`) make one call. Make a new loader to refresh (a new loader fetches everything again).
 */
export function createDashboardLoader(): (path: string) => Promise<DashboardResponse> {
  const requests = new Map<string, Promise<DashboardResponse>>();
  return (path) => {
    const url = resolveApiPath(path);
    let request = requests.get(url);
    if (!request) {
      request = apiRequestWithHeaders<unknown>(url).then(({ data, headers }) => ({ body: data, headers }));
      requests.set(url, request);
    }
    return request;
  };
}
