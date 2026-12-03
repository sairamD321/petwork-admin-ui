import { Skeleton } from '@mantine/core';
import { IconChartBar } from '@tabler/icons-react';
import type { ChartWidget } from '../../api/dashboard';
import { formatValue } from '../datatable/cellValue';
import ColumnChart from './charts/ColumnChart';
import type { ChartPoint, ValueFormatter } from './charts/chartScale';
import DonutChart from './charts/DonutChart';
import RankedBars from './charts/RankedBars';
import { countOf, fillText, toNumber, valueAt } from './dashboardData';
import { formatLabel, formatNumber } from './formatValue';
import { useWidgetData } from './useWidgetData';
import { EmptyState, WidgetCard, WidgetError } from './WidgetCard';
import { fetchSource, sourcePath, type WidgetContext } from './widgetSource';

interface ChartWidgetCardProps {
  widget: ChartWidget;
  ctx: WidgetContext;
  onViewAll?: () => void;
}

/** The chart's points: one per `series` API, or one per item at `itemsPath` of its data source. */
async function loadPoints(widget: ChartWidget, ctx: WidgetContext): Promise<ChartPoint[]> {
  if (widget.series?.length) {
    return Promise.all(
      widget.series.map(async (s) => {
        const res = await fetchSource(ctx, sourcePath(ctx, s, widget.applyFilters));
        const value = s.valueSource === 'header' ? countOf(res, s.countHeader) : toNumber(valueAt(res.body, widget.valueField));
        return { label: s.label, value: value ?? 0 };
      }),
    );
  }
  const res = await fetchSource(ctx, sourcePath(ctx, widget));
  const items = valueAt(res.body, widget.itemsPath);
  if (!Array.isArray(items)) return [];
  return items
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((item) => {
      const raw = valueAt(item, widget.labelField);
      const code = raw === null || raw === undefined || raw === '' ? valueAt(item, widget.fallbackLabelField) : raw;
      const mapped = typeof code === 'string' ? widget.labels?.[code] : undefined;
      return {
        label: mapped ?? (widget.labelFormat ? formatLabel(code, widget.labelFormat) : formatValue(code)),
        value: toNumber(valueAt(item, widget.valueField)) ?? 0,
      };
    });
}

export default function ChartWidgetCard({ widget, ctx, onViewAll }: ChartWidgetCardProps) {
  const paths = widget.series?.length
    ? widget.series.map((s) => sourcePath(ctx, s, widget.applyFilters)).join('|')
    : sourcePath(ctx, widget);
  const { data, error, loading } = useWidgetData(() => loadPoints(widget, ctx), `${ctx.version}|${paths}`);
  const format: ValueFormatter = (v, compact) => formatNumber(v, widget.format, widget.currency, compact);
  const empty = !data || data.length === 0 || data.every((p) => p.value === 0);

  let body;
  if (!data && loading) body = <Skeleton height={220} radius="md" />;
  else if (!data && error) body = <WidgetError message={error} />;
  else if (empty) body = <EmptyState message={widget.emptyMessage ?? 'Nothing to show yet'} icon={<IconChartBar size={26} stroke={1.4} />} />;
  else if (widget.chartType === 'donut') body = <DonutChart points={data} format={format} />;
  else if (widget.chartType === 'horizontalBar') body = <RankedBars points={data} format={format} />;
  else
    body = (
      <ColumnChart
        points={data}
        format={format}
        variant={widget.chartType === 'line' ? 'line' : 'bar'}
        xAxisLabel={widget.xAxisLabel}
        yAxisLabel={widget.yAxisLabel}
      />
    );

  return (
    <WidgetCard
      title={widget.displayName}
      toolTip={widget.toolTip ? fillText(widget.toolTip, ctx.variables) : undefined}
      onViewAll={onViewAll}
    >
      {body}
    </WidgetCard>
  );
}
