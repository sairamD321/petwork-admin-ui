import { recordUrl, resolveApiPath, resolveRecordPath } from './blueprint';
import { shareInFlight } from './cache';
import { LEGACY_ID_NAMES, parseCartKey, toCartKey, UPC_NAMES, VARIANT_ID_NAMES } from './cartKey';
import { ApiError, apiRequest, apiRequestWithHeaders } from './client';
import { productCardTitleOf } from '../pages/datatable/cellValue';

/** A row from a blueprint's `dataApi`; its shape is described by the blueprint's columns. */
export type DataRecord = Record<string, unknown>;

export interface RecordPage {
  records: DataRecord[];
  hasNext: boolean;
  /** Total pages, when the backend says how many records there are in all. */
  totalPages?: number;
}

/** Rows per page, for the full list and for filtered searches alike. */
export const PAGE_SIZE = 24;

/** Accepts either a bare array or a `{ records: [...] }` envelope. */
function toRecords(body: unknown): DataRecord[] {
  if (Array.isArray(body)) return body as DataRecord[];
  if (body && typeof body === 'object' && Array.isArray((body as { records?: unknown }).records)) {
    return (body as { records: DataRecord[] }).records;
  }
  return [];
}

const TOTAL_KEYS = ['total', 'totalCount', 'totalRecords', 'totalElements'];

const countFrom = (v: unknown) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

/**
 * One page of records and whether another follows. The backend's own word wins: `hasNext` / `last`,
 * then `totalPages`, then a total count (body, else the `X-Total-Count` header); with none of those,
 * a full page means there may be more.
 */
function toRecordPage(body: unknown, page: number, headers?: Headers): RecordPage {
  const records = toRecords(body);
  const meta: Record<string, unknown> = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};

  const totalKey = TOTAL_KEYS.find((k) => countFrom(meta[k]) !== undefined);
  const total = totalKey ? countFrom(meta[totalKey]) : countFrom(headers?.get('X-Total-Count'));
  const totalPages =
    countFrom(meta.totalPages) ?? (total !== undefined ? Math.max(1, Math.ceil(total / PAGE_SIZE)) : undefined);

  let hasNext: boolean;
  if (typeof meta.hasNext === 'boolean') hasNext = meta.hasNext;
  else if (typeof meta.last === 'boolean') hasNext = !meta.last;
  else if (totalPages !== undefined) hasNext = page + 1 < totalPages;
  else hasNext = records.length >= PAGE_SIZE;

  return { records, hasNext, totalPages };
}

function withPage(path: string, params: URLSearchParams, page: number): string {
  params.set('page', String(page));
  params.set('size', String(PAGE_SIZE));
  return `${path}${path.includes('?') ? '&' : '?'}${params}`;
}

async function loadRecordsPage(url: string): Promise<RecordPage> {
  const query = url.slice(url.indexOf('?') + 1);
  const page = Number(new URLSearchParams(query).get('page') ?? 0);
  const { data, headers } = await apiRequestWithHeaders<unknown>(url);
  return toRecordPage(data, page, headers);
}

const loadRecordsPageShared = shareInFlight(loadRecordsPage);

/** Fetches one page of records (`{dataApi}?page={page}&size=24`), always fresh from the backend (not cached). */
export function fetchRecords(dataApi: string, page: number): Promise<RecordPage> {
  return loadRecordsPageShared(withPage(resolveApiPath(dataApi), new URLSearchParams(), page));
}

/**
 * Options for a blueprint dropdown, always fresh from the backend (not cached).
 * The blueprint's `api` already carries its own page/size.
 */
export const fetchOptions = shareInFlight(async (api: string) => toRecords(await apiRequest<unknown>(resolveApiPath(api))));

/**
 * GET `{dataApi}?field=value&...&page={page}&size=24` — the backend does the filtering.
 * Not cached: filters change with every keystroke and results must stay fresh.
 */
export function searchRecords(
  dataApi: string,
  filters: Record<string, string>,
  page: number,
): Promise<RecordPage> {
  return loadRecordsPage(withPage(resolveApiPath(dataApi), new URLSearchParams(filters), page));
}

