import { ActionIcon, Group, Loader, Menu, Stack, Text } from '@mantine/core';
import { IconLogout, IconUserCircle } from '@tabler/icons-react';
import { useState } from 'react';
import { fetchProfile, type Profile } from '../api/profile';
import { getSession } from '../api/session';

const FIELDS: { key: keyof Profile; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'role', label: 'Role' },
  { key: 'location', label: 'Location' },
];

/** Header profile icon: opens the signed-in user's details (from GET /users/api/me) and the logout option. */
export default function ProfileMenu({ onLogout }: { onLogout: () => void }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Fetched each time the menu opens, so it always shows the current record.
  function load() {
    setLoading(true);
    setError(null);
    fetchProfile()
      .then(setProfile)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load your profile.'))
      .finally(() => setLoading(false));
  }

  const shown: Profile = profile ?? { email: getSession()?.email };

  return (
    <Menu position="bottom-end" width={280} shadow="md" withinPortal onOpen={load}>
      <Menu.Target>
        <ActionIcon variant="default" size="lg" radius="xl" aria-label="Profile">
          <IconUserCircle size={20} />
        </ActionIcon>
      </Menu.Target>

      <Menu.Dropdown>
        <Stack gap={8} p="sm">
          {FIELDS.map(({ key, label }) => (
            <div key={key}>
              <Text size="xs" c="dimmed">
                {label}
              </Text>
              <Text size="sm" fw={500} style={{ wordBreak: 'break-word' }}>
                {shown[key] ?? (loading ? '…' : '—')}
              </Text>
            </div>
          ))}
          {loading && (
            <Group justify="center">
              <Loader size="xs" />
            </Group>
          )}
          {error && (
            <Text size="xs" c="red">
              {error}
            </Text>
          )}
        </Stack>
        <Menu.Divider />
        <Menu.Item color="red" leftSection={<IconLogout size={16} />} onClick={onLogout}>
          Logout
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
