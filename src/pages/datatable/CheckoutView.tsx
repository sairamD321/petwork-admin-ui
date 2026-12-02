import { Group, Paper, SimpleGrid, Stack, Text, TextInput, ThemeIcon } from '@mantine/core';
import { IconCash, IconCreditCard, IconPhone, IconQrcode, IconUser } from '@tabler/icons-react';
import { useEffect, useState, type ReactNode } from 'react';
import type { BlueprintAction } from '../../api/blueprint';
import type { PaymentMode } from '../../api/records';
import { BillCard, ItemsCard } from './CartParts';
import classes from './Checkout.module.css';
import type { CartSummary } from './cartSummary';
import { validateCustomer, type Customer } from './customer';
import type { CartController } from './useCart';

interface CheckoutViewProps {
  summary: CartSummary;
  cart: CartController;
  updateAction: BlueprintAction | undefined;
  fallbackImages?: Record<string, string>;
  /** Told whenever the customer changes: their details once name and mobile are valid, else null. */
  onCustomerChange: (customer: Customer | null) => void;
  /** Show every missing/invalid customer field (set after a print attempt). */
  showCustomerErrors: boolean;
  paymentMode: PaymentMode;
  onPaymentModeChange: (mode: PaymentMode) => void;
}

/** Checkout: customer name and mobile, the cart (same as the cart screen), and the payment mode. */
export default function CheckoutView({
  summary,
  cart,
  updateAction,
  fallbackImages,
  onCustomerChange,
  showCustomerErrors,
  paymentMode,
  onPaymentModeChange,
}: CheckoutViewProps) {
  return (
    <Stack gap="md">
      <CustomerSection onCustomerChange={onCustomerChange} showErrors={showCustomerErrors} />
      <ItemsCard summary={summary} cart={cart} updateAction={updateAction} fallbackImages={fallbackImages} title="Order items" />
      <BillCard summary={summary} />
      <PaymentSection value={paymentMode} onChange={onPaymentModeChange} />
    </Stack>
  );
}

function SectionHeader({ icon, title, subtitle, right }: { icon: ReactNode; title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <Group gap="sm" mb="md" wrap="nowrap" justify="space-between">
      <Group gap="sm" wrap="nowrap">
        <ThemeIcon size={44} radius="md" variant="light" color="indigo">
          {icon}
        </ThemeIcon>
        <div>
          <Text fw={700}>{title}</Text>
          {subtitle && (
            <Text size="sm" c="dimmed">
              {subtitle}
            </Text>
          )}
        </div>
      </Group>
      {right}
    </Group>
  );
}

/** A selectable card with a round radio mark (payment mode). */
function ChoiceCard({ active, onSelect, children, extra }: {
  active: boolean;
  onSelect: () => void;
  children: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <div
      role="radio"
      aria-checked={active}
      tabIndex={0}
      className={classes.option}
      data-active={active || undefined}
      style={{ cursor: 'pointer' }}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
    >
      <span className={classes.mark} aria-hidden />
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
      {extra}
    </div>
  );
}

// ---------- Customer ----------

/**
 * The customer's name and mobile number (both required). Errors show once a field is left, or once
 * someone tries to print; the parent hears the customer only while both are valid.
 */
function CustomerSection({
  onCustomerChange,
  showErrors,
}: {
  onCustomerChange: (customer: Customer | null) => void;
  showErrors: boolean;
}) {
  const [customer, setCustomer] = useState<Customer>({ name: '', mobile: '' });
  const [touched, setTouched] = useState<Partial<Record<keyof Customer, boolean>>>({});
  const errors = validateCustomer(customer);
  const valid = Object.keys(errors).length === 0;

  useEffect(() => {
    onCustomerChange(valid ? { name: customer.name.trim(), mobile: customer.mobile } : null);
  }, [valid, customer.name, customer.mobile, onCustomerChange]);

  const errorOf = (key: keyof Customer) => ((touched[key] || showErrors) && errors[key]) || undefined;

  return (
    <Paper radius="lg" p="md" withBorder>
      <SectionHeader icon={<IconUser size={24} />} title="Customer details" subtitle="Printed on the receipt" />
      <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
        <TextInput
          label="Customer name"
          placeholder="e.g. Ravi Kumar"
          withAsterisk
          autoComplete="off"
          maxLength={60}
          leftSection={<IconUser size={16} />}
          value={customer.name}
          error={errorOf('name')}
          onChange={(e) => {
            const name = e.currentTarget.value;
            setCustomer((c) => ({ ...c, name }));
          }}
          onBlur={() => setTouched((t) => ({ ...t, name: true }))}
        />
        <TextInput
          label="Mobile number"
          placeholder="10-digit number"
          withAsterisk
          type="tel"
          inputMode="numeric"
          autoComplete="off"
          leftSection={<IconPhone size={16} />}
          value={customer.mobile}
          error={errorOf('mobile')}
          // Digits only, at most 10: spaces are dropped, and so is a pasted "+91" / "0" prefix.
          onChange={(e) => {
            const digits = e.currentTarget.value.replace(/\D/g, '');
            const mobile = (digits.length > 10 ? digits.replace(/^(91|0)/, '') : digits).slice(0, 10);
            setCustomer((c) => ({ ...c, mobile }));
          }}
          onBlur={() => setTouched((t) => ({ ...t, mobile: true }))}
        />
      </SimpleGrid>
    </Paper>
  );
}

// ---------- Payment mode ----------

const PAYMENT_MODES: { mode: PaymentMode; label: string; hint: string; color: string; icon: ReactNode }[] = [
  { mode: 'CASH', label: 'CASH', hint: 'Paid in cash at the counter', color: 'green', icon: <IconCash size={18} /> },
  {
    mode: 'ONLINE',
    label: 'ONLINE',
    hint: 'Customer scans a UPI QR, shown after placing the order',
    color: 'indigo',
    icon: <IconQrcode size={18} />,
  },
];

/** How the customer pays: cash at the counter, or online by scanning a UPI QR. */
function PaymentSection({ value, onChange }: { value: PaymentMode; onChange: (mode: PaymentMode) => void }) {
  return (
    <Paper radius="lg" p="md" withBorder>
      <SectionHeader icon={<IconCreditCard size={24} />} title="Payment mode" subtitle="How the customer will pay" />
      <Stack gap="sm" role="radiogroup" aria-label="Payment mode">
        {PAYMENT_MODES.map((m) => (
          <ChoiceCard key={m.mode} active={value === m.mode} onSelect={() => onChange(m.mode)}>
            <Group gap="sm" wrap="nowrap">
              <ThemeIcon size={32} radius="md" variant="light" color={m.color}>
                {m.icon}
              </ThemeIcon>
              <div>
                <Text size="sm" fw={600}>
                  {m.label}
                </Text>
                <Text size="xs" c="dimmed">
                  {m.hint}
                </Text>
              </div>
            </Group>
          </ChoiceCard>
        ))}
      </Stack>
    </Paper>
  );
}