/** POST a new record to a form blueprint's `createApi`. */
export function createRecord(createApi: string, body: Record<string, unknown> | FormData) {
  return apiRequest<unknown>(resolveApiPath(createApi), { method: 'POST', body });
}

/**
 * GET one record's full details through a form blueprint's `dataApi`, for prefilling the edit form.
 * Accepts the record itself or an envelope: `{ records: [..] }`, `{ record }` or `{ data }`.
 */
export async function fetchRecord(dataApi: string, recordId: string): Promise<DataRecord> {
  return unwrapRecord(await apiRequest<unknown>(resolveRecordPath(dataApi, recordId)));
}

/**
 * GET a form blueprint's `dataApi` as-is, for prefilling a form opened without a record
 * (e.g. the "Transfer" form filled from the transfer cart). The raw body is read by `prefillRecord`.
 */
export function fetchFormData(dataApi: string): Promise<unknown> {
  return apiRequest<unknown>(resolveApiPath(dataApi));
}

/** The one record in a response: bare, or inside `{ records: [..] }`, `{ record }` or `{ data }`. */
function unwrapRecord(body: unknown): DataRecord {
  const isObject = (v: unknown): v is DataRecord => !!v && typeof v === 'object' && !Array.isArray(v);
  if (Array.isArray(body)) return isObject(body[0]) ? body[0] : {};
  if (!isObject(body)) return {};
  const records = body.records;
  if (Array.isArray(records)) return isObject(records[0]) ? records[0] : {};
  if (isObject(body.record)) return body.record;
  if (isObject(body.data)) return body.data;
  return body;
}

/**
 * GET a "view" action's `dataApi` for one variant, always fresh. The cart key's value (variant id or UPC)
 * fills the placeholder: `{variantId}`, `{upc}`, `{recordId}` or `{id}`.
 */
export async function fetchVariantDetails(dataApi: string, cartKey: string): Promise<DataRecord> {
  const id = encodeURIComponent(parseCartKey(cartKey).value);
  const path = dataApi.replace(/\{(variantId|varientId|upc|recordId|id)\}/gi, id);
  return unwrapRecord(await apiRequest<unknown>(resolveApiPath(path)));
}

/**
 * PATCH an edited record to the form blueprint's `createApi` (the `dataApi` is only read, for prefilling).
 * A `{recordId}` in the `createApi`, if there is one, is filled in.
 */
export function updateRecord(createApi: string, recordId: string | undefined, body: Record<string, unknown> | FormData) {
  const path = recordId ? resolveRecordPath(createApi, recordId) : resolveApiPath(createApi);
  return apiRequest<unknown>(path, { method: 'PATCH', body });
}

/**
 * POST a cart quantity to a row action's `createApi` (e.g. `/products/platform/{version}/api/cart`):
 * `{ variantId, quantity }`, or `{ upc, quantity }` for products identified by UPC.
 * Sent on "Add to Cart" and on every +/- after it, always with the new total quantity.
 */
export function setCartQuantity(createApi: string, cartKey: string, quantity: number) {
  const { type, value } = parseCartKey(cartKey);
  return apiRequest<unknown>(resolveApiPath(createApi), { method: 'POST', body: { [type]: value, quantity } });
}

const QUANTITY_KEYS = ['quantity', 'qty', 'cartQuantity', 'count'];

/** One line of the saved cart, with whatever display details the backend sends. */
export interface CartItem {
  /** Variant id, or `upc:<code>` (see `api/cartKey.ts`). */
  key: string;
  quantity: number;
  name?: string;
  /** The variant's own name (e.g. "Chicken & Rice 3kg"), printed on bills in place of the product title. */
  variantName?: string;
  size?: string;
  /** Price of one unit. */
  price?: number;
  mrp?: number;
  imageUrl?: string;
}

/** The saved cart: its lines, plus any bill amounts the backend works out itself. */
export interface Cart {
  /** The cart's id, sent when the order is placed (`cartId` in the response). */
  cartId?: string;
  items: CartItem[];
  /** e.g. { deliveryCharge: 25, handlingCharge: 2 } when present in the response. */
  charges: { label: string; amount: number }[];
  grandTotal?: number;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

const pick = (o: Obj | undefined, keys: string[]) => {
  if (!o) return undefined;
  const key = keys.find((k) => o[k] !== undefined && o[k] !== null && o[k] !== '');
  return key ? o[key] : undefined;
};
const text = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : undefined);
const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/[^0-9.-]/g, '')) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

