import { Button, Group, Text } from '@mantine/core';
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';

interface TablePagerProps {
  /** Zero-based. */
  page: number;
  hasNext: boolean;
  /** Shown as "Page 2 of 5" when known. */
  totalPages?: number;
  /** Rows on this page, for "Showing 25–48". */
  rowCount: number;
  pageSize: number;
  /** A page is loading: both buttons wait. */
  loading?: boolean;
  onPageChange: (page: number) => void;
}

/** Previous / Next under a data table, the same for the full list and for search results. */
export default function TablePager({ page, hasNext, totalPages, rowCount, pageSize, loading, onPageChange }: TablePagerProps) {
  const first = page * pageSize + 1;
  const last = page * pageSize + rowCount;
  return (
    <Group justify="space-between" gap="sm" pt="md" mt="md" style={{ flexShrink: 0, borderTop: '1px solid var(--mantine-color-gray-2)' }}>
      <Text size="sm" c="dimmed">
        {rowCount > 0 ? `Showing ${first}–${last}` : 'No rows on this page'}
      </Text>
      <Group gap="sm">
        <Button
          variant="default"
          leftSection={<IconChevronLeft size={16} />}
          disabled={page === 0 || loading}
          onClick={() => onPageChange(page - 1)}
        >
        </Button>
        <Text size="sm" fw={500}>
          Page {page + 1}
          {/* {totalPages ? ` of ${totalPages}` : ''} */}
        </Text>
        <Button
          color="indigo"
          rightSection={<IconChevronRight size={16} />}
          disabled={!hasNext || loading}
          onClick={() => onPageChange(page + 1)}
        >
        </Button>
      </Group>
    </Group>
  );
}
