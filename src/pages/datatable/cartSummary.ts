import type { Cart, CartItem } from '../../api/records';
import type { CartController } from './useCart';

export const currency = (value: number) =>
  `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(value)}`;

export interface CartLine {
  item: CartItem;
  quantity: number;
}

export interface CartSummary {
  saved: Cart | null;
  lines: CartLine[];
  unitCount: number;
  itemsTotal: number;
  charges: Cart['charges'];
  grandTotal: number;
}

/**
 * The cart as shown in the cart and checkout screens. Quantities come from the shared cart state, so
 * every +/− (here or on the product cards) shows up straight away, totals included.
 */
export function summarizeCart(cart: CartController, titles?: Record<string, string>): CartSummary {
  const saved = cart.load.status === 'ready' ? cart.load.cart : null;
  return summarize(saved, (item) => cart.quantities[item.key] ?? item.quantity, titles);
}

/** A saved cart or placed order as it stands (e.g. a bill from the orders list). */
export function summarizeSaved(saved: Cart): CartSummary {
  return summarize(saved, (item) => item.quantity);
}

function summarize(
  saved: Cart | null,
  quantityOf: (item: CartItem) => number,
  titles?: Record<string, string>,
): CartSummary {
  const lines = (saved?.items ?? [])
    .map((item) => ({
      item: titles?.[item.key] ? { ...item, name: titles[item.key] } : item,
      quantity: quantityOf(item),
    }))
    .filter((l) => l.quantity > 0);
  const unitCount = lines.reduce((n, l) => n + l.quantity, 0);
  const itemsTotal = lines.reduce((sum, l) => sum + (l.item.price ?? 0) * l.quantity, 0);
  const charges = saved?.charges ?? [];
  const grandTotal = charges.reduce(
    (sum, c) => sum + (c.label === 'Discount' ? -Math.abs(c.amount) : c.amount),
    itemsTotal,
  );
  return { saved, lines, unitCount, itemsTotal, charges, grandTotal };
}

/** The bill's MRP total and discounts (product discounts plus any cart-level "Discount" charge). */
export function billTotals(summary: CartSummary) {
  const mrpTotal = summary.lines.reduce(
    (sum, l) => sum + Math.max(l.item.mrp ?? 0, l.item.price ?? 0) * l.quantity,
    0,
  );
  const productDiscount = Math.max(0, mrpTotal - summary.itemsTotal);
  const extraDiscount = summary.charges
    .filter((c) => c.label === 'Discount')
    .reduce((sum, c) => sum + Math.abs(c.amount), 0);
  const extraCharges = summary.charges.filter((c) => c.label !== 'Discount');
  const totalDiscount = productDiscount + extraDiscount;
  const discountPct = mrpTotal > 0 && totalDiscount > 0 ? Math.round((totalDiscount / mrpTotal) * 100) : 0;
  return { mrpTotal, productDiscount, extraDiscount, extraCharges, totalDiscount, discountPct };
}

/** The name to print for a bill line: the variant's name when the backend sends one. */
export const lineName = (item: CartItem) => item.variantName || item.name || 'Product';