const IMAGE_KEY = /image|img|photo|picture|thumb/i;
const looksLikeUrl = (v: unknown): v is string => typeof v === 'string' && /^(https?:\/\/|\/|data:image\/)/i.test(v.trim());

/** The first URL-ish value under an image-like key (`mainImage`, `images[0]`, `variant.imageUrl`, `{ url }`...). */
function findImage(node: unknown, underImageKey = false, depth = 0): string | undefined {
  if (depth > 4 || node === null || node === undefined) return undefined;
  if (underImageKey && looksLikeUrl(node)) return node.trim();
  if (Array.isArray(node)) {
    for (const v of node) {
      const found = findImage(v, underImageKey, depth + 1);
      if (found) return found;
    }
    return undefined;
  }
  if (typeof node !== 'object') return undefined;
  const o = node as Obj;
  // Image-named keys first (main image before others), then a `{ url }` inside an image list.
  const keys = Object.keys(o).sort((a, b) => Number(/main/i.test(b)) - Number(/main/i.test(a)));
  for (const k of keys) {
    if (!IMAGE_KEY.test(k)) continue;
    const found = findImage(o[k], true, depth + 1);
    if (found) return found;
  }
  if (underImageKey) {
    const url = pick(o, ['url', 'src', 'href', 'link']);
    if (looksLikeUrl(url)) return url.trim();
  }
  for (const k of ['variant', 'product']) {
    const found = findImage(o[k], false, depth + 1);
    if (found) return found;
  }
  return undefined;
}

const VARIANT_NAME_KEYS = ['variantName', 'variantTitle', 'variantDisplayName', 'productVariantName', 'skuName', 'itemName'];

/** The line's variant name: a variant-named field on the line, else the nested `variant`'s own name. */
function variantNameOf(o: Obj, variant: Obj | undefined): string | undefined {
  const direct = text(pick(o, VARIANT_NAME_KEYS) ?? pick(variant, [...VARIANT_NAME_KEYS, 'name', 'title', 'displayName']));
  if (direct?.trim()) return direct.trim();
  const key = Object.keys(o).find((k) => /(variant|sku|item).*(name|title)/i.test(k) && typeof o[k] === 'string' && o[k]);
  return key ? String(o[key]).trim() : undefined;
}

/** A cart line from one response object, looking in it and its nested `variant` / `product`. */
function toCartItem(o: Obj): CartItem | undefined {
  const variant = isObj(o.variant) ? o.variant : undefined;
  const product = isObj(o.product) ? o.product : undefined;
  // Variant id when there is one, else the UPC (new backend).
  const variantId = text(pick(o, VARIANT_ID_NAMES) ?? pick(variant, [...VARIANT_ID_NAMES, ...LEGACY_ID_NAMES]));
  const upc = text(pick(o, UPC_NAMES) ?? pick(variant, UPC_NAMES) ?? pick(product, UPC_NAMES));
  const key = variantId !== undefined ? toCartKey('variantId', variantId) : upc !== undefined ? toCartKey('upc', upc) : undefined;
  const quantity = num(pick(o, QUANTITY_KEYS));
  if (key === undefined || quantity === undefined || quantity <= 0) return undefined;

  const from = (keys: string[]) => pick(o, keys) ?? pick(variant, keys) ?? pick(product, keys);
  const unitSize = text(from(['unitSize', 'size', 'packSize', 'weight']));
  const unitType = text(from(['unitType', 'unit']));
  const size = unitSize && unitType && !unitSize.toLowerCase().includes(unitType.toLowerCase())
    ? `${unitSize} ${unitType}`
    : unitSize;
  const image = findImage(o);

  return {
    key,
    quantity,
    // Same title as the product cards (brand + name + flavour + ...), else the plain name.
    name: productCardTitleOf(o) || text(from(['productName', 'name', 'title', 'displayName'])),
    variantName: variantNameOf(o, variant),
    size,
    price: num(from(['finalPrice', 'unitPrice', 'sellingPrice', 'salePrice', 'price'])),
    mrp: num(from(['mrp', 'mrpPrice', 'maximumRetailPrice'])),
    imageUrl: image,
  };
}

