import { Alert, Button, Group, Modal, Skeleton, Stack } from '@mantine/core';
import { IconAlertCircle, IconPrinter } from '@tabler/icons-react';
import { useEffect, useMemo, useState } from 'react';
import { fetchOrderBill, orderNumberOf, textOf, type OrderBill } from '../../api/records';
import { summarizeSaved } from './cartSummary';
import { invoiceHtml, printInvoice } from './printInvoice';

interface BillModalProps {
  /** The action's `dataApi`, e.g. `orders/api/orders/` or `orders/api/orders/{Id}`. */
  dataApi: string;
  /** The order's record id (the table blueprint's `mappings.recordId` field). */
  recordId: string;
  title: string;
  onClose: () => void;
}

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; bill: OrderBill };

/** Everything the receipt needs, read off the order (names vary, so several are tried). */
function receiptOf(bill: OrderBill, recordId: string) {
  const r = bill.record;
  const customer = {
    name: textOf(r, ['name', 'customerName', 'customer']) ?? '—',
    mobile: textOf(r, ['mobileNumber', 'mobile', 'phone', 'customerMobile', 'phoneNumber']) ?? '—',
  };
  const paymentMode = textOf(r, ['paymentMode', 'paymentMethod', 'modeOfPayment']) ?? 'CASH';
  const orderNumber = orderNumberOf(bill.body) ?? recordId;
  const rawDate = textOf(r, ['orderDate', 'createdAt', 'createdOn', 'placedAt', 'date']);
  const parsed = rawDate ? new Date(rawDate) : undefined;
  const orderDate = parsed && !Number.isNaN(parsed.getTime()) ? parsed : undefined;
  return { summary: summarizeSaved(bill.cart), customer, paymentMode, orderNumber, orderDate };
}

/** "View bill": GETs the order and shows its receipt, with a Print button that prints the same receipt. */
export default function BillModal({ dataApi, recordId, title, onClose }: BillModalProps) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchOrderBill(dataApi, recordId)
      .then((bill) => !cancelled && setLoad({ status: 'ready', bill }))
      .catch((err: unknown) => {
        if (!cancelled) setLoad({ status: 'error', message: err instanceof Error ? err.message : 'Could not load the bill.' });
      });
    return () => {
      cancelled = true;
    };
  }, [dataApi, recordId, attempt]);

  const receipt = useMemo(() => (load.status === 'ready' ? receiptOf(load.bill, recordId) : null), [load, recordId]);
  const html = useMemo(
    () =>
      receipt &&
      invoiceHtml(receipt.summary, receipt.customer, receipt.paymentMode, receipt.orderNumber, receipt.orderDate),
    [receipt],
  );

  return (
    <Modal opened onClose={onClose} title={title} size={440} radius="lg" centered>
      {load.status === 'loading' && (
        <Stack gap="xs">
          <Skeleton height={40} />
          <Skeleton height={14} width="60%" />
          <Skeleton height={220} />
        </Stack>
      )}

      {load.status === 'error' && (
        <Alert color="red" icon={<IconAlertCircle size={18} />} title="Couldn't load the bill">
          {load.message}
          <Group mt="sm">
            <Button
              size="xs"
              variant="light"
              color="red"
              onClick={() => {
                setLoad({ status: 'loading' });
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </Button>
          </Group>
        </Alert>
      )}

      {receipt && html && (
        <Stack gap="md">
          {/* The receipt exactly as it prints, in a frame so its print styles never touch the app. */}
          <iframe
            title={`Bill ${receipt.orderNumber}`}
            srcDoc={html}
            style={{
              width: '100%',
              height: '60vh',
              border: '1px solid var(--mantine-color-gray-3)',
              borderRadius: 'var(--mantine-radius-md)',
              background: '#fff',
            }}
          />
          <Group justify="flex-end" gap="xs">
            <Button variant="default" radius="md" onClick={onClose}>
              Close
            </Button>
            <Button
              color="indigo"
              radius="md"
              leftSection={<IconPrinter size={18} />}
              onClick={() =>
                printInvoice(receipt.summary, receipt.customer, receipt.paymentMode, receipt.orderNumber, receipt.orderDate)
              }
            >
              Print receipt
            </Button>
          </Group>
        </Stack>
      )}
    </Modal>
  );
}
