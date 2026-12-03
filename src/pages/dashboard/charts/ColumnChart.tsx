import { useElementSize } from '@mantine/hooks';
import { useState } from 'react';
import classes from '../Dashboard.module.css';
import { niceTicks, type ChartPoint, type ValueFormatter } from './chartScale';

interface ColumnChartProps {
  points: ChartPoint[];
  format: ValueFormatter;
  xAxisLabel?: string;
  yAxisLabel?: string;
  /** `line`: a 2px line with markers instead of bars (change over time). */
  variant?: 'bar' | 'line';
}

const HEIGHT = 240;
const PAD = { top: 12, right: 8, bottom: 40, left: 52 };

/** Vertical bars or a line over categories (hours, days, locations), with a hover tooltip. */
export default function ColumnChart({ points, format, xAxisLabel, yAxisLabel, variant = 'bar' }: ColumnChartProps) {
  const { ref, width } = useElementSize();
  const [hover, setHover] = useState<number | null>(null);

  const ticks = niceTicks(Math.max(...points.map((p) => p.value), 0));
  const top = ticks[ticks.length - 1];
  const plotW = Math.max(width - PAD.left - PAD.right, 0);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const band = points.length ? plotW / points.length : 0;
  const x = (i: number) => PAD.left + band * i + band / 2;
  const y = (v: number) => PAD.top + plotH - (top ? (v / top) * plotH : 0);
  const barW = Math.min(Math.max(band * 0.6, 4), 48);
  // Thin out x labels so they never collide: roughly one per 56px.
  const labelEvery = Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(plotW / 56))));

  const linePath = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ');
  const areaPath = points.length
    ? `${linePath} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`
    : '';
  const hovered = hover === null ? undefined : points[hover];

  return (
    <div ref={ref} className={classes.chartBox} onMouseLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="img" aria-label={yAxisLabel ?? 'Chart'}>
          {ticks.map((t) => (
            <g key={t}>
              <line className={t === 0 ? classes.baseline : classes.gridLine} x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
              <text className={classes.axisText} x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end">
                {format(t, true)}
              </text>
            </g>
          ))}

          {variant === 'bar' &&
            points.map((p, i) => {
              const h = Math.max(y(0) - y(p.value), p.value > 0 ? 2 : 0);
              const r = Math.min(4, barW / 2, h);
              const bx = x(i) - barW / 2;
              const by = y(0) - h;
              // Rounded top corners only; the bar sits flat on the baseline.
              const d = `M${bx},${y(0)} V${by + r} Q${bx},${by} ${bx + r},${by} H${bx + barW - r} Q${bx + barW},${by} ${bx + barW},${by + r} V${y(0)} Z`;
              return <path key={i} className={classes.bar} d={d} data-dim={hover !== null && hover !== i ? true : undefined} />;
            })}

          {variant === 'line' && (
            <>
              <path d={areaPath} fill="var(--mantine-color-indigo-6)" opacity={0.08} />
              <path d={linePath} fill="none" stroke="var(--mantine-color-indigo-6)" strokeWidth={2} strokeLinejoin="round" />
              {hover !== null && (
                <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={y(0)} stroke="var(--mantine-color-gray-4)" strokeDasharray="3 3" />
              )}
              {points.map((p, i) => (
                <circle
                  key={i}
                  cx={x(i)}
                  cy={y(p.value)}
                  r={hover === i ? 5 : 3.5}
                  fill="var(--mantine-color-white)"
                  stroke="var(--mantine-color-indigo-6)"
                  strokeWidth={2}
                />
              ))}
            </>
          )}

          {points.map((p, i) =>
            i % labelEvery === 0 ? (
              <text key={i} className={classes.axisText} x={x(i)} y={y(0) + 16} textAnchor="middle">
                {p.label.length > 10 ? `${p.label.slice(0, 9)}…` : p.label}
              </text>
            ) : null,
          )}
          {xAxisLabel && (
            <text className={classes.axisText} x={PAD.left + plotW / 2} y={HEIGHT - 4} textAnchor="middle">
              {xAxisLabel}
            </text>
          )}

          {/* Hit areas: the whole column, wider than the mark. */}
          {points.map((_, i) => (
            <rect
              key={i}
              x={PAD.left + band * i}
              y={PAD.top}
              width={band}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onTouchStart={() => setHover(i)}
            />
          ))}
        </svg>
      )}

      {hovered && hover !== null && (
        <div className={classes.tooltip} style={{ left: x(hover), top: Math.min(y(hovered.value), y(0) - 8) }}>
          <div>{hovered.label}</div>
          <div className={classes.tooltipValue}>{format(hovered.value)}</div>
        </div>
      )}
    </div>
  );
}
