import { ActionIcon, Badge, Group, Skeleton, Stack, Table, Text, Tooltip } from '@mantine/core';
import { IconListCheck } from '@tabler/icons-react';
import { createElement } from 'react';
import type { TableColumn, TableRowAction, TableWidget } from '../../api/dashboard';
import type { DataRecord } from '../../api/records';
import { formatValue } from '../datatable/cellValue';
import { isVisible, type FormValues } from '../form/formRules';
import { rowsOf } from './dashboardData';
import { dashboardIcon } from './dashboardIcons';
import { formatCell, formatDateTime } from './formatValue';
import { useWidgetData } from './useWidgetData';
import { EmptyState, WidgetCard, WidgetError } from './WidgetCard';
import { fetchSource, sourcePath, type WidgetContext } from './widgetSource';
import classes from './Dashboard.module.css';

interface TableWidgetCardProps {
  widget: TableWidget;
  ctx: WidgetContext;
  onViewAll?: () => void;
  onRowAction: (action: TableRowAction, record: DataRecord) => void;
}

const STATUS_COLUMN = /status|payment/i;
const CODE_COLUMN = /no$|code|upc|sku/i;

/** Status words in the colour of what they mean: done, waiting, failed, moving. */
function statusColor(text: string): string {
  if (/paid|success|complete|received|delivered|confirmed/i.test(text) && !/partial/i.test(text)) return 'teal';
  if (/pending|await|draft|partial|unpaid/i.test(text)) return 'orange';
  if (/cancel|fail|reject|refund|expired/i.test(text)) return 'red';
  if (/dispatch|transit|packed|shipped|open/i.test(text)) return 'indigo';
  return 'gray';
}

function Cell({ column, value }: { column: TableColumn; value: unknown }) {
  const text = formatCell(value, column.format);
  if (text === '—') return <Text size="sm" c="dimmed">—</Text>;
  if (STATUS_COLUMN.test(`${column.field} ${column.displayName}`) && !column.format) {
    return (
      <Badge variant="light" color={statusColor(text)} radius="xl" tt="none" size="md">
        {text.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}
      </Badge>
    );
  }
  if (CODE_COLUMN.test(column.field) && !column.format) return <span className={classes.code}>{text}</span>;
  if (column.format === 'relativeTime') return <span title={formatDateTime(value)}>{text}</span>;
  return <>{text}</>;
}

const NUMERIC = (c: TableColumn) => c.format === 'currency' || c.format === 'number' || /qty|onhand|reserved|available|rejected/i.test(c.field);

const actionShown = (a: TableRowAction, record: DataRecord) =>
  !a.visibilityCriteria?.trim() ||
  isVisible({ field: '', displayName: '', fieldType: '', visibilityCriteria: a.visibilityCriteria }, record as FormValues);

/** A short list (latest bills, stock to receive, running low) with row actions and "View all". */
export default function TableWidgetCard({ widget, ctx, onViewAll, onRowAction }: TableWidgetCardProps) {
  const path = sourcePath(ctx, widget);
  const { data, error, loading } = useWidgetData(async () => rowsOf((await fetchSource(ctx, path)).body), `${ctx.version}|${path}`);
  const actions = widget.rowLevelactions ?? [];
  // Columns marked mobileDisplay: false only appear from the sm breakpoint up.
  const hideOnPhone = (c: TableColumn) => (c.mobileDisplay === false ? 'sm' : undefined);

  let body;
  if (!data && loading) {
    body = (
      <Stack gap={10}>
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} height={22} radius="sm" />
        ))}
      </Stack>
    );
  } else if (!data && error) {
    body = <WidgetError message={error} />;
  } else if (!data?.length) {
    body = <EmptyState message={widget.emptyMessage ?? 'Nothing here'} icon={<IconListCheck size={26} stroke={1.4} />} />;
  } else {
    body = (
      <Table.ScrollContainer minWidth={0}>
        <Table className={classes.table} verticalSpacing={8} highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              {widget.dataGrid.map((c) => (
                <Table.Th key={c.field} visibleFrom={hideOnPhone(c)} ta={NUMERIC(c) ? 'right' : undefined}>
                  {c.displayName}
                </Table.Th>
              ))}
              {actions.length > 0 && <Table.Th w={1} aria-label="Actions" />}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {data.map((record, i) => (
              <Table.Tr key={String(record[widget.mappings?.recordId ?? 'id'] ?? i)}>
                {widget.dataGrid.map((c) => (
                  <Table.Td key={c.field} visibleFrom={hideOnPhone(c)} ta={NUMERIC(c) ? 'right' : undefined}>
                    <Cell column={c} value={record[c.field]} />
                  </Table.Td>
                ))}
                {actions.length > 0 && (
                  <Table.Td>
                    <Group gap={4} wrap="nowrap" justify="flex-end">
                      {actions
                        .filter((a) => actionShown(a, record))
                        .map((a) => (
                          <Tooltip key={a.action} label={a.displayName} withArrow>
                            <ActionIcon
                              variant="subtle"
                              color="indigo"
                              aria-label={`${a.displayName} ${formatValue(record[widget.mappings?.recordId ?? ''])}`}
                              onClick={() => onRowAction(a, record)}
                            >
                              {createElement(dashboardIcon(a.iconName ?? a.iconToolTip), { size: 18 })}
                            </ActionIcon>
                          </Tooltip>
                        ))}
                    </Group>
                  </Table.Td>
                )}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    );
  }

  return (
    <WidgetCard title={widget.displayName} onViewAll={onViewAll}>
      {body}
    </WidgetCard>
  );
}
