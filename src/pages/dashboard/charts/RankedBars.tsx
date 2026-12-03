import { Stack, Text } from '@mantine/core';
import classes from '../Dashboard.module.css';
import type { ChartPoint, ValueFormatter } from './chartScale';

interface RankedBarsProps {
  points: ChartPoint[];
  format: ValueFormatter;
}

/** Horizontal bars for a ranked list (top sellers): long product names get a full row each. */
export default function RankedBars({ points, format }: RankedBarsProps) {
  const sorted = [...points].sort((a, b) => b.value - a.value);
  const max = Math.max(...sorted.map((p) => p.value), 0);
  return (
    <Stack gap={12} style={{ flex: 1 }} justify="center">
      {sorted.map((p, i) => (
        <div key={`${p.label}-${i}`} className={classes.hRow} title={`${p.label}: ${format(p.value)}`}>
          <Text size="sm" truncate>
            {p.label}
          </Text>
          <Text size="sm" fw={700} style={{ fontVariantNumeric: 'tabular-nums' }}>
            {format(p.value)}
          </Text>
          <div className={classes.hTrack}>
            <div
              className={classes.hFill}
              style={{ width: `${max ? Math.max((p.value / max) * 100, 2) : 0}%`, animationDelay: `${i * 60}ms` }}
            />
          </div>
        </div>
      ))}
    </Stack>
  );
}
