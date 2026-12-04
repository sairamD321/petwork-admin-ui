
import { Center, Group, Loader, Paper, SegmentedControl, Text } from '@mantine/core';
import { useEffect, useMemo, useRef, useState } from 'react';

import {
  recordIdOf,
  type BlueprintAction,
  type DataTableBlueprint,
  type DisplayMode,
  type SearchField,
} from '../../api/blueprint';
import { PAGE_SIZE, type DataRecord } from '../../api/records';
import {
  CARD_TITLE_FIELD_NAMES,
  cartKeyOf,
  cardOfferOf,
  formatValue,
  isImageColumn,
  cellImageUrl,
  productCardTitleOf,
  variantImageUrlOf,
} from './cellValue';
import { activeFilters, isDropdown, type QuickSearch } from './quickSearch';
import QuickSearchBar from './QuickSearchBar';
import RecordCard from './RecordCard';
import cardClasses from './RecordCard.module.css';
import RecordTable from './RecordTable';
import RowActions from './RowActions';
import TablePager from './TablePager';
import type { CartController } from './useCart';
import { useSearchResults } from './useSearchResults';

interface DataTableViewProps {
  blueprint: DataTableBlueprint;
  records: DataRecord[];
  quickSearchFields: SearchField[];
  /** Non-quick search fields, shown in the filter button's panel. */
  moreFilterFields: SearchField[];
  page: number;
  hasNext: boolean;
  totalPages?: number;
  pageLoading: boolean;
  onPageChange: (page: number) => void;
  onRecordClick: (record: DataRecord, name: string) => void;
  /** A row action was clicked; `name` is the record's display title. */
  onRowAction: (action: BlueprintAction, record: DataRecord, name: string) => void;
  /** The page's cart, shared with the cart panel. */
  cart: CartController;
}


function tableStorageKey(dataApi: string): string {
  return encodeURIComponent(dataApi);
}

function restoreSearch(key: string): QuickSearch {
  try {
    const stored = sessionStorage.getItem(key);
    if (!stored) return {};
    const parsed = JSON.parse(stored);
    return parsed && typeof parsed === 'object' ? parsed as QuickSearch : {};
  } catch {
    return {};
  }
}

