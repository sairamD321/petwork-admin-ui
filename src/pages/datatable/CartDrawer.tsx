import { ActionIcon, Alert, Box, Button, Group, Modal, Stack, Text, ThemeIcon, Tooltip } from '@mantine/core';
import {
  IconAlertCircle,
  IconArrowLeft,
  IconArrowRight,
  IconCircleCheck,
  IconPrinter,
  IconShoppingBagCheck,
} from '@tabler/icons-react';
import { useCallback, useState } from 'react';
import type { BlueprintAction } from '../../api/blueprint';
import { notifyCartChanged } from '../../api/cartEvents';
import { checkoutStoreCart, orderKeysOf, orderNumberOf, upiQrOf, type PaymentMode, type UpiQr } from '../../api/records';
import { BillCard, CartEmpty, CartError, CartSkeleton, ItemsCard, TotalBar } from './CartParts';
import classes from './Checkout.module.css';
import CheckoutView from './CheckoutView';
import UpiPayment from './UpiPayment';
import type { Customer } from './customer';
import { currency, summarizeCart } from './cartSummary';
import { placedBillOf, printBill, type BillDetails } from './billDetails';
import type { CartController } from './useCart';

interface CartDrawerProps {
  opened: boolean;
  onClose: () => void;
  cart: CartController;
  /** Endpoint for quantity changes made here; the add action's `createApi`, else the cart's own endpoint. */
  updateAction: BlueprintAction | undefined;
  /** Variant id -> picture, used when the cart response has no image for a line. */
  fallbackImages?: Record<string, string>;
  /** Variant id -> the product card's title, so cart lines and the invoice use the same full name. */
  productTitles?: Record<string, string>;
  /** An order was placed, paid or cancelled: the page's list should show what the backend now has. */
  onOrderChanged?: () => void;
}

type Step = 'cart' | 'checkout' | 'pay' | 'placed';

/** What the "Order placed" screen shows; kept because the cart empties right after. */
interface PlacedOrder {
  orderNumber?: string;
  name: string;
  total: number;
  /** The receipt, read off the checkout reply like a Walk-in Orders bill. */
  receipt: BillDetails;
  paymentMode: PaymentMode;
  /** ONLINE orders: the UPI QR the customer scans (shown on the "Scan to pay" step). */
  upiQr?: UpiQr;
  /** Ids / numbers to fetch the order by, to watch its payment status. */
  orderKeys: string[];
}

/**
 * "My Cart": the saved cart's items with − qty + steppers, the bill, and a Checkout bar.
 * Checkout opens a second screen in the same panel: customer name and mobile, the cart again, payment mode,
 * and Place order, which POSTs the cart to the checkout API and shows an "Order placed" screen.
 */
