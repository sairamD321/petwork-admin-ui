import { shareInFlight } from './cache';
import { ApiError, apiRequest } from './client';

const API_VERSION = import.meta.env.VITE_API_VERSION || 'v1';

/** One column of a data table blueprint. */
export interface GridColumn {
  field: string;
  displayName: string;
  /** Shown on small screens. */
  mobileDisplay?: boolean;
  /** `false` hides the column entirely. */
  display?: boolean;
}

export interface BlueprintAction {
  action: string;
  displayName: string;
  iconName?: string;
  iconToolTip?: string;
  /** Form blueprint this action opens. */
  blueprintApi?: string;
  /** Endpoint this action calls directly, may contain `{recordId}`. */
  dataApi?: string;
  /** Endpoint this action POSTs to, e.g. the cart for "Add to Cart". */
  createApi?: string;
  /** `false`: no button/icon is shown, but the action still runs (e.g. "view" on clicking a record). */
  display?: boolean;
}

export type DisplayMode = 'table' | 'cards';

/** GET {dataTableBluePrintUrl} */
export interface DataTableBlueprint {
  dataGrid: GridColumn[];
  /** Records endpoint, may contain `{version}`. */
  dataApi: string;
  actions?: BlueprintAction[];
  rowLevelactions?: BlueprintAction[];
  enableMultipleDisplayModes?: boolean;
  defaultDisplayMode?: DisplayMode;
  availableDisplayModes?: { label: string; value: DisplayMode }[];
  /** e.g. { recordId: 'sku' } — which record field identifies a row. */
  mappings?: Record<string, string>;
}

/** One field of a search blueprint; `quickSearchFilter: true` puts it in the table's search bar. */
export interface SearchField {
  field: string;
  displayName: string;
  /** `dropDown` or `textBox`. */
  fieldType: string;
  toolTip?: string;
  placeholder?: string;
  editable?: boolean;
  quickSearchFilter?: boolean;
  /** Options endpoint for dropdowns; `staticDropDownValues` is used when empty. */
  api?: string;
  staticDropDownValues?: Record<string, string>[];
  dropdownCode?: string;
  dropdownValue?: string;
  rules?: FieldRule[];
}

/** GET {searchBluePrintUrl} */
export interface SearchBlueprint {
  searchForm: SearchField[];
}

/** Validation rules of a form field; sizes and numbers arrive as strings. */
export interface FieldRule {
  mandatory?: boolean;
  maxSize?: string;
  minSize?: string;
  allowValues?: string;
  default?: string;
  multiple?: boolean;
  maxValueField?: string;
  minItems?: string;
  maxItems?: string;
  uniqueBy?: string;
  uniqueTogether?: string;
  singleTrueField?: string;
}

export interface FormFieldDef {
  field: string;
  displayName: string;
  fieldType: string;
  toolTip?: string;
  placeholder?: string;
  editable?: boolean;
  /** Options endpoint for dropdowns; `staticDropDownValues` is used when empty. */
  api?: string;
  /** Fixed dropdown options, read with `dropdownCode` / `dropdownValue` like rows from `api`. */
  staticDropDownValues?: Record<string, string>[];
  /**
   * Query parameter for server-side option search: typing calls `{api}&{searchParam}={text}` and
   * shows that response instead of filtering the options already loaded.
   */
  searchParam?: string;
  values?: { radioValue: string }[];
  /** e.g. ` field.petType =='Cat' && field.productType == 'Food'` */
  visibilityCriteria?: string;
  /** Comma-separated fields whose change resets this one. */
  valuesDependOnField?: string;
  dropdownCode?: string;
  dropdownValue?: string;
  rules?: FieldRule[];
  childFields?: FormFieldDef[];
  addButtonLabel?: string;
}

/** GET {action.blueprintApi} */
export interface EditFormBlueprint {
  /** Heading shown at the top of the form. */
  displayName?: string;
  editForm: FormFieldDef[];
  /** Save target: POST for new records, PATCH for edited ones. */
  createApi?: string;
  /** GET target for prefilling an existing record, contains `{recordId}`. Never written to. */
  dataApi?: string;
  /**
   * DELETE target for one loaded group row (e.g. a transfer cart line), contains `{recordId}`;
   * the id is the row's `mappings.recordId` field. Rows added in the form are just dropped.
   */
  deleteApi?: string;
  refreshOnSave?: boolean;
  resetButton?: boolean;
  mappings?: Record<string, string>;
}

