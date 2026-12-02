import type { ValueFormat } from '../../api/dashboard';
import { formatValue } from '../datatable/cellValue';
import { toNumber } from './dashboardData';

const IST = 'Asia/Kolkata';

const moneyFormats = new Map<string, Intl.NumberFormat>();
function money(currency: string, compact: boolean) {
  const key = `${currency}:${compact}`;
  let f = moneyFormats.get(key);
  if (!f) {
    f = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: compact ? 1 : 0,
      notation: compact ? 'compact' : 'standard',
    });
    moneyFormats.set(key, f);
  }
  return f;
}

const wholeNumber = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const compactNumber = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });

/** KPI / tooltip value: `₹12,340`, `1,284`. `compact` for axis ticks: `₹1.2L`, `12K`. */
export function formatNumber(value: number, format: ValueFormat | undefined, currency = 'INR', compact = false): string {
  if (format === 'currency') return money(currency, compact).format(value);
  return compact ? compactNumber.format(value) : wholeNumber.format(value);
}

const relative = new Intl.RelativeTimeFormat('en-IN', { numeric: 'auto' });

/** "5 minutes ago", "yesterday"; older than a week: "26 Nov". */
export function formatRelativeTime(value: unknown, now = Date.now()): string {
  const date = typeof value === 'string' || typeof value === 'number' ? new Date(value) : undefined;
  if (!date || Number.isNaN(date.getTime())) return formatValue(value);
  const seconds = Math.round((date.getTime() - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return 'just now';
  if (abs < 3600) return relative.format(Math.round(seconds / 60), 'minute');
  if (abs < 86400) return relative.format(Math.round(seconds / 3600), 'hour');
  if (abs < 7 * 86400) return relative.format(Math.round(seconds / 86400), 'day');
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: IST }).format(date);
}

/** Full date and time, for hover titles on relative times. */
export function formatDateTime(value: unknown): string | undefined {
  const date = typeof value === 'string' || typeof value === 'number' ? new Date(value) : undefined;
  if (!date || Number.isNaN(date.getTime())) return undefined;
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: IST }).format(date);
}

/** A table cell's text under its column's `format`. */
export function formatCell(value: unknown, format: ValueFormat | undefined): string {
  if (format === 'relativeTime') return formatRelativeTime(value);
  if (format === 'currency' || format === 'number') {
    const n = toNumber(value);
    return n === undefined ? formatValue(value) : formatNumber(n, format);
  }
  return formatValue(value);
}

/** Chart category labels: `hour` -> "9 AM", `dayMonth` -> "26 Nov"; anything else as text. */
export function formatLabel(value: unknown, labelFormat: 'hour' | 'dayMonth' | undefined): string {
  if (labelFormat && (typeof value === 'string' || typeof value === 'number')) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return labelFormat === 'hour'
        ? new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: true, timeZone: IST }).format(date).toUpperCase()
        : new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: IST }).format(date);
    }
  }
  return formatValue(value);
}