export default function CartDrawer({
  opened,
  onClose,
  cart,
  updateAction,
  fallbackImages,
  productTitles,
  onOrderChanged,
}: CartDrawerProps) {
  const [step, setStep] = useState<Step>('cart');
  const [customer, setCustomer] = useState<Customer | null>(null);
  // Set when Print is pressed with missing details, so every empty field shows its error.
  const [triedPlace, setTriedPlace] = useState(false);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CASH');
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);
  const summary = summarizeCart(cart, productTitles);
  const { load } = cart;
  const hasItems = summary.saved !== null && summary.lines.length > 0;
  /** The cart and checkout screens (not the payment / order placed screens after it). */
  const inCart = step === 'cart' || step === 'checkout';

  /** The order changed on the server: reload the cart (cards, count, this panel) and the page's list. */
  const orderChanged = useCallback(() => {
    notifyCartChanged();
    onOrderChanged?.();
  }, [onOrderChanged]);

  // Paid: the QR screen closes and the "Order placed" screen (with Print receipt) takes its place.
  const closePayment = useCallback(() => {
    setStep('placed');
    orderChanged();
  }, [orderChanged]);
  // Payment cancelled: close the cart, and reload whatever the backend now has.
  const paymentCancelled = useCallback(() => {
    orderChanged();
    onClose();
  }, [onClose, orderChanged]);

  function goToCheckout() {
    setStep('checkout');
    setTriedPlace(false);
    setPlaceError(null);
    cart.reload(); // fresh prices and quantities from the cart API for the checkout screen
  }

  async function placeOrder() {
    if (!customer) {
      setTriedPlace(true);
      return;
    }
    const cartId = load.status === 'ready' ? load.cart.cartId : undefined;
    if (!cartId) {
      setPlaceError("The cart has no id, so the order can't be placed. Close the cart and try again.");
      return;
    }
    setPlacing(true);
    setPlaceError(null);
    try {
      const reply = await checkoutStoreCart({ cartId, name: customer.name, mobileNumber: customer.mobile, paymentMode });
      setPlaced({
        orderNumber: orderNumberOf(reply),
        name: customer.name,
        total: summary.grandTotal,
        receipt: placedBillOf(reply, { summary, customer, paymentMode }),
        paymentMode,
        upiQr: paymentMode === 'ONLINE' ? upiQrOf(reply) : undefined,
        orderKeys: orderKeysOf(reply),
      });
      // ONLINE: the customer scans the QR first; CASH (or no QR sent back) goes straight to "Order placed".
      setStep(paymentMode === 'ONLINE' && upiQrOf(reply) ? 'pay' : 'placed');
      // The cart is now empty on the server (and stock / orders changed): the cart and the list catch up.
      orderChanged();
    } catch (err) {
      setPlaceError(err instanceof Error ? err.message : 'Could not place the order.');
    } finally {
      setPlacing(false);
    }
  }

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      // The next time the cart opens, it starts on the cart again.
      onExitTransitionEnd={() => setStep('cart')}
      // A popup in the middle of the screen.
      centered
      // Wider while the customer scans the payment QR, so the code is big and easy to read.
      size={step === 'pay' ? 840 : 792}
      radius="md"
      padding={0}
      withCloseButton={false}
      // Header and footer stay put; only the middle scrolls.
      styles={{
        content: { display: 'flex', flexDirection: 'column', maxHeight: '90dvh', overflow: 'hidden' },
        body: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' },
      }}
    >
      {/* Header */}
      <Group gap="sm" px="md" py="md" style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
        <ActionIcon
          variant="subtle"
          color="dark"
          size="lg"
          aria-label={step === 'checkout' ? 'Back to cart' : 'Close cart'}
          disabled={placing}
          onClick={step === 'checkout' ? () => setStep('cart') : onClose}
        >
          <IconArrowLeft size={22} />
        </ActionIcon>
        <Text fw={700} size="lg">
          {step === 'checkout' ? 'Checkout' : step === 'pay' ? 'Scan to pay' : step === 'placed' ? 'Order placed' : 'My Cart'}
        </Text>
      </Group>

      {/* Body; key: each step slides in and starts scrolled to the top. */}
      <Box key={step} p="md" bg="var(--mantine-color-gray-0)" className={classes.step} style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {step === 'placed' && placed && <OrderPlaced order={placed} onDone={onClose} />}
        {step === 'pay' && placed?.upiQr && (
          <UpiPayment
            qr={placed.upiQr}
            total={placed.total}
            orderNumber={placed.orderNumber}
            orderKeys={placed.orderKeys}
            onPaid={closePayment}
            onCancelled={paymentCancelled}
          />
        )}
        {inCart && (load.status === 'loading' || load.status === 'idle') && <CartSkeleton />}
        {inCart && load.status === 'error' && <CartError message={load.message} onRetry={cart.reload} />}
        {inCart && summary.saved && !hasItems && <CartEmpty />}
        {inCart && hasItems &&
          (step === 'checkout' ? (
            <CheckoutView
              summary={summary}
              cart={cart}
              updateAction={updateAction}
              fallbackImages={fallbackImages}
              onCustomerChange={setCustomer}
              showCustomerErrors={triedPlace}
              paymentMode={paymentMode}
              onPaymentModeChange={setPaymentMode}
            />
          ) : (
            <Stack gap="md">
              <ItemsCard summary={summary} cart={cart} updateAction={updateAction} fallbackImages={fallbackImages} />
              <BillCard summary={summary} />
            </Stack>
          ))}
      </Box>

      {step === 'checkout' && placeError && (
        <Alert
          color="red"
          variant="light"
          radius={0}
          icon={<IconAlertCircle size={18} />}
          title="Couldn't place the order"
          withCloseButton
          onClose={() => setPlaceError(null)}
        >
          {placeError}
        </Alert>
      )}

      {/* Footer: total plus Checkout, or Place order on the checkout screen. */}
      {hasItems && inCart && (
        <TotalBar total={summary.grandTotal}>
          {step === 'checkout' ? (
            <Tooltip label="Enter the customer's name and mobile number first" disabled={customer !== null} withArrow>
              <Button
                variant="white"
                color="indigo.7"
                leftSection={<IconShoppingBagCheck size={18} />}
                radius="md"
                loading={placing}
                // data-disabled (not disabled): keeps the tooltip working while details are missing.
                data-disabled={customer === null || undefined}
                onClick={() => void placeOrder()}
              >
                Place order
              </Button>
            </Tooltip>
          ) : (
            <Button
              variant="white"
              color="indigo.7"
              rightSection={<IconArrowRight size={18} />}
              radius="md"
              onClick={goToCheckout}
            >
              Checkout
            </Button>
          )}
        </TotalBar>
      )}
    </Modal>
  );
}

/** Shown after Place order succeeds: a tick, the order number when the backend sends one, and Done. */
function OrderPlaced({ order, onDone }: { order: PlacedOrder; onDone: () => void }) {
  return (
    <Stack align="center" gap="sm" py="xl" ta="center">
      <ThemeIcon size={72} radius={72} variant="light" color="green">
        <IconCircleCheck size={44} />
      </ThemeIcon>
      <Text fw={700} size="xl">
        Order placed
      </Text>
      {order.orderNumber && (
        <Text size="sm" c="dimmed">
          Order no. <b>{order.orderNumber}</b>
        </Text>
      )}
      <Text size="sm" c="dimmed">
        {currency(order.total)} for {order.name}, {order.paymentMode === 'ONLINE' ? 'paid online (UPI)' : 'paid in cash'}.
      </Text>
      <Stack gap="xs" mt="md" w={200}>
        <Button color="indigo" radius="md" onClick={onDone}>
          Done
        </Button>
        <Button
          variant="light"
          color="indigo"
          radius="md"
          leftSection={<IconPrinter size={18} />}
          onClick={() => printBill(order.receipt)}
        >
          Print receipt
        </Button>
      </Stack>
    </Stack>
  );
}
