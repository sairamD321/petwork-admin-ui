/** One point / bar / slice: its category label and number. */
export interface ChartPoint {
  label: string;
  value: number;
}

/** Turns a number into display text (currency, plain number, compact for axis ticks). */
export type ValueFormatter = (value: number, compact?: boolean) => string;

/** A "nice" axis top and 4 evenly spaced ticks from 0 (e.g. max 8,730 -> 0, 2.5K, 5K, 7.5K, 10K). */
export function niceTicks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0, 1];
  const rough = max / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? rough;
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

/** Categorical slots for slices, brand blue first. Order is fixed: an entry keeps its colour. */
export const SLICE_COLORS = [
  'var(--mantine-color-indigo-6)',
  '#f47230',
  '#00b894',
  '#f2a600',
  '#ee7fac',
  '#008a17',
];
