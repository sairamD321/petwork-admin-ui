import { Alert, Box, Button, NavLink, Skeleton, Stack, Text } from '@mantine/core';
import {
  IconAlertCircle,
  IconBolt,
  IconBuildingStore,
  IconBuildingWarehouse,
  IconCalendarEvent,
  IconCash,
  IconCategory,
  IconChartBar,
  IconCompass,
  IconFileInvoice,
  IconFlag,
  IconLayoutDashboard,
  IconLeaf,
  IconMessages,
  IconPaw,
  IconPhoto,
  IconPuzzle,
  IconReceipt2,
  IconShieldCog,
  IconStar,
  IconStethoscope,
  IconTicket,
  IconTruckDelivery,
  IconUsers,
  type Icon,
} from '@tabler/icons-react';
import { useCallback, useEffect, useState } from 'react';
import { fetchMenu, type MenuItem } from '../api/menu';
import classes from './SideNav.module.css';

interface SideNavProps {
  activeId: string | null;
  onSelect: (item: MenuItem) => void;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: MenuItem[] };

function hasActiveDescendant(item: MenuItem, activeId: string | null): boolean {
  return !!item.children?.some((c) => c.id === activeId || hasActiveDescendant(c, activeId));
}

/**
 * Icons for the main menus, matched on the backend's icon name or the menu label. Order matters: the
 * more specific menus (stock, transfers) come before broader words like "inventory".
 */
const MENU_ICONS: { match: RegExp; Icon: Icon }[] = [
  { match: /home|dashboard/i, Icon: IconLayoutDashboard },
  { match: /stock|warehouse/i, Icon: IconBuildingWarehouse },
  { match: /transfer|shipment|dispatch/i, Icon: IconTruckDelivery },
  { match: /catalog|product|inventory/i, Icon: IconCategory },
  { match: /order|sale/i, Icon: IconReceipt2 },
  { match: /discount|offer|coupon|promo|deal/i, Icon: IconTicket },
  { match: /admin|setting|config|role|permission/i, Icon: IconShieldCog },
  { match: /customer|user|member|staff/i, Icon: IconUsers },
  { match: /report|analytic|insight/i, Icon: IconChartBar },
  { match: /invoice|bill/i, Icon: IconFileInvoice },
  { match: /payment|finance|account/i, Icon: IconCash },
  { match: /store|shop|outlet|branch/i, Icon: IconBuildingStore },
  { match: /pet/i, Icon: IconPaw },
  { match: /vet|clinic|health/i, Icon: IconStethoscope },
  { match: /appointment|booking|schedule|calendar/i, Icon: IconCalendarEvent },
  { match: /message|chat|support|ticket/i, Icon: IconMessages },
  { match: /media|banner|image|gallery/i, Icon: IconPhoto },
];

/** Distinct icons for menus that match nothing above (or whose match is already taken). */
const SPARE_ICONS: Icon[] = [IconCompass, IconPuzzle, IconBolt, IconLeaf, IconStar, IconFlag];

/**
 * One icon per main menu, never the same one twice: each menu takes its matching icon if no earlier
 * menu has it, else the first unused spare.
 */
function assignMenuIcons(items: MenuItem[]): Map<string, Icon> {
  const used = new Set<Icon>();
  const out = new Map<string, Icon>();
  for (const item of items) {
    const matched = MENU_ICONS.find(
      ({ match, Icon }) => !used.has(Icon) && (match.test(item.icon ?? '') || match.test(item.label)),
    )?.Icon;
    const all = [...MENU_ICONS.map((m) => m.Icon), ...SPARE_ICONS];
    // Spares first, then any unmatched keyword icon; past that (very long menus) repeats can't be avoided.
    const Icon = matched ?? [...SPARE_ICONS, ...all].find((i) => !used.has(i)) ?? IconCompass;
    used.add(Icon);
    out.set(item.id, Icon);
  }
  return out;
}

function menuIcon(Icon: Icon) {
  return (
    <Box className={classes.iconTile}>
      <Icon size={18} stroke={1.8} />
    </Box>
  );
}

/** Mantine NavLink parts styled by SideNav.module.css. */
const linkClasses = {
  root: classes.root,
  label: classes.label,
  chevron: classes.chevron,
  children: classes.children,
};

function MenuEntry({
  item,
  activeId,
  onSelect,
  depth = 0,
  Icon,
}: { item: MenuItem; depth?: number; Icon?: Icon } & SideNavProps) {
  const children = item.children ?? [];
  // Only top-level menus get an icon; sub-menu links stay text-only.
  const icon = depth === 0 && Icon ? menuIcon(Icon) : undefined;

  if (children.length > 0) {
    return (
      <NavLink
        label={item.label}
        leftSection={icon}
        classNames={linkClasses}
        childrenOffset={0}
        defaultOpened={hasActiveDescendant(item, activeId)}
        mod={{ 'has-active': hasActiveDescendant(item, activeId) }}
      >
        {children.map((child) => (
          <MenuEntry key={child.id} item={child} activeId={activeId} onSelect={onSelect} depth={depth + 1} />
        ))}
      </NavLink>
    );
  }

  return (
    <NavLink
      label={item.label}
      leftSection={icon}
      classNames={linkClasses}
      active={item.id === activeId}
      onClick={() => onSelect(item)}
    />
  );
}

export default function SideNav({ activeId, onSelect }: SideNavProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  const load = useCallback(() => {
    fetchMenu()
      .then((items) => setState({ status: 'ready', items }))
      .catch((err: unknown) =>
        setState({
          status: 'error',
          message: err instanceof Error ? err.message : 'Could not load the menu.',
        }),
      );
  }, []);

  useEffect(load, [load]);

  if (state.status === 'loading') {
    return (
      <Stack gap="xs">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} height={36} radius="sm" />
        ))}
      </Stack>
    );
  }

  if (state.status === 'error') {
    return (
      <Alert color="red" icon={<IconAlertCircle size={18} />} title="Menu unavailable">
        <Text size="sm" mb="sm">
          {state.message}
        </Text>
        <Button size="xs" variant="light" color="red" 
          onClick={() => {
            setState({ status: 'loading' });
            load();
          }}
        >
          Try again
        </Button>
      </Alert>
    );
  }

  if (state.items.length === 0) {
    return (
      <Text size="sm" c="dimmed" ta="center" mt="md">
        No menu items available.
      </Text>
    );
  }

  const icons = assignMenuIcons(state.items);
  return (
    <nav className={classes.nav} aria-label="Main menu">
      {state.items.map((item) => (
        <MenuEntry key={item.id} item={item} activeId={activeId} onSelect={onSelect} Icon={icons.get(item.id)} />
      ))}
    </nav>
  );
}
