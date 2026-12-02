import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  Divider,
  Group,
  Loader,
  Modal,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  ThemeIcon,
} from '@mantine/core';
import {
  IconAlertCircle,
  IconBuildingStore,
  IconCalendar,
  IconCash,
  IconPackage,
  IconPhone,
  IconPrinter,
  IconReceipt2,
  IconUser,
  IconUserCheck,
  IconX,
} from '@tabler/icons-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { fetchOrderBill, type DataRecord } from '../../api/records';
import { billDetailsOf, printBill, type BillDetails } from './billDetails';
import { billTotals, currency, lineName } from './cartSummary';
import classes from './BillModal.module.css';

interface BillModalProps {
  /** The action's `dataApi`, e.g. `orders/api/orders/` or `orders/api/orders/{Id}`. */
  dataApi: string;
  /** The order's record id (the table blueprint's `mappings.recordId` field). */
  recordId: string;
  title: string;
  /** The order as listed in the table, for anything the order endpoint leaves out. */
  row?: DataRecord;
  /** `view`: the bill on screen. `print`: fetch the order and go straight to the printed receipt. */
  mode?: 'view' | 'print';
  onClose: () => void;
}

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; details: BillDetails };

const print = printBill;

const formatDate = (d?: Date) =>
  d ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(d) : '—';

const formatMobile = (m: string) => (/^\d{10}$/.test(m) ? `${m.slice(0, 5)} ${m.slice(5)}` : m);

function statusColor(status: string) {
  if (/paid|complete|success|deliver/i.test(status)) return 'teal';
  if (/pend|process|draft|partial/i.test(status)) return 'yellow';
  if (/cancel|fail|refund|reject/i.test(status)) return 'red';
  return 'gray';
}

/**
 * The bill for one order. In `view` mode it's shown as a full bill (customer, cashier, items, totals)
 * with a Print button; in `print` mode the receipt goes straight to the print dialog.
 */
export default function BillModal({ dataApi, recordId, title, row, mode = 'view', onClose }: BillModalProps) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchOrderBill(dataApi, recordId)
      .then((bill) => {
        if (cancelled) return;
        const details = billDetailsOf(bill, recordId, row);
        if (mode === 'print') {
          print(details);
          onClose();
        } else {
          setLoad({ status: 'ready', details });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoad({ status: 'error', message: err instanceof Error ? err.message : 'Could not load the bill.' });
      });
    return () => {
      cancelled = true;
    };
    // onClose is a fresh closure each render; fetching again for it would reprint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataApi, recordId, row, mode, attempt]);

  const retry = () => {
    setLoad({ status: 'loading' });
    setAttempt((n) => n + 1);
  };

  const error = load.status === 'error' && (
    <Alert color="red" icon={<IconAlertCircle size={18} />} title="Couldn't load the bill">
      {load.message}
      <Group mt="sm">
        <Button size="xs" variant="light" color="red" onClick={retry}>
          Try again
        </Button>
      </Group>
    </Alert>
  );

  if (mode === 'print') {
    return (
      <Modal opened onClose={onClose} title={title} size={360} radius="lg" centered>
        {load.status === 'loading' && (
          <Group gap="sm" py="md" justify="center">
            <Loader size="sm" />
            <Text size="sm" c="dimmed">
              Preparing the bill…
            </Text>
          </Group>
        )}
        {error}
      </Modal>
    );
  }

  return (
    <Modal
      opened
      onClose={onClose}
      size={780}
      radius="lg"
      centered
      padding={0}
      withCloseButton={false}
      transitionProps={{ transition: 'pop', duration: 220 }}
      overlayProps={{ backgroundOpacity: 0.45, blur: 3 }}
    >
      {load.status === 'loading' && (
        <Stack gap="md" p="lg">
          <Skeleton height={86} radius="md" />
          <SimpleGrid cols={{ base: 2, sm: 4 }}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} height={64} radius="md" />
            ))}
          </SimpleGrid>
          <Skeleton height={180} radius="md" />
        </Stack>
      )}

      {load.status === 'error' && <Box p="lg">{error}</Box>}

      {load.status === 'ready' && <BillView details={load.details} onClose={onClose} />}
    </Modal>
  );
}

