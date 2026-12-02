import { ActionIcon, Group, Select, Text, Tooltip } from '@mantine/core';
import { IconMapPin, IconRefresh } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import type { SearchField } from '../../api/blueprint';
import { useSearchOptions } from '../datatable/useSearchOptions';
import { formatRelativeTime } from './formatValue';

interface FilterSelectProps {
  field: SearchField;
  value: string;
  onChange: (value: string) => void;
}

/** One dashboard filter (e.g. Location); empty means "all". */
function FilterSelect({ field, value, onChange }: FilterSelectProps) {
  const { options, failed } = useSearchOptions(field);
  return (
    <Select
      aria-label={field.displayName}
      title={field.toolTip}
      placeholder={failed ? `${field.displayName} unavailable` : field.placeholder ?? `All ${field.displayName.toLowerCase()}`}
      data={options}
      value={value || null}
      onChange={(v) => onChange(v ?? '')}
      clearable
      searchable
      leftSection={/location/i.test(field.field) ? <IconMapPin size={16} /> : undefined}
      w={{ base: '100%', xs: 240 }}
      comboboxProps={{ shadow: 'md' }}
    />
  );
}

interface DashboardToolbarProps {
  filters: SearchField[];
  values: Record<string, string>;
  onFilterChange: (field: string, value: string) => void;
  updatedAt: Date;
  onRefresh: () => void;
}

/** Filters, "Updated … ago" and a refresh button, top right of the dashboard. */
export default function DashboardToolbar({ filters, values, onFilterChange, updatedAt, onRefresh }: DashboardToolbarProps) {
  // Re-render every 30s so "Updated 2 minutes ago" stays true.
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <Group gap="sm" wrap="wrap" justify="flex-end">
      {filters.map((f) => (
        <FilterSelect key={f.field} field={f} value={values[f.field] ?? ''} onChange={(v) => onFilterChange(f.field, v)} />
      ))}
      <Group gap={6} wrap="nowrap">
        <Text size="xs" c="dimmed">
          Updated {formatRelativeTime(updatedAt.toISOString())}
        </Text>
        <Tooltip label="Refresh now" withArrow>
          <ActionIcon variant="default" size="lg" onClick={onRefresh} aria-label="Refresh dashboard">
            <IconRefresh size={18} />
          </ActionIcon>
        </Tooltip>
      </Group>
    </Group>
  );
}