const CHARGE_LABELS: Record<string, string> = {
  deliveryCharge: 'Delivery charge',
  deliveryFee: 'Delivery charge',
  handlingCharge: 'Handling charge',
  handlingFee: 'Handling charge',
  tax: 'Tax',
  gst: 'GST',
  discount: 'Discount',
};

/**
 * GET the saved cart. The response shape isn't fixed, so this walks it and takes every object with a
 * variant id (`variantId`, or `variant.id`) or a UPC, and a quantity, as a line; bill amounts are read off the top.
 */
export async function fetchCart(cartApi: string): Promise<Cart> {
  return parseCart(await apiRequest<unknown>(resolveApiPath(cartApi)));
}

/** A cart (or a placed order, which has the same lines) from any response shape; see `fetchCart`. */
export function parseCart(body: unknown): Cart {
  const items: CartItem[] = [];
  const visit = (node: unknown, depth: number) => {
    if (depth > 6 || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach((n) => visit(n, depth + 1));
      return;
    }
    const item = toCartItem(node as Obj);
    if (item) items.push(item);
    else Object.values(node).forEach((v) => visit(v, depth + 1));
  };
  visit(body, 0);

  // Bill amounts sit at the top level, or in a single wrapper object (`data`, `cart`, `records[0]`).
  const top = isObj(body) ? body : {};
  const wrapper = [top.data, top.cart, Array.isArray(top.records) ? top.records[0] : undefined].find(isObj);
  const bill = { ...wrapper, ...top };
  const charges = Object.entries(CHARGE_LABELS)
    .map(([key, label]) => ({ label, amount: num(bill[key]) }))
    .filter((c): c is { label: string; amount: number } => c.amount !== undefined && c.amount !== 0);
  const grandTotal = num(pick(bill, ['grandTotal', 'totalAmount', 'total', 'payableAmount']));

  const cartId = text(pick(bill, ['cartId', 'cartCode', 'cartNumber', 'id']));

  return { cartId, items, charges, grandTotal };
}

export type PaymentMode = 'CASH' | 'ONLINE';

/** The UPI QR an ONLINE checkout replies with, for the customer to scan and pay. */
export interface UpiQr {
  imageUrl: string;
  amount?: number;
  /** When the QR stops working, as epoch milliseconds. */
  expiresAt?: number;
}

/**
 * The keys an order just placed can be fetched by, from the checkout reply: its id first (`orderId`,
 * `id`), then its order number. Used to watch an ONLINE order's payment.
 */
export function orderKeysOf(reply: unknown): string[] {
  const top = isObj(reply) ? reply : {};
  const scopes = [top, isObj(top.data) ? top.data : undefined, isObj(top.order) ? top.order : undefined];
  const keys = ['orderId', 'id', '_id', 'orderNumber', 'orderNo'].flatMap((k) => scopes.map((o) => text(o?.[k])));
  return [...new Set(keys.filter((k): k is string => !!k?.trim()))];
}

/** Payment statuses that mean the customer has paid. */
export const isPaidStatus = (status?: string) => !!status && /^(paid|success(ful)?|captured|completed?)$/i.test(status.trim());

/** What one payment check found: the status, and the key the order was found by (`undefined`: none worked). */
export interface PaymentCheck {
  status?: string;
  key?: string;
  /** Keys the backend rejected (404 / 400 / 422): not worth asking for again. */
  badKeys: string[];
}

/**
 * GET the order (`orders/api/orders/{key}`, the same order the Walk-in Orders bill reads) and read its
 * payment status (`paymentStatus`, or `payment.status`). Keys are tried in turn only until one works;
 * the caller then keeps using just that key, so each later check is a single request.
 */
export async function fetchOrderPaymentStatus(orderKeys: string[]): Promise<PaymentCheck> {
  const badKeys: string[] = [];
  for (const key of orderKeys) {
    try {
      const body = await apiRequest<unknown>(recordUrl('orders/api/orders/', key));
      const r = unwrapRecord(body);
      const payment = isObj(r.payment) ? r.payment : undefined;
      const status = text(pick(r, ['paymentStatus', 'payment_status'])) ?? text(pick(payment, ['status', 'paymentStatus']));
      return { status, key, badKeys };
    } catch (err) {
      // Not found / not accepted: drop this key. Anything else (network, 5xx): stop and retry next time.
      const status = err instanceof ApiError ? err.status : 0;
      if ([400, 404, 405, 422].includes(status)) badKeys.push(key);
      else throw err;
    }
  }
  return { badKeys };
}

