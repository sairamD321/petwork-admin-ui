import type { AlertRule, DashboardResponse } from '../../api/dashboard';

/** Values for `{name}` placeholders in widget APIs and tooltips. */
export type DashboardVariables = Record<string, string | undefined>;

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/** 00:00 IST `daysBack` days before today, as ISO 8601 with the +05:30 offset. */
export function istMidnight(daysBack: number, now = new Date()): string {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  ist.setUTCHours(0, 0, 0, 0);
  ist.setUTCDate(ist.getUTCDate() - daysBack);
  return `${ist.toISOString().slice(0, 10)}T00:00:00+05:30`;
}

/** Variables the screen works out itself; the blueprint only describes them in words. */
const COMPUTED: Record<string, () => string> = {
  last7DaysStart: () => istMidnight(6),
  todayStart: () => istMidnight(0),
  last30DaysStart: () => istMidnight(29),
};

/**
 * The blueprint's variables made usable: numbers as they are, known dates computed now, and the
 * signed-in user's location (`session.locationCode`) as found at sign-in.
 */
export function resolveVariables(
  declared: Record<string, string | number> | undefined,
  session: { locationCode?: string },
): DashboardVariables {
  const out: DashboardVariables = {};
  for (const [name, value] of Object.entries(declared ?? {})) {
    if (typeof value === 'number') out[name] = String(value);
    else if (COMPUTED[name]) out[name] = COMPUTED[name]();
    else if (name === 'session.locationCode') out[name] = session.locationCode;
    // Any other text is a description of the value, not the value: left unset.
  }
  return out;
}

const PLACEHOLDER = /\{([\w.]+)\}/g;

/** Text with its `{name}` placeholders filled (tooltips). Unknown names are left as they are. */
export function fillText(text: string, vars: DashboardVariables): string {
  return text.replace(PLACEHOLDER, (all, name: string) => vars[name] ?? all);
}

/**
 * A widget's API path with placeholders filled and the chosen filters added. A query parameter whose
 * placeholder has no value is dropped (e.g. `toLocation` when the user's location isn't known: the
 * server already limits store users to their own location).
 */
export function buildApiPath(
  path: string,
  vars: DashboardVariables,
  applyFilters: string[] | undefined,
  filterValues: Record<string, string>,
): string {
  const [base, query = ''] = path.split('?');
  const params: string[] = [];
  for (const part of query.split('&').filter(Boolean)) {
    let missing = false;
    const filled = part.replace(PLACEHOLDER, (_, name: string) => {
      const value = vars[name];
      if (value === undefined || value === '') {
        missing = true;
        return '';
      }
      return encodeURIComponent(value);
    });
    if (!missing) params.push(filled);
  }
  for (const field of applyFilters ?? []) {
    const value = filterValues[field];
    if (value) params.push(`${encodeURIComponent(field)}=${encodeURIComponent(value)}`);
  }
  const filledBase = base.replace(PLACEHOLDER, (all, name: string) => vars[name] ?? all);
  return params.length ? `${filledBase}?${params.join('&')}` : filledBase;
}

// --- Reading values out of responses ---

const ENVELOPES = ['data', 'summary', 'record', 'result'];

/** `a.b.c` from an object; also looks inside the usual `{ data: … }` envelopes. */
export function valueAt(body: unknown, path: string | undefined): unknown {
  if (!path) return body;
  const walk = (from: unknown) =>
    path.split('.').reduce<unknown>(
      (o, key) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[key] : undefined),
      from,
    );
  const direct = walk(body);
  if (direct !== undefined || !body || typeof body !== 'object') return direct;
  const o = body as Record<string, unknown>;
  for (const key of ENVELOPES) {
    const found = o[key] && typeof o[key] === 'object' ? walk(o[key]) : undefined;
    if (found !== undefined) return found;
  }
  const records = o.records;
  return Array.isArray(records) && records.length === 1 ? walk(records[0]) : undefined;
}

export function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value.replace(/[^0-9.-]/g, ''));
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

/** The rows of a list response: a bare array or `{ records | items | data: [...] }`. */
export function rowsOf(body: unknown): Record<string, unknown>[] {
  if (Array.isArray(body)) return body as Record<string, unknown>[];
  if (body && typeof body === 'object') {
    const o = body as Record<string, unknown>;
    for (const key of ['records', 'items', 'data', 'content', 'results']) {
      if (Array.isArray(o[key])) return o[key] as Record<string, unknown>[];
    }
  }
  return [];
}

/**
 * A count read from a response header (`X-Total-Count`); when the header isn't readable (e.g. not
 * exposed to the browser), the body's total, else the number of rows.
 */
export function countOf(res: DashboardResponse, header = 'X-Total-Count'): number | undefined {
  const fromHeader = toNumber(res.headers.get(header));
  if (fromHeader !== undefined) return fromHeader;
  if (res.body && typeof res.body === 'object' && !Array.isArray(res.body)) {
    const o = res.body as Record<string, unknown>;
    for (const key of ['total', 'totalCount', 'totalRecords', 'totalElements', 'count']) {
      const n = toNumber(o[key]);
      if (n !== undefined) return n;
    }
  }
  return rowsOf(res.body).length;
}

export function matchesAlert(rule: AlertRule | undefined, value: number | undefined): boolean {
  if (!rule || value === undefined) return false;
  switch (rule.operator) {
    case '>':
      return value > rule.value;
    case '>=':
      return value >= rule.value;
    case '<':
      return value < rule.value;
    case '<=':
      return value <= rule.value;
    case '==':
      return value === rule.value;
    case '!=':
      return value !== rule.value;
    default:
      return false;
  }
}
