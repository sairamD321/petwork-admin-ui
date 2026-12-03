import { Alert, Button, Grid, Group, Skeleton, Stack, Text, Title } from '@mantine/core';
import { IconAlertCircle } from '@tabler/icons-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { DashboardWidget, QuickAction, TableRowAction } from '../../api/dashboard';
import { recordIdOf } from '../../api/blueprint';
import type { DataRecord } from '../../api/records';
import titleClasses from '../datatable/PageTitle.module.css';
import DashboardToolbar from './DashboardFilters';
import DashboardSections from './DashboardSections';
import { useDashboard } from './useDashboard';
import type { WidgetContext } from './widgetSource';
import classes from './Dashboard.module.css';

const DataTablePage = lazy(() => import('../datatable/DataTablePage'));
const BlueprintFormPage = lazy(() => import('../form/BlueprintFormPage'));
const BillModal = lazy(() => import('../datatable/BillModal'));

interface DashboardPageProps {
  /** The menu's name, used until the layout loads and to pick a bundled layout. */
  title: string;
  /** The Dashboard menu's blueprint URL (its sub-menu's `dataTableBluePrintUrl`). */
  blueprintUrl?: string | null;
}

/** A screen opened from the dashboard: a full list ("View all") or a form (quick action, Receive). */
type Drill =
  | { kind: 'table'; title: string; blueprintUrl: string }
  | { kind: 'form'; title: string; subtitle?: string; blueprintApi: string; record?: DataRecord; recordId?: string };

interface OpenBill {
  dataApi: string;
  recordId: string;
  title: string;
  row: DataRecord;
  mode: 'view' | 'print';
}

/** List blueprints are named `…DataTable`; everything else a quick action opens is a form. */
const isListBlueprint = (api: string) => /datatable$/i.test(api.split('?')[0]);