function InfoCard({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className={classes.info}>
      <Group gap={10} wrap="nowrap" align="flex-start">
        <ThemeIcon variant="light" color="indigo" size={34} radius="md">
          {icon}
        </ThemeIcon>
        <Box miw={0}>
          <div className={classes.label}>{label}</div>
          {children}
        </Box>
      </Group>
    </div>
  );
}

function TotalRow({ label, value, color, strong }: { label: ReactNode; value: string; color?: string; strong?: boolean }) {
  return (
    <Group justify="space-between" gap="md" wrap="nowrap">
      <Text size="sm" c={strong ? undefined : 'dimmed'} fw={strong ? 700 : 500}>
        {label}
      </Text>
      <Text size="sm" fw={strong ? 700 : 600} c={color} style={{ whiteSpace: 'nowrap' }}>
        {value}
      </Text>
    </Group>
  );
}

function BillView({ details: d, onClose }: { details: BillDetails; onClose: () => void }) {
  const totals = useMemo(() => billTotals(d.summary), [d.summary]);
  const { summary } = d;

  return (
    <>
      <div className={classes.hero}>
        <ActionIcon variant="subtle" size="lg" radius="xl" className={classes.close} onClick={onClose} aria-label="Close">
          <IconX size={20} />
        </ActionIcon>
        <Group gap="md" wrap="nowrap" align="center" pr={40}>
          <span className={classes.heroIcon}>
            <IconReceipt2 size={24} />
          </span>
          <Box miw={0}>
            <Text size="xs" fw={700} tt="uppercase" style={{ letterSpacing: '0.12em', opacity: 0.75 }}>
              Bill
            </Text>
            <Text fw={800} fz={22} lh={1.2} style={{ overflowWrap: 'anywhere' }}>
              {d.orderNumber}
            </Text>
            <Group gap={6} mt={4} style={{ opacity: 0.85 }}>
              <IconCalendar size={14} />
              <Text size="sm">{formatDate(d.orderDate)}</Text>
            </Group>
          </Box>
        </Group>
        <Group gap={8} mt="md">
          {d.paymentStatus && (
            <Badge variant="white" color={statusColor(d.paymentStatus)} radius="sm">
              Payment · {d.paymentStatus}
            </Badge>
          )}
          {d.status && d.status !== d.paymentStatus && (
            <Badge variant="white" color={statusColor(d.status)} radius="sm">
              {d.status}
            </Badge>
          )}
        </Group>
      </div>

      <Stack gap="lg" p="lg" className={classes.body}>
        <SimpleGrid cols={{ base: 1, xs: 2, sm: 4 }} spacing="sm">
          <InfoCard icon={<IconUser size={18} />} label="Customer">
            <Text fw={700} size="sm" truncate>
              {d.customer.name}
            </Text>
            <Group gap={4} wrap="nowrap" c="dimmed">
              <IconPhone size={13} />
              <Text size="xs">{formatMobile(d.customer.mobile)}</Text>
            </Group>
          </InfoCard>
          <InfoCard icon={<IconUserCheck size={18} />} label="Cashier">
            <Text fw={700} size="sm" truncate>
              {d.cashier ?? '—'}
            </Text>
          </InfoCard>
          <InfoCard icon={<IconBuildingStore size={18} />} label="Store">
            <Text fw={700} size="sm" truncate>
              {d.store ?? '—'}
            </Text>
          </InfoCard>
          <InfoCard icon={<IconCash size={18} />} label="Paid by">
            <Text fw={700} size="sm" tt="uppercase">
              {d.paymentMode}
            </Text>
          </InfoCard>
        </SimpleGrid>

        <Box>
          <Group justify="space-between" mb={8}>
            <Text fw={700}>Items</Text>
            <Badge variant="light" color="indigo" radius="sm">
              {summary.lines.length} {summary.lines.length === 1 ? 'item' : 'items'} · {summary.unitCount}{' '}
              {summary.unitCount === 1 ? 'unit' : 'units'}
            </Badge>
          </Group>
          <div className={classes.items}>
            <Table.ScrollContainer minWidth={560} type="native">
              <Table verticalSpacing="sm" horizontalSpacing="md">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Item</Table.Th>
                    <Table.Th ta="center" w={70}>
                      Qty
                    </Table.Th>
                    <Table.Th ta="right">MRP</Table.Th>
                    <Table.Th ta="right">Price</Table.Th>
                    <Table.Th ta="right">Amount</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {summary.lines.map((l) => {
                    const price = l.item.price ?? 0;
                    const mrp = Math.max(l.item.mrp ?? 0, price);
                    const off = mrp > price && mrp > 0 ? Math.round(((mrp - price) / mrp) * 100) : 0;
                    return (
                      <Table.Tr key={l.item.key}>
                        <Table.Td>
                          <Group gap="sm" wrap="nowrap">
                            {l.item.imageUrl ? (
                              <img src={l.item.imageUrl} alt="" className={classes.thumb} loading="lazy" />
                            ) : (
                              <span className={classes.thumb}>
                                <IconPackage size={18} />
                              </span>
                            )}
                            <Box miw={0}>
                              <Text size="sm" fw={600} lh={1.3} lineClamp={2}>
                                {lineName(l.item)}
                              </Text>
                              {l.item.size && (
                                <Text size="xs" c="dimmed">
                                  {l.item.size}
                                </Text>
                              )}
                            </Box>
                          </Group>
                        </Table.Td>
                        <Table.Td ta="center">
                          <Text size="sm" fw={700} className={classes.qty}>
                            {l.quantity}
                          </Text>
                        </Table.Td>
                        <Table.Td ta="right">
                          <Text size="sm" c="dimmed" td={off ? 'line-through' : undefined}>
                            {currency(mrp)}
                          </Text>
                        </Table.Td>
                        <Table.Td ta="right">
                          <Text size="sm" fw={600}>
                            {currency(price)}
                          </Text>
                          {off > 0 && (
                            <Text size="xs" c="teal" fw={600}>
                              {off}% off
                            </Text>
                          )}
                        </Table.Td>
                        <Table.Td ta="right">
                          <Text size="sm" fw={700}>
                            {currency(price * l.quantity)}
                          </Text>
                        </Table.Td>
                      </Table.Tr>
                    );
                  })}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          </div>
        </Box>

        <Group justify="flex-end">
          <Box className={classes.totals} w={{ base: '100%', xs: 340 }}>
            <Stack gap={6} p="md">
              <TotalRow label="MRP total" value={currency(totals.mrpTotal)} />
              {totals.productDiscount > 0 && (
                <TotalRow label="Product discount" value={`−${currency(totals.productDiscount)}`} color="teal" />
              )}
              {totals.extraDiscount > 0 && (
                <TotalRow label="Extra discount" value={`−${currency(totals.extraDiscount)}`} color="teal" />
              )}
              {totals.extraCharges.map((c) => (
                <TotalRow key={c.label} label={c.label} value={currency(c.amount)} />
              ))}
              {totals.totalDiscount > 0 && (
                <>
                  <Divider variant="dashed" my={2} />
                  <TotalRow
                    label={`Total savings${totals.discountPct ? ` (${totals.discountPct}%)` : ''}`}
                    value={`−${currency(totals.totalDiscount)}`}
                    color="teal"
                    strong
                  />
                </>
              )}
            </Stack>
            <Group justify="space-between" className={classes.payable}>
              <Text size="xs" fw={700} tt="uppercase" c="indigo.7" style={{ letterSpacing: '0.08em' }}>
                Grand total
              </Text>
              <Text fw={800} fz={22} c="indigo.7">
                {currency(summary.grandTotal)}
              </Text>
            </Group>
          </Box>
        </Group>
      </Stack>

      <Group justify="flex-end" gap="xs" className={classes.footer}>
        <Button variant="default" radius="md" onClick={onClose}>
          Close
        </Button>
        <Button color="indigo" radius="md" leftSection={<IconPrinter size={18} />} onClick={() => print(d)}>
          Print bill
        </Button>
      </Group>
    </>
  );
}