/** Turns a blueprint path (`products/platform/{version}/api/products`) into an API path. */
export function resolveApiPath(path: string): string {
  const withVersion = path.replaceAll('{version}', API_VERSION);
  return withVersion.startsWith('/') ? withVersion : `/${withVersion}`;
}

/**
 * A single record's URL: the id fills the path's placeholder (`orders/api/orders/{Id}`), or, when the path
 * has none, is added to its end (`orders/api/orders/` -> `orders/api/orders/<recordId>`).
 */
export function recordUrl(path: string, recordId: string): string {
  if (/\{(?!version\})[^{}]+\}/i.test(path)) return resolveRecordPath(path, recordId);
  return `${resolveApiPath(path).replace(/\/+$/, '')}/${encodeURIComponent(recordId)}`;
}

/**
 * Fills the record's id into a blueprint path and resolves it. Every placeholder except `{version}` is the
 * record id, whatever the blueprint calls it: `{recordId}`, `{id}`, `{Id}`, `{orderId}`...
 */
export function resolveRecordPath(path: string, recordId: string): string {
  return resolveApiPath(path.replace(/\{(?!version\})[^{}]+\}/gi, encodeURIComponent(recordId)));
}

/** The value of the record field the blueprint's `mappings.recordId` points at. */
export function recordIdOf(
  mappings: Record<string, string> | undefined,
  record: Record<string, unknown>,
): string | undefined {
  const field = mappings?.recordId;
  const value = field ? record[field] : undefined;
  return value === null || value === undefined ? undefined : String(value);
}

/**
 * Action blueprints are referenced as `{service}/blueprint/{version}/{name}` and served under `/api`:
 * `products/blueprint/{version}/categoriesEditForm` -> `/api/products/blueprint/v1/categoriesEditForm`.
 * If that 404s, the older gateway route `/{service}/api/blueprint/{name}` is tried.
 */
const ACTION_BLUEPRINT_PATH = /^\/?([\w-]+)\/blueprint\/\{version\}\/([\w-]+)$/;

async function loadBlueprint(path: string): Promise<unknown> {
  const match = ACTION_BLUEPRINT_PATH.exec(path);
  if (!match) return apiRequest<unknown>(resolveApiPath(path));
  try {
    return await apiRequest<unknown>(`/api${resolveApiPath(path)}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return apiRequest<unknown>(`/${match[1]}/api/blueprint/${match[2]}`);
    }
    throw err;
  }
}

// Not cached: every open fetches the blueprint fresh from the backend.
const blueprints = { get: shareInFlight(loadBlueprint) };

/**
 * The backend isn't consistent about casing (the menu sends `dataTableBluePrintUrl`), so an action's
 * form link may arrive as `bluePrintApi` etc. Without it, Create/Edit would silently do nothing.
 */
const BLUEPRINT_API_KEYS = ['blueprintApi', 'bluePrintApi', 'blueprintUrl', 'bluePrintUrl', 'blueprintAPI', 'bluePrintAPI'];

function normalizeAction(a: BlueprintAction): BlueprintAction {
  const raw = a as unknown as Record<string, unknown>;
  const api = BLUEPRINT_API_KEYS.map((k) => raw[k]).find((v): v is string => typeof v === 'string' && v.trim() !== '');
  return api ? { ...a, blueprintApi: api.trim() } : a;
}

export function fetchDataTableBlueprint(url: string): Promise<DataTableBlueprint> {
  return (blueprints.get(url) as Promise<DataTableBlueprint>).then((bp) => ({
    ...bp,
    actions: bp.actions?.map(normalizeAction),
    rowLevelactions: bp.rowLevelactions?.map(normalizeAction),
  }));
}

export function fetchSearchBlueprint(url: string): Promise<SearchBlueprint> {
  return blueprints.get(url) as Promise<SearchBlueprint>;
}

export function fetchEditFormBlueprint(url: string): Promise<EditFormBlueprint> {
  return blueprints.get(url) as Promise<EditFormBlueprint>;
}