/** Renders records exactly as the blueprint describes: columns, display mode and search fields. */
export default function DataTableView({
  blueprint,
  records,
  quickSearchFields,
  moreFilterFields,
  page,
  hasNext,
  totalPages,
  pageLoading,
  onPageChange,
  onRecordClick,
  onRowAction,
  cart,
}: DataTableViewProps) {
  const [mode, setMode] = useState<DisplayMode>(blueprint.defaultDisplayMode ?? 'table');
  const searchStorageKey = `petwork-admin:datatable-search:${tableStorageKey(blueprint.dataApi)}`;
  const [search, setSearch] = useState<QuickSearch>(() => restoreSearch(searchStorageKey));

  useEffect(() => {
    if (Object.keys(search).length > 0) {
      sessionStorage.setItem(searchStorageKey, JSON.stringify(search));
    } else {
      sessionStorage.removeItem(searchStorageKey);
    }
  }, [search, searchStorageKey]);

  const columns = useMemo(() => blueprint.dataGrid.filter((c) => c.display !== false), [blueprint]);

  // For cards: the first column holding image URLs becomes the picture, the next one the title.
  const imageField = useMemo(
    () => columns.find((c) => records.some((r) => cellImageUrl(c, r[c.field])))?.field,
    [columns, records],
  );
  const imageColumn = columns.find((c) => c.field === imageField);
  // For the table: the picture column (by its values, else by its name) falls back to the variant image.
  const tableImageField = imageField ?? columns.find(isImageColumn)?.field;
  const titleField = columns.find((c) => c.field !== imageField)?.field;
  const normalizeCardField = (value: string) => value.replace(/[^a-z0-9]/gi, '').toLowerCase();
  const titleFieldNames = new Set(CARD_TITLE_FIELD_NAMES.map(normalizeCardField));
  const offerFieldNames = new Set([
    'unitSize', 'size', 'packSize', 'weight', 'sizeName', 'unitType', 'unit', 'measureType', 'measurementUnit',
    'mrp', 'mrpPrice', 'maximumRetailPrice', 'costPrice',
    'finalPrice', 'sellingPrice', 'salePrice', 'price',
    'discount', 'discountPercent', 'discountPercentage',
  ].map(normalizeCardField));
  const cardColumns = columns.filter((c) => {
    const fieldName = normalizeCardField(c.field);
    const displayName = normalizeCardField(c.displayName);
    return c.field !== imageField &&
      c.field !== titleField &&
      c.mobileDisplay !== false &&
      !titleFieldNames.has(fieldName) &&
      !titleFieldNames.has(displayName) &&
      !offerFieldNames.has(fieldName) &&
      !offerFieldNames.has(displayName);
  });

  const rowKey = (r: DataRecord, i: number) => recordIdOf(blueprint.mappings, r) ?? String(i);
  const titleOf = (r: DataRecord) =>
    productCardTitleOf(r, titleField ? formatValue(r[titleField]) : '');

  const cartOf = (r: DataRecord) => {
    const cartKey = cartKeyOf(r);
    return {
      cartKey,
      quantity: cartKey ? (cart.quantities[cartKey] ?? 0) : 0,
      onQuantityChange: (quantity: number) => {
        if (cartKey) cart.setQuantity(cartKey, quantity);
      },
    };
  };

  // Actions with `display: false` get no icon (they still run, e.g. "view" when a record is clicked).
  const rowActions = (blueprint.rowLevelactions ?? []).filter((a) => a.display !== false);
  const renderActions = rowActions.length
    ? (r: DataRecord, variant?: 'icons' | 'buttons') => (
        <RowActions
          actions={rowActions}
          variant={variant}
          cart={cartOf(r)}
          record={r}
          onAction={(a) => onRowAction(a, r, titleOf(r))}
        />
      )
    : undefined;

  // Any active filter is sent to the backend: {dataApi}?field=value&page=0&size=24.
  const searchFields = useMemo(() => [...quickSearchFields, ...moreFilterFields], [quickSearchFields, moreFilterFields]);
  const filters = useMemo(() => activeFilters(searchFields, search), [searchFields, search]);
  const typing = searchFields.some((f) => !isDropdown(f) && filters[f.field] !== undefined);
  // `records` changes after any refresh (save, delete, order placed), which refetches the search's page too.
  const searchResults = useSearchResults(blueprint.dataApi, filters, typing, records);
  const { results } = searchResults;

  const visible =
    results.status === 'idle' ? records
    : results.status === 'error' ? []
    : (results.records ?? []);
  const loading = results.status === 'loading';
  const resultHint =
    results.status === 'loading' ? 'Searching...'
    : results.status === 'error' ? 'Search failed'
    : results.status === 'ready'
      ? `${results.records.length}${results.hasNext ? '+' : ''} result${results.records.length === 1 ? '' : 's'}`
    : undefined;

  const modes = blueprint.availableDisplayModes ?? [];
  const showModeSwitch = !!blueprint.enableMultipleDisplayModes && modes.length > 1;
  const showSearch = searchFields.length > 0;

  // One pager for both lists: the full list's pages, or the search results' pages while filtering.
  const searching = results.status !== 'idle';
  const pager = searching
    ? {
        page: searchResults.page,
        hasNext: results.status === 'ready' && results.hasNext,
        totalPages: results.status === 'ready' ? results.totalPages : undefined,
        loading: results.status === 'loading',
        onPageChange: searchResults.goToPage,
      }
    : { page, hasNext, totalPages, loading: pageLoading, onPageChange };
  const showPager = results.status !== 'error' && (visible.length > 0 || pager.page > 0);

  // Only the results scroll (search, filters and the pager stay put); a new page starts at the top.
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [pager.page, searching]);

  return (
    <Paper
      withBorder
      radius="lg"
      p="lg"
      style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
    >
      {(showSearch || showModeSwitch) && (
        <Group justify="space-between" align="flex-start" mb="lg" gap="sm" wrap="nowrap" style={{ flexShrink: 0 }}>
          {showSearch && (
            <QuickSearchBar
              fields={quickSearchFields}
              moreFields={moreFilterFields}
              search={search}
              onChange={setSearch}
              resultHint={resultHint}
              records={records}
            />
          )}
          {showModeSwitch && (
            <SegmentedControl value={mode} onChange={(v) => setMode(v as DisplayMode)} data={modes} />
          )}
        </Group>
      )}

      {/* Small padding (offset by the negative margin) so card shadows and hover lifts aren't clipped. */}
      <div ref={scrollRef} style={{ flex: 1, minHeight: 0, overflowY: 'auto', margin: -6, padding: 6 }}>
      {results.status === 'error' ? (
        <Text c="red" ta="center" py="xl">
          {results.message}
        </Text>
      ) : loading && !results.records ? (
        <Center py="xl">
          <Loader size="sm" />
        </Center>
      ) : visible.length === 0 ? (
        <Text c="dimmed" ta="center" py="xl">
          {results.status === 'idle' ? 'Nothing here yet.' : 'No results match your search.'}
        </Text>
      ) : (
        // Previous results stay visible, dimmed, while a new search or page loads.
        <div style={{ opacity: loading || pageLoading ? 0.5 : 1, transition: 'opacity 200ms ease' }}>
          {mode === 'cards' ? (
            <div className={cardClasses.grid}>
              {visible.map((r, i) => (
                (() => {
                  const offer = cardOfferOf(r);
                  return (
                    <RecordCard
                      key={rowKey(r, i)}
                      title={titleOf(r)}
                      imageUrl={(imageColumn && cellImageUrl(imageColumn, r[imageColumn.field])) || variantImageUrlOf(r)}
                      fields={cardColumns.map((c) => ({ label: c.displayName, value: r[c.field] }))}
                      size={offer.size}
                      mrp={offer.mrp}
                      price={offer.price}
                      discount={offer.discount}
                      onClick={() => onRecordClick(r, titleOf(r))}
                      actions={renderActions?.(r, 'buttons')}
                    />
                  );
                })()
              ))}
            </div>
          ) : (
            <RecordTable
              columns={columns}
              records={visible}
              rowKey={rowKey}
              onRecordClick={(record) => onRecordClick(record, titleOf(record))}
              renderActions={renderActions}
              imageField={tableImageField}
              imageOf={variantImageUrlOf}
            />
          )}
        </div>
      )}
      </div>

      {showPager && (
        <TablePager
          page={pager.page}
          hasNext={pager.hasNext}
          totalPages={pager.totalPages}
          rowCount={visible.length}
          pageSize={PAGE_SIZE}
          loading={pager.loading}
          onPageChange={pager.onPageChange}
        />
      )}
    </Paper>
  );
}
