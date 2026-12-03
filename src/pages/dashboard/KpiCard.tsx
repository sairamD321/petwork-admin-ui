import { Badge, Group, Skeleton, Text, Tooltip } from '@mantine/core';
import { IconAlertCircle, IconAlertTriangle, IconChevronRight, IconInfoCircle } from '@tabler/icons-react';
import { createElement, type CSSProperties } from 'react';
import type { AlertTone, KpiWidget } from '../../api/dashboard';
import { countOf, fillText, matchesAlert, toNumber, valueAt } from './dashboardData';
import { dashboardIcon } from './dashboardIcons';
import { formatNumber } from './formatValue';
import { useWidgetData } from './useWidgetData';
import { InfoTip } from './WidgetCard';
import { fetchSource, sourcePath, type WidgetContext } from './widgetSource';
import classes from './Dashboard.module.css';

interface KpiCardProps {
  widget: KpiWidget;
  ctx: WidgetContext;
  onViewAll?: () => void;
}

/** Status tones: always colour + icon + words, never colour alone. */
const TONES: Record<AlertTone, { color: string; label: string; Icon: typeof IconAlertCircle }> = {
  info: { color: 'indigo', label: 'To do', Icon: IconInfoCircle },
  warning: { color: 'orange', label: 'Needs attention', Icon: IconAlertTriangle },
  critical: { color: 'red', label: 'Act now', Icon: IconAlertCircle },
};

/** One headline number: today's sales, bills waiting for UPI, items out of stock... */
export default function KpiCard({ widget, ctx, onViewAll }: KpiCardProps) {
  const path = sourcePath(ctx, widget);
  const result = useWidgetData(async () => {
    const res = await fetchSource(ctx, path);
    return widget.valueSource === 'header' ? countOf(res, widget.countHeader) : toNumber(valueAt(res.body, widget.valuePath));
  }, `${ctx.version}|${path}`);
  return <KpiCardView widget={widget} ctx={ctx} onViewAll={onViewAll} {...result} />;
}

interface KpiCardViewProps extends KpiCardProps {
  data?: number;
  error?: string;
  loading: boolean;
}

function KpiCardView({ widget, ctx, onViewAll, data, error, loading }: KpiCardViewProps) {
  const alert = matchesAlert(widget.alertWhen, data) ? widget.alertWhen : undefined;
  const tone = alert ? TONES[alert.tone] : undefined;
  const toolTip = widget.toolTip ? fillText(widget.toolTip, ctx.variables) : undefined;
  const style = tone ? ({ '--kpi-tone': `var(--mantine-color-${tone.color}-6)` } as CSSProperties) : undefined;

  return (
    <div
      className={`${classes.card} ${classes.kpi}`}
      style={style}
      data-clickable={onViewAll ? true : undefined}
      role={onViewAll ? 'button' : undefined}
      tabIndex={onViewAll ? 0 : undefined}
      onClick={onViewAll}
      onKeyDown={(e) => {
        if (onViewAll && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onViewAll();
        }
      }}
    >
      <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
        <Group gap={6} wrap="nowrap" style={{ minWidth: 0 }}>
          <Text className={classes.kpiLabel}>{widget.displayName}</Text>
          {toolTip && <InfoTip text={toolTip} />}
        </Group>
        <div
          className={classes.iconTile}
          style={tone ? { background: `var(--mantine-color-${tone.color}-0)`, color: `var(--mantine-color-${tone.color}-7)` } : undefined}
        >
          {createElement(dashboardIcon(widget.iconName), { size: 20, stroke: 1.8 })}
        </div>
      </Group>

      {data === undefined && loading ? (
        <Skeleton height={30} width="60%" mt={10} radius="sm" />
      ) : error && data === undefined ? (
        <Tooltip label={error} multiline maw={260}>
          <Text className={classes.kpiValue} c="gray.5">
            —
          </Text>
        </Tooltip>
      ) : (
        <Text className={classes.kpiValue}>{data === undefined ? '—' : formatNumber(data, widget.format, widget.currency)}</Text>
      )}

      <Group justify="space-between" mt="auto" pt="sm" gap="xs" mih={28}>
        {tone ? (
          <Badge
            variant="light"
            color={tone.color}
            radius="sm"
            tt="none"
            leftSection={createElement(tone.Icon, { size: 13 })}
          >
            {tone.label}
          </Badge>
        ) : (
          <span />
        )}
        {/* The whole card is the link; this is only its label. */}
        {onViewAll && (
          <span className={classes.viewAll}>
            View all
            <IconChevronRight size={14} />
          </span>
        )}
      </Group>
    </div>
  );
}
