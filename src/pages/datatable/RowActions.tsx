import { ActionIcon, Button, Group, Tooltip } from '@mantine/core';
import { IconPencil, IconTrash } from '@tabler/icons-react';
import type { BlueprintAction } from '../../api/blueprint';
import {
  actionColor,
  actionIcon,
  actionLabel,
  isActionEnabled,
  isCartAction,
  isDeleteAction,
  isEditAction,
} from './actionDisplay';
import CartStepper from './CartStepper';

/** The record's cart line, for "Add to Cart" actions. */
export interface CartState {
  cartKey: string | undefined;
  quantity: number;
  onQuantityChange: (quantity: number) => void;
}

interface RowActionsProps {
  actions: BlueprintAction[];
  onAction: (action: BlueprintAction) => void;
  /** `icons`: compact icon buttons (table rows). `buttons`: labelled boxes filling the width (cards). */
  variant?: 'icons' | 'buttons';
  cart?: CartState;
  /** The row; actions its status doesn't allow (e.g. Receive on a DRAFT transfer) are shown disabled. */
  record?: Record<string, unknown>;
}

/** Faded, not boxed: a disabled icon action keeps the row's light look. */
const DISABLED_STYLE = { background: 'transparent', opacity: 0.35, cursor: 'not-allowed', transition: 'opacity 150ms ease' };
/** Disabled text actions keep their solid pill and colour, just softened. */
const DISABLED_BUTTON_STYLE = { opacity: 0.5, cursor: 'not-allowed', transition: 'opacity 150ms ease' };

/** A record's blueprint row-level actions. */
export default function RowActions({ actions, onAction, variant = 'icons', cart, record }: RowActionsProps) {
  const enabled = (a: BlueprintAction) => !record || isActionEnabled(a, record);
  // Never lets the click reach the row (which would open the record), even on a disabled action.
  const run = (a: BlueprintAction) => (event: React.MouseEvent) => {
    event.stopPropagation();
    if (enabled(a)) onAction(a);
  };
  /**
   * Only `aria-disabled`: `disabled` would stop the click reaching `run` (which keeps it off the row), and
   * Mantine's `data-disabled` look turns every button grey, losing the action's colour.
   */
  const off = (a: BlueprintAction, style: React.CSSProperties = DISABLED_STYLE) =>
    enabled(a) ? {} : { 'aria-disabled': true, style };
  /** A labelled action: a solid pill in the action's colour (blue when it has none). */
  const textButton = (a: BlueprintAction, label: string) => (
    <Button
      key={a.action}
      variant="filled"
      size="compact-sm"
      px="sm"
      radius="xl"
      color={actionColor(a) ?? 'indigo'}
      onClick={run(a)}
      {...off(a, DISABLED_BUTTON_STYLE)}
    >
      {label}
    </Button>
  );

  // "Add to Cart" actions become a quantity stepper; the others stay buttons.
  const cartActions = cart ? actions.filter(isCartAction) : [];
  const steppers = cartActions.map((a) => (
    <CartStepper
      key={a.action}
      action={a}
      cartKey={cart!.cartKey}
      quantity={cart!.quantity}
      onQuantityChange={cart!.onQuantityChange}
    />
  ));
  if (cartActions.length) actions = actions.filter((a) => !cartActions.includes(a));

  if (variant === 'buttons') {
    return (
      <Group gap={6} wrap="nowrap" justify="flex-end" w="100%">
        {steppers}
        {actions.map((a) => {
          const Icon = isDeleteAction(a)
            ? IconTrash
            : isEditAction(a)
              ? IconPencil
              : actionIcon(a);
          const label = isEditAction(a) ? 'Edit' : isDeleteAction(a) ? 'Delete' : actionLabel(a);
          return Icon ? (
            <Tooltip key={a.action} label={label} withArrow>
              <ActionIcon
                variant="subtle"
                size="md"
                radius="md"
                color={isDeleteAction(a) ? 'red' : 'indigo'}
                aria-label={label}
                onClick={run(a)}
                {...off(a)}
              >
                <Icon size={17} />
              </ActionIcon>
            </Tooltip>
          ) : (
            textButton(a, label)
          );
        })}
      </Group>
    );
  }

  return (
    <Group gap={8} wrap="nowrap" justify="flex-end">
      {steppers}
      {actions.map((a) => {
        const Icon = actionIcon(a);
        const label = actionLabel(a);
        return Icon ? (
          <Tooltip key={a.action} label={label} withArrow>
            <ActionIcon variant="subtle" color={actionColor(a)} aria-label={label} onClick={run(a)} {...off(a)}>
              <Icon size={18} />
            </ActionIcon>
          </Tooltip>
        ) : (
          textButton(a, label)
        );
      })}
    </Group>
  );
}
