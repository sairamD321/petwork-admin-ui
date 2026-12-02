import {
  cashierOf,
  customerOf,
  orderBillFrom,
  orderNumberOf,
  textOf,
  type DataRecord,
  type OrderBill,
} from '../../api/records';
import { summarizeSaved, type CartSummary } from './cartSummary';
import type { Customer } from './customer';
import { printInvoice } from './printInvoice';

/** Everything the bill screen and the printed receipt show for one order. */
export interface BillDetails {
  orderNumber: string;
  orderDate?: Date;
  customer: Customer;
  cashier?: string;
  paymentMode: string;
  paymentStatus?: string;
  status?: string;
  store?: string;
  summary: CartSummary;
}

const isObj = (v: unknown): v is DataRecord => !!v && typeof v === 'object' && !Array.isArray(v);

/** The first of `keys` with a value in any of the sources (the fetched order first, then the list row). */
function textIn(sources: DataRecord[], keys: string[]): string | undefined {
  for (const s of sources) {
    const value = textOf(s, keys);
    if (value?.trim()) return value.trim();
  }
  return undefined;
}

/** The store as text: a code/name field, or a nested `store: { name, code }`. */
function storeOf(sources: DataRecord[]): string | undefined {
  const flat = textIn(sources, ['storeName', 'storeCode', 'store', 'branchName', 'outletName', 'storeId', 'locationCode']);
  if (flat) return flat;
  for (const s of sources) {
    if (isObj(s.store)) return textOf(s.store, ['name', 'storeName', 'code', 'storeCode']);
  }
  // Any other store-like field holding text (e.g. `posStoreCode`, `fulfilmentStore`).
  for (const s of sources) {
    for (const [k, v] of Object.entries(s)) {
      if (/store|outlet|branch/i.test(k) && typeof v === 'string' && v.trim()) return v.trim();
    }
  }
  return undefined;
}

/** Prints the receipt for a bill; the Walk-in Orders bill and the cart's "Order placed" screen both use this. */
export function printBill(d: BillDetails) {
  printInvoice(d.summary, d.customer, d.paymentMode, d.orderNumber, d.orderDate, d.cashier);
}

/**
 * The receipt for an order just placed from the cart, read off the checkout reply exactly like a
 * Walk-in Orders bill. Whatever the reply leaves out comes from the checkout screen: the items as in
 * the cart, the customer as entered, the payment mode chosen, and the current time.
 */
export function placedBillOf(
  reply: unknown,
  fallback: { summary: CartSummary; customer: Customer; paymentMode: string },
): BillDetails {
  const bill = orderBillFrom(reply);
  const fromReply = billDetailsOf(bill, '');
  return {
    ...fromReply,
    orderDate: fromReply.orderDate ?? new Date(),
    customer: {
      name: fromReply.customer.name !== '—' ? fromReply.customer.name : fallback.customer.name,
      mobile: fromReply.customer.mobile !== '—' ? fromReply.customer.mobile : fallback.customer.mobile,
    },
    paymentMode: textOf(bill.record, ['paymentMode', 'paymentMethod', 'modeOfPayment', 'paidBy']) ?? fallback.paymentMode,
    summary: fromReply.summary.lines.length ? fromReply.summary : fallback.summary,
  };
}

/**
 * Reads a bill off the order (key names vary between endpoints, so several are tried). `row` is the
 * order as listed in the table, used for anything the order endpoint leaves out.
 */
export function billDetailsOf(bill: OrderBill, recordId: string, row?: DataRecord): BillDetails {
  const sources = [bill.record, ...(isObj(bill.body) ? [bill.body] : []), ...(row ? [row] : [])];
  const found = customerOf(bill.body);
  const fromRow = row ? customerOf(row) : {};
  const customer = {
    name: found.name ?? fromRow.name ?? textIn(sources, ['customer']) ?? '—',
    mobile: found.mobile ?? fromRow.mobile ?? '—',
  };
  const rawDate = textIn(sources, ['orderDate', 'billedOn', 'billDate', 'createdAt', 'createdOn', 'placedAt', 'date']);
  const parsed = rawDate ? new Date(rawDate) : undefined;
  return {
    orderNumber:
      orderNumberOf(bill.body) ?? textIn(sources, ['billNo', 'billNumber', 'invoiceNumber', 'orderNumber']) ?? recordId,
    orderDate: parsed && !Number.isNaN(parsed.getTime()) ? parsed : undefined,
    customer,
    cashier: cashierOf(bill.body, row),
    paymentMode: textIn(sources, ['paymentMode', 'paymentMethod', 'modeOfPayment', 'paidBy']) ?? 'CASH',
    paymentStatus: textIn(sources, ['paymentStatus']),
    status: textIn(sources, ['orderStatus', 'status']),
    store: storeOf(sources),
    summary: summarizeSaved(bill.cart),
  };
}
