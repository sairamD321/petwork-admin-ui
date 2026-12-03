import { SimpleGrid } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import { createElement } from 'react';
import type { QuickAction } from '../../api/dashboard';
import { dashboardIcon } from './dashboardIcons';
import classes from './Dashboard.module.css';

interface QuickActionsCardProps {
  actions: QuickAction[];
  onAction: (action: QuickAction) => void;
}

/** Shortcuts to the screens used most from here: New Bill, Receive Stock, Add Product... */
export default function QuickActionsCard({ actions, onAction }: QuickActionsCardProps) {
  return (
    <SimpleGrid cols={{ base: 1, xs: 2, md: Math.min(actions.length, 5) }} spacing="sm">
      {actions.map((a) => (
        <button key={a.action} type="button" className={classes.action} onClick={() => onAction(a)}>
          <span className={classes.iconTile}>{createElement(dashboardIcon(a.iconName), { size: 20, stroke: 1.8 })}</span>
          <span style={{ flex: 1, minWidth: 0 }}>{a.displayName}</span>
          <IconChevronRight size={16} color="var(--mantine-color-gray-5)" />
        </button>
      ))}
    </SimpleGrid>
  );
}
