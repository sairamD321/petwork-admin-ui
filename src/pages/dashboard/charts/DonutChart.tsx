import { Group, Stack, Text } from '@mantine/core';
import { useState } from 'react';
import classes from '../Dashboard.module.css';
import { SLICE_COLORS, type ChartPoint, type ValueFormatter } from './chartScale';

interface DonutChartProps {
  points: ChartPoint[];
  format: ValueFormatter;
}

const SIZE = 150;
const STROKE = 22;
const R = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;
/** Surface gap between slices, in px along the ring. */
const GAP = 2;

/** Share of a whole (cash vs UPI, transfers by status): ring + legend with values and percentages. */
export default function DonutChart({ points, format }: DonutChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const total = points.reduce((sum, p) => sum + p.value, 0);
  const shown = hover === null ? undefined : points[hover];
  const multi = points.filter((p) => p.value > 0).length > 1;

  // Each slice starts where the ones before it end.
  const lengths = points.map((p) => (total ? (p.value / total) * CIRCUMFERENCE : 0));
  const slices = lengths.map((length, i) => ({
    i,
    start: lengths.slice(0, i).reduce((a, b) => a + b, 0),
    length: Math.max(length - (multi ? GAP : 0), 0),
  }));

  return (
    <Stack gap="md" align="center" style={{ flex: 1 }} onMouseLeave={() => setHover(null)}>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label="Share by category">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="var(--mantine-color-gray-1)" strokeWidth={STROKE} />
        <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
          {slices.map((s) =>
            s.length > 0 ? (
              <circle
                key={s.i}
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={R}
                fill="none"
                stroke={SLICE_COLORS[s.i % SLICE_COLORS.length]}
                strokeWidth={hover === s.i ? STROKE + 4 : STROKE}
                strokeDasharray={`${s.length} ${CIRCUMFERENCE}`}
                strokeDashoffset={-s.start}
                opacity={hover !== null && hover !== s.i ? 0.45 : 1}
                style={{ transition: 'opacity 150ms ease, stroke-width 150ms ease', cursor: 'default' }}
                onMouseEnter={() => setHover(s.i)}
                onTouchStart={() => setHover(s.i)}
              />
            ) : null,
          )}
        </g>
        <text x="50%" y="46%" textAnchor="middle" fontSize={18} fontWeight={700} fill="var(--mantine-color-gray-9)">
          {format(shown ? shown.value : total, true)}
        </text>
        <text x="50%" y="60%" textAnchor="middle" fontSize={11} fill="var(--mantine-color-gray-6)">
          {shown ? shown.label : 'Total'}
        </text>
      </svg>

      <Stack gap={6} w="100%">
        {points.map((p, i) => (
          <Group
            key={p.label}
            justify="space-between"
            wrap="nowrap"
            gap="xs"
            onMouseEnter={() => setHover(i)}
            style={{ opacity: hover !== null && hover !== i ? 0.6 : 1, transition: 'opacity 150ms ease' }}
          >
            <Group gap={8} wrap="nowrap" style={{ minWidth: 0 }}>
              <span className={classes.legendSwatch} style={{ background: SLICE_COLORS[i % SLICE_COLORS.length] }} />
              <Text size="sm" truncate>
                {p.label}
              </Text>
            </Group>
            <Text size="sm" fw={600} style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
              {format(p.value)}
              <Text span size="xs" c="dimmed" fw={500} ml={6}>
                {total ? Math.round((p.value / total) * 100) : 0}%
              </Text>
            </Text>
          </Group>
        ))}
      </Stack>
    </Stack>
  );
}
