import { Group, Text, Tooltip, UnstyledButton } from '@mantine/core';
import { IconAlertCircle, IconChevronRight, IconInfoCircle } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import classes from './Dashboard.module.css';

interface WidgetCardProps {
  title?: string;
  toolTip?: string;
  /** Shows a "View all" link in the header. */
  onViewAll?: () => void;
  children: ReactNode;
}

/** The frame every chart and table sits in: title, help tooltip, "View all". */
export function WidgetCard({ title, toolTip, onViewAll, children }: WidgetCardProps) {
  return (
    <div className={classes.card}>
      {(title || onViewAll) && (
        <Group justify="space-between" wrap="nowrap" mb="sm" gap="xs">
          <Group gap={6} wrap="nowrap" style={{ minWidth: 0 }}>
            <Text className={classes.cardTitle} truncate>
              {title}
            </Text>
            {toolTip && <InfoTip text={toolTip} />}
          </Group>
          {onViewAll && <ViewAllLink onClick={onViewAll} />}
        </Group>
      )}
      {children}
    </div>
  );
}

export function InfoTip({ text }: { text: string }) {
  return (
    <Tooltip label={text} multiline maw={260} withArrow events={{ hover: true, focus: true, touch: true }}>
      <IconInfoCircle size={15} color="var(--mantine-color-gray-5)" style={{ flexShrink: 0 }} tabIndex={0} aria-label={text} />
    </Tooltip>
  );
}

export function ViewAllLink({ onClick }: { onClick: () => void }) {
  return (
    <UnstyledButton className={classes.viewAll} onClick={onClick}>
      View all
      <IconChevronRight size={14} />
    </UnstyledButton>
  );
}

/** Nothing to show yet (e.g. "No paid bills yet today"). */
export function EmptyState({ message, icon }: { message: string; icon?: ReactNode }) {
  return (
    <div className={classes.empty}>
      {icon}
      <Text size="sm" c="dimmed">
        {message}
      </Text>
    </div>
  );
}

/** A widget whose data failed to load; the rest of the dashboard keeps working. */
export function WidgetError({ message }: { message: string }) {
  return (
    <div className={classes.empty}>
      <IconAlertCircle size={22} color="var(--mantine-color-red-5)" />
      <Text size="sm" c="red.7">
        {message}
      </Text>
    </div>
  );
}