/** POST /orders/api/orders/{orderNumber}/cancel-payment: cancels an ONLINE order's pending UPI payment. */
export function cancelOrderPayment(orderNumber: string) {
  return apiRequest<unknown>(resolveApiPath(`orders/api/orders/${encodeURIComponent(orderNumber)}/cancel-payment`), {
    method: 'POST',
  });
}

/** The `upiQr` in a checkout reply (at the top or under `data`), if it has an image. */
export function upiQrOf(reply: unknown): UpiQr | undefined {
  const top = isObj(reply) ? reply : {};
  const qr = [top.upiQr, isObj(top.data) ? top.data.upiQr : undefined].find(isObj);
  const imageUrl = qr && text(pick(qr, ['imageUrl', 'image', 'qrImageUrl', 'url']));
  if (!qr || !imageUrl) return undefined;
  // Seconds left is relative, so it's right even if this computer's clock is off; else the timestamp.
  const seconds = num(qr.expiresInSeconds);
  const at = text(qr.expiresAt) ? Date.parse(String(qr.expiresAt)) : NaN;
  const expiresAt = seconds !== undefined ? Date.now() + seconds * 1000 : Number.isFinite(at) ? at : undefined;
  return { imageUrl, amount: num(qr.amount), expiresAt };
}

export interface CheckoutRequest {
  cartId: string;
  name: string;
  mobileNumber: string;
  paymentMode: PaymentMode;
}

/** POST /orders/api/storecart/checkout: turns the store cart into an order. Returns the backend's reply. */
export function checkoutStoreCart(body: CheckoutRequest) {
  return apiRequest<unknown>(resolveApiPath('orders/api/storecart/checkout'), { method: 'POST', body });
}

/** The order number in a checkout reply (`orderNumber`, `orderId`, ... at the top or under `data`), if any. */
export function orderNumberOf(reply: unknown): string | undefined {
  const top = isObj(reply) ? reply : {};
  const keys = ['orderNumber', 'orderNo', 'orderCode', 'orderId', 'id'];
  return text(pick(top, keys) ?? pick(isObj(top.data) ? top.data : undefined, keys) ?? pick(isObj(top.order) ? top.order : undefined, keys));
}

/**
 * DELETE `{createApi}/{variantId}` (or `{createApi}/{upc}`): takes the line out of the cart
 * (the POST won't accept quantity 0).
 */
export function removeFromCart(createApi: string, cartKey: string) {
  const path = resolveApiPath(createApi).replace(/\/+$/, '');
  return apiRequest<unknown>(`${path}/${encodeURIComponent(parseCartKey(cartKey).value)}`, { method: 'DELETE' });
}

/** A placed order's bill: its lines and amounts (read like a cart) and the order record itself. */
export interface OrderBill {
  cart: Cart;
  record: DataRecord;
  /** The raw reply, for `orderNumberOf`. */
  body: unknown;
}

/** GET a "View bill" action's `dataApi` for one order: `{placeholder}` filled, else the record id appended. */
export async function fetchOrderBill(dataApi: string, recordId: string): Promise<OrderBill> {
  return orderBillFrom(await apiRequest<unknown>(recordUrl(dataApi, recordId)));
}

/** An order's bill from any reply that carries the order (the order GET, or the checkout reply). */
export function orderBillFrom(body: unknown): OrderBill {
  return { cart: parseCart(body), record: unwrapRecord(body), body };
}

/** The first of `keys` with a value, as text (e.g. the customer's name on an order). */
export function textOf(o: DataRecord, keys: string[]): string | undefined {
  return text(pick(o, keys));
}

const CUSTOMER_KEY = /customer|user|buyer|client|billing|shipping|address|contact|profile/i;
const MOBILE_KEY = /mobile|phone|contact.?(no|number)|whatsapp/i;
const NAME_KEYS = ['customerName', 'userName', 'fullName', 'name', 'displayName'];