/** The dashboard: KPIs, charts, short work lists and quick actions, all described by the blueprint. */
export default function DashboardPage({ title, blueprintUrl }: DashboardPageProps) {
  const [drill, setDrill] = useState<Drill | null>(null);
  const [bill, setBill] = useState<OpenBill | null>(null);
  const dash = useDashboard(blueprintUrl, title, drill !== null);
  const { load, refresh } = dash;

  // A drill-down is a page of its own: Back (browser or ours) returns to the dashboard. Pages inside it
  // (a form opened from the list) push their own entries; only leaving our entry closes the drill.
  function openDrill(next: Drill) {
    window.history.pushState({ blueprintForm: true, dashboardDrill: true }, '');
    window.scrollTo(0, 0);
    setDrill(next);
  }
  useEffect(() => {
    if (!drill) return;
    const onPop = () => {
      if (!window.history.state?.dashboardDrill) {
        setDrill(null);
        refresh(); // back on the dashboard: show what changed meanwhile
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [drill, refresh]);
  const closeDrill = () => window.history.back();

  const ctx = useMemo<WidgetContext | null>(
    () =>
      load.status === 'ready'
        ? {
            loader: dash.loader,
            version: dash.version,
            variables: load.variables,
            filterValues: dash.filterValues,
            dataSources: load.blueprint.dataSources ?? {},
          }
        : null,
    [load, dash.loader, dash.version, dash.filterValues],
  );

  function openBlueprint(label: string, blueprintApi: string) {
    openDrill(
      isListBlueprint(blueprintApi)
        ? { kind: 'table', title: label, blueprintUrl: blueprintApi }
        : { kind: 'form', title: label, subtitle: heading, blueprintApi },
    );
  }

  function onRowAction(action: TableRowAction, record: DataRecord, widget: DashboardWidget) {
    const mappings = widget.widgetType === 'dataTable' ? widget.mappings : undefined;
    const recordId = recordIdOf(mappings, record) ?? recordIdOf({ recordId: 'id' }, record);
    if (!recordId) return;
    if (action.blueprintApi) {
      openDrill({ kind: 'form', title: action.displayName, subtitle: recordId, blueprintApi: action.blueprintApi, record, recordId });
      return;
    }
    if (!action.dataApi) return;
    const print = /print/i.test(`${action.action} ${action.displayName}`);
    // Printing reads the same order as viewing; the bill is laid out and printed here.
    const viewApi =
      widget.widgetType === 'dataTable' && print
        ? widget.rowLevelactions?.find((a) => a.action.toLowerCase() === 'view' && a.dataApi)?.dataApi
        : undefined;
    setBill({
      dataApi: viewApi ?? action.dataApi,
      recordId,
      title: `${action.displayName} · ${recordId}`,
      row: record,
      mode: print ? 'print' : 'view',
    });
  }

  const onQuickAction = (a: QuickAction) => openBlueprint(a.displayName, a.blueprintApi);

  const heading = load.status === 'ready' ? load.blueprint.dashboard.title : title;

  if (drill?.kind === 'table') {
    return (
      <Suspense fallback={null}>
        <DataTablePage key={drill.blueprintUrl} title={drill.title} tableBlueprintUrl={drill.blueprintUrl} onBack={closeDrill} />
      </Suspense>
    );
  }
  if (drill?.kind === 'form') {
    return (
      <Suspense fallback={null}>
        <BlueprintFormPage
          title={drill.title}
          subtitle={drill.subtitle}
          blueprintApi={drill.blueprintApi}
          record={drill.record}
          fallbackRecordId={drill.recordId}
          onBack={closeDrill}
          onSaved={closeDrill}
        />
      </Suspense>
    );
  }

  return (
    <Stack gap="xl" pb="xl">
      <Group justify="space-between" align="flex-end" gap="md">
        <div>
          <div className={titleClasses.wrap}>
            <Title order={2} className={titleClasses.title}>
              {heading}
            </Title>
            <span className={titleClasses.bar} aria-hidden />
          </div>
          {load.status === 'ready' && load.blueprint.dashboard.subTitle && (
            <Text size="sm" c="dimmed" className={classes.subtitle}>
              {load.blueprint.dashboard.subTitle}
            </Text>
          )}
        </div>
        {load.status === 'ready' && (
          <DashboardToolbar
            filters={load.blueprint.filters ?? []}
            values={dash.filterValues}
            onFilterChange={dash.setFilter}
            updatedAt={dash.updatedAt}
            onRefresh={refresh}
          />
        )}
      </Group>

      {load.status === 'loading' && (
        <Grid gap="md">
          {Array.from({ length: 8 }, (_, i) => (
            <Grid.Col key={i} span={{ base: 12, sm: 6, lg: 3 }}>
              <Skeleton height={128} radius="lg" />
            </Grid.Col>
          ))}
          <Grid.Col span={{ base: 12, lg: 6 }}>
            <Skeleton height={300} radius="lg" />
          </Grid.Col>
          <Grid.Col span={{ base: 12, lg: 6 }}>
            <Skeleton height={300} radius="lg" />
          </Grid.Col>
        </Grid>
      )}

      {load.status === 'error' && (
        <Alert color="red" icon={<IconAlertCircle size={18} />} title="Couldn't load the dashboard">
          <Text size="sm" mb="sm">
            {load.message}
          </Text>
          <Button size="xs" variant="light" color="red" onClick={dash.retry}>
            Try again
          </Button>
        </Alert>
      )}

      {load.status === 'ready' && ctx && (
        <DashboardSections
          sections={load.blueprint.sections}
          ctx={ctx}
          onViewAll={openBlueprint}
          onRowAction={onRowAction}
          onQuickAction={onQuickAction}
        />
      )}

      {bill && (
        <Suspense fallback={null}>
          <BillModal
            key={`${bill.mode}:${bill.recordId}`}
            dataApi={bill.dataApi}
            recordId={bill.recordId}
            title={bill.title}
            row={bill.row}
            mode={bill.mode}
            onClose={() => setBill(null)}
          />
        </Suspense>
      )}
    </Stack>
  );
}
