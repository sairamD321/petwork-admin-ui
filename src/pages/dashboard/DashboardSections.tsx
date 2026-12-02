import { Box, Grid, Stack } from '@mantine/core';
import type { DashboardSection, DashboardWidget, QuickAction, TableRowAction } from '../../api/dashboard';
import type { DataRecord } from '../../api/records';
import ChartWidgetCard from './ChartWidgetCard';
import KpiCard from './KpiCard';
import QuickActionsCard from './QuickActionsCard';
import TableWidgetCard from './TableWidgetCard';
import type { WidgetContext } from './widgetSource';
import classes from './Dashboard.module.css';

export interface WidgetHandlers {
  onViewAll: (title: string, blueprintApi: string) => void;
  onRowAction: (action: TableRowAction, record: DataRecord, widget: DashboardWidget) => void;
  onQuickAction: (action: QuickAction) => void;
}

interface DashboardSectionsProps extends WidgetHandlers {
  sections: DashboardSection[];
  ctx: WidgetContext;
}

/**
 * Widths follow the blueprint's 12-column `colSpan` on large screens; KPIs pair up on tablets and
 * everything is one column on phones (`mobileDisplay: false` widgets are hidden there).
 */
function span(colSpan = 12) {
  const lg = Math.min(Math.max(colSpan, 1), 12);
  return { base: 12, sm: lg <= 4 ? 6 : 12, lg };
}

function Widget({ widget, ctx, onViewAll, onRowAction, onQuickAction }: { widget: DashboardWidget; ctx: WidgetContext } & WidgetHandlers) {
  const viewAll = widget.viewAll?.blueprintApi
    ? () => onViewAll(widget.displayName ?? 'Details', widget.viewAll!.blueprintApi)
    : undefined;
  switch (widget.widgetType) {
    case 'kpi':
      return <KpiCard widget={widget} ctx={ctx} onViewAll={viewAll} />;
    case 'chart':
      return <ChartWidgetCard widget={widget} ctx={ctx} onViewAll={viewAll} />;
    case 'dataTable':
      return (
        <TableWidgetCard widget={widget} ctx={ctx} onViewAll={viewAll} onRowAction={(a, record) => onRowAction(a, record, widget)} />
      );
    case 'quickActions':
      return <QuickActionsCard actions={widget.actions} onAction={onQuickAction} />;
    default:
      return null;
  }
}

export default function DashboardSections({ sections, ctx, ...handlers }: DashboardSectionsProps) {
  return (
    <Stack gap="xl">
      {sections.map((section) => {
        // A section whose widgets are all phone-hidden is hidden on phones too (no orphan heading).
        const phoneHidden = section.widgets.every((w) => w.mobileDisplay === false);
        return (
          <Box component="section" key={section.sectionId} aria-label={section.title} visibleFrom={phoneHidden ? 'sm' : undefined}>
            {section.title && <div className={classes.sectionTitle}>{section.title}</div>}
            <Grid gap="md" align="stretch">
              {section.widgets.map((w) => (
                <Grid.Col key={w.widgetId} span={span(w.colSpan)} visibleFrom={w.mobileDisplay === false ? 'sm' : undefined}>
                  <Widget widget={w} ctx={ctx} {...handlers} />
                </Grid.Col>
              ))}
            </Grid>
          </Box>
        );
      })}
    </Stack>
  );
}