/**
 * The customer's name and mobile on an order. The backend may put them on the order itself
 * (`name`, `mobileNumber`, `customerMobile`...) or nested (`customer: { name, phone }`, `user.mobileNumber`,
 * `shippingAddress.phone`...), so this looks at the order first, then any customer-like object inside it.
 */
export function customerOf(body: unknown): { name?: string; mobile?: string } {
  const record = unwrapRecord(body);
  const queue: { node: Obj; depth: number }[] = [{ node: record, depth: 0 }];
  if (isObj(body) && body !== record) queue.push({ node: body, depth: 0 });

  let name: string | undefined;
  let mobile: string | undefined;
  while (queue.length && (!name || !mobile)) {
    const { node, depth } = queue.shift()!;
    name ??= text(pick(node, NAME_KEYS)) ?? fullNameOf(node);
    mobile ??= Object.entries(node)
      .filter(([k, v]) => MOBILE_KEY.test(k) && /\d{6,}/.test(String(text(v) ?? '').replace(/\D/g, '')))
      .map(([, v]) => text(v))[0];
    if (depth >= 3) continue;
    for (const [k, v] of Object.entries(node)) {
      // Only step into customer-ish objects, so product/variant names never pass for the customer's.
      if (isObj(v) && (CUSTOMER_KEY.test(k) || depth > 0)) queue.push({ node: v, depth: depth + 1 });
      if (Array.isArray(v) && CUSTOMER_KEY.test(k) && isObj(v[0])) queue.push({ node: v[0], depth: depth + 1 });
    }
  }
  return { name, mobile };
}

function fullNameOf(o: Obj): string | undefined {
  const full = [text(o.firstName), text(o.lastName)].filter(Boolean).join(' ');
  return full || undefined;
}

const CASHIER_KEYS = [
  'cashierName', 'cashier', 'billedByName', 'billedBy', 'soldByName', 'soldBy', 'salesPersonName', 'salesPerson',
  'staffName', 'employeeName', 'processedByName', 'processedBy', 'createdByName', 'createdBy',
];
const CASHIER_KEY = /cashier|billed.?by|sold.?by|sales.?person/i;
/** `cashierId`, `createdByUid`...: ids, never names. */
const ID_KEY = /(id|uid|ids)$/i;
/** UUIDs, numbers, and long space-less tokens mixing letters and digits (e.g. `5DpyVt4ezPq...` user ids). */
const looksLikeId = (s: string) =>
  /^[0-9a-f-]{16,}$/i.test(s) || /^\d+$/.test(s) || (/^[A-Za-z0-9_-]{16,}$/.test(s) && /\d/.test(s) && /[A-Za-z]/.test(s));

/** A person's display name from a string, or an object with `name` / `fullName` / first + last name. */
function personName(v: unknown): string | undefined {
  if (typeof v === 'string') return v.trim() && !looksLikeId(v.trim()) ? v.trim() : undefined;
  if (!isObj(v)) return undefined;
  return (
    personName(pick(v, ['name', 'fullName', 'displayName', 'cashierName', 'userName', 'username'])) ??
    fullName(v) ??
    personName(v.email)
  );
}

const fullName = (o: Obj) => [text(o.firstName), text(o.lastName)].filter(Boolean).join(' ') || undefined;

/** Who billed the order (cashier), from the order or the list row: `cashierName`, `cashier: { name }`, `billedBy`... */
export function cashierOf(...sources: unknown[]): string | undefined {
  const objs = sources.flatMap((s) => [unwrapRecord(s), isObj(s) ? s : undefined]).filter(isObj);
  for (const o of objs) {
    for (const k of CASHIER_KEYS) {
      const name = personName(o[k]);
      if (name) return name;
    }
  }
  for (const o of objs) {
    for (const [k, v] of Object.entries(o)) {
      const name = CASHIER_KEY.test(k) && !ID_KEY.test(k) ? personName(v) : undefined;
      if (name) return name;
    }
  }
  return undefined;
}

/** DELETE a record through a row action's `dataApi`. */
export function deleteRecord(dataApi: string, recordId: string) {
  return apiRequest<unknown>(resolveRecordPath(dataApi, recordId), { method: 'DELETE' });
}
