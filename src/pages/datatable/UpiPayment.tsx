import { Anchor, Box, Button, Group, Loader, Modal, Paper, RingProgress, Stack, Text, ThemeIcon, Tooltip } from '@mantine/core';
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconCircleCheckFilled,
  IconCircleX,
  IconClockHour4,
  IconMaximize,
  IconQrcode,
  IconX,
} from '@tabler/icons-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { cancelOrderPayment, fetchOrderPaymentStatus, isPaidStatus, type UpiQr } from '../../api/records';
import { currency } from './cartSummary';

interface UpiPaymentProps {
  qr: UpiQr;
  /** Shown as the amount when the QR doesn't carry one. */
  total: number;
  orderNumber?: string;
  /** Ids / numbers the order can be fetched by, to watch its payment status. */
  orderKeys: string[];
  /** The payment came through (or the store admin marked it paid): close this screen. */
  onPaid: () => void;
  /** The payment was cancelled and the admin pressed Close. */
  onCancelled: () => void;
}

/** How often the order's payment status is checked while the QR is up. */
const POLL_MS = 5000;
/** Keep checking this long after the QR expires, for a payment made in its last seconds. */
const GRACE_MS = 60_000;
/** How long the "Payment received" tick shows before this screen closes. */
const SUCCESS_MS = 1600;

/**
 * Where the QR sits in Razorpay's QR poster (logo, banner, QR, UPI app logos, business name), as
 * fractions of the poster's width and height, with a little white margin around the code. Measured from
 * Razorpay's portrait template; only applied to images with that shape.
 */
const POSTER_CROP = { x: 0.1917, y: 0.3905, w: 0.6171, h: 0.2497 };
const isPoster = (ratio: number) => ratio > 0.3 && ratio < 0.55;

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Just the QR code from the payment image, filling a square: Razorpay's portrait poster is cropped to
 * its code; any other image (e.g. a plain QR) is shown whole.
 */
function QrImage({ src, dimmed, onError }: { src: string; dimmed?: boolean; onError: () => void }) {
  const [ratio, setRatio] = useState<number | null>(null);
  const crop = ratio !== null && isPoster(ratio);
  const c = POSTER_CROP;
  const style: CSSProperties = crop
    ? {
        position: 'absolute',
        maxWidth: 'none',
        width: `${100 / c.w}%`,
        height: `${100 / c.h}%`,
        left: `${(-c.x / c.w) * 100}%`,
        top: `${(-c.y / c.h) * 100}%`,
      }
    : { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' };

  return (
    <Box pos="relative" w="100%" h="100%" style={{ overflow: 'hidden' }}>
      {ratio === null && (
        <Group justify="center" align="center" pos="absolute" inset={0}>
          <Loader size="sm" />
        </Group>
      )}
      <img
        src={src}
        alt="UPI payment QR code"
        onLoad={(e) => setRatio(e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight))}
        onError={onError}
        style={{
          ...style,
          display: 'block',
          // Hidden until its shape is known, so the full poster never flashes before the crop.
          visibility: ratio === null ? 'hidden' : 'visible',
          opacity: dimmed ? 0.12 : 1,
          filter: dimmed ? 'grayscale(1) blur(2px)' : undefined,
          transition: 'opacity 300ms ease, filter 300ms ease',
        }}
      />
    </Box>
  );
}

/**
 * "Scan to pay": the UPI QR from the checkout reply (cropped to the code), the amount and a countdown.
 * The order's payment status is checked every few seconds; once it's paid, a tick shows and this
 * screen closes by itself. "Mark as paid" stays as a fallback if the status can't be checked.
 */
export default function UpiPayment({ qr, total, orderNumber, orderKeys, onPaid, onCancelled }: UpiPaymentProps) {
  const [now, setNow] = useState(() => Date.now());
  const [imageFailed, setImageFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [paid, setPaid] = useState(false);
  // Cancel payment: 'ask' shows the Yes/No confirm; 'done' once the backend has cancelled it.
  const [cancel, setCancel] = useState<'idle' | 'ask' | 'sending' | 'done'>('idle');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const cancelled = cancel === 'done';
  const [checkState, setCheckState] = useState<'ok' | 'retrying' | 'unavailable'>('ok');
  const autoCheck = orderKeys.length > 0 && checkState !== 'unavailable';
  // The full time the QR had when shown, for the countdown ring.
  const [span] = useState(() => (qr.expiresAt ? Math.max(1, qr.expiresAt - Date.now()) : 1));

  useEffect(() => {
    if (!qr.expiresAt || paid || cancelled) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [qr.expiresAt, paid, cancelled]);

  // Watch the order's payment status until it's paid (or a minute after the QR expires).
  // One request per check: keys the backend rejects are dropped, and once a key works only it is used.
  // If no key works, checking stops for good (the admin can still use "Mark as paid").
  useEffect(() => {
    if (!orderKeys.length || paid || cancelled) return;
    let keys = orderKeys;
    let stopped = false;
    let timer: number | undefined;
    const next = () => {
      if (!stopped) timer = window.setTimeout(check, POLL_MS);
    };
    const check = async () => {
      if (stopped || (qr.expiresAt && Date.now() > qr.expiresAt + GRACE_MS)) return;
      // No requests while the tab is in the background.
      if (document.hidden) return next();
      try {
        const result = await fetchOrderPaymentStatus(keys);
        if (stopped) return;
        if (result.key) {
          keys = [result.key];
          setCheckState('ok');
          if (isPaidStatus(result.status)) return setPaid(true);
        } else {
          keys = keys.filter((k) => !result.badKeys.includes(k));
          if (!keys.length) return setCheckState('unavailable');
        }
      } catch {
        if (stopped) return;
        setCheckState('retrying');
      }
      next();
    };
    timer = window.setTimeout(check, POLL_MS);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [orderKeys, qr.expiresAt, paid, cancelled]);

  // Paid: show the tick for a moment, then close this screen.
  useEffect(() => {
    if (!paid) return;
    const id = window.setTimeout(onPaid, SUCCESS_MS);
    return () => window.clearTimeout(id);
  }, [paid, onPaid]);

  const left = qr.expiresAt ? qr.expiresAt - now : undefined;
  const expired = !paid && left !== undefined && left <= 0;
  const urgent = left !== undefined && left <= 30_000;
  const amount = qr.amount ?? total;
  const canZoom = !expired && !paid && !cancelled && !imageFailed;

  async function cancelPayment() {
    if (!orderNumber) return;
    setCancel('sending');
    setCancelError(null);
    try {
      await cancelOrderPayment(orderNumber);
      setZoomed(false);
      setCancel('done');
    } catch (err) {
      setCancel('ask');
      setCancelError(err instanceof Error ? err.message : 'Could not cancel the payment.');
    }
  }

  if (cancelled) {
    return (
      <Stack align="center" gap="sm" py="xl" ta="center">
        <ThemeIcon size={72} radius={72} variant="light" color="red">
          <IconCircleX size={44} />
        </ThemeIcon>
        <Text fw={700} size="xl">
          Payment cancelled
        </Text>
        <Text size="sm" c="dimmed">
          The UPI payment{orderNumber ? (
            <>
              {' '}
              for order <b>{orderNumber}</b>
            </>
          ) : null}{' '}
          was cancelled.
        </Text>
        <Button color="indigo" radius="md" mt="md" w={200} onClick={onCancelled}>
          Close
        </Button>
      </Stack>
    );
  }

  return (
    <Stack align="center" gap="md" py="sm">
      <Stack gap={2} align="center" ta="center">
        <Text fw={700} size="xl">
          {paid ? 'Payment received' : 'Scan to pay'}
        </Text>
        <Text size="sm" c="dimmed">
          {paid ? 'Thank you! Closing…' : 'Ask the customer to scan with any UPI app'}
          {orderNumber ? (
            <>
              {' '}
              · Order <b>{orderNumber}</b>
            </>
          ) : null}
        </Text>
      </Stack>

      <Paper
        radius="lg"
        p="md"
        withBorder
        shadow="sm"
        w="100%"
        maw={480}
        style={{
          borderColor: paid
            ? 'var(--mantine-color-teal-4)'
            : expired
              ? 'var(--mantine-color-red-3)'
              : 'var(--mantine-color-indigo-2)',
          transition: 'border-color 300ms ease',
        }}
      >
        {/* The QR on white, with a quiet zone around it so phones pick it up easily. */}
        <Box
          pos="relative"
          mx="auto"
          w="100%"
          p={16}
          style={{
            aspectRatio: '1',
            maxWidth: 'min(100%, calc(100vh - 330px))',
            minWidth: 'min(100%, 280px)',
            borderRadius: 12,
            background: '#fff',
            border: '1px solid var(--mantine-color-gray-2)',
            cursor: canZoom ? 'zoom-in' : undefined,
          }}
          onClick={() => canZoom && setZoomed(true)}
        >
          {imageFailed ? (
            <Stack align="center" justify="center" h="100%" gap="xs" p="md" ta="center">
              <ThemeIcon size={48} radius="xl" variant="light" color="gray">
                <IconQrcode size={28} />
              </ThemeIcon>
              <Text size="sm" c="dimmed">
                The QR image couldn't be loaded.
              </Text>
            </Stack>
          ) : (
            <QrImage src={qr.imageUrl} dimmed={expired || paid} onError={() => setImageFailed(true)} />
          )}

          {paid && (
            <Stack align="center" justify="center" gap={6} pos="absolute" inset={0} ta="center">
              <IconCircleCheckFilled size={88} color="var(--mantine-color-teal-6)" />
              <Text fw={800} fz="lg" c="teal.7">
                Paid {currency(amount)}
              </Text>
            </Stack>
          )}
          {expired && (
            <Stack align="center" justify="center" gap={6} pos="absolute" inset={0} ta="center">
              <ThemeIcon size={44} radius="xl" color="red" variant="light">
                <IconAlertTriangle size={24} />
              </ThemeIcon>
              <Text fw={700} c="red.7">
                QR expired
              </Text>
            </Stack>
          )}
        </Box>

        <Group justify="space-between" mt="md" wrap="nowrap">
          <div>
            <Text size="xs" fw={700} tt="uppercase" c="dimmed" style={{ letterSpacing: '0.08em' }}>
              Amount
            </Text>
            <Text fw={800} fz={24} c="indigo.7" lh={1.2}>
              {currency(amount)}
            </Text>
          </div>
          {left !== undefined && !paid && (
            <Group gap={6} wrap="nowrap">
              <RingProgress
                size={46}
                thickness={4}
                roundCaps
                sections={[{ value: expired ? 0 : Math.min(100, (left / span) * 100), color: urgent ? 'red' : 'indigo' }]}
                label={
                  <Group justify="center">
                    <IconClockHour4 size={16} color={`var(--mantine-color-${urgent ? 'red' : 'indigo'}-6)`} />
                  </Group>
                }
              />
              <div>
                <Text size="xs" c="dimmed">
                  {expired ? 'Expired' : 'Expires in'}
                </Text>
                <Text fw={700} c={urgent ? 'red.7' : undefined} style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {mmss(left)}
                </Text>
              </div>
            </Group>
          )}
        </Group>
      </Paper>

      {/* Cancel payment: small, under the QR, with a Yes/No confirm so it isn't hit by accident. */}
      {!paid && (
        <Stack gap={4} align="center">
          {cancel === 'idle' ? (
            <Tooltip label="The order number is missing" disabled={!!orderNumber} withArrow>
              <Button
                variant="subtle"
                color="red"
                size="compact-sm"
                radius="md"
                leftSection={<IconX size={14} />}
                data-disabled={!orderNumber || undefined}
                onClick={() => orderNumber && setCancel('ask')}
              >
                Cancel payment
              </Button>
            </Tooltip>
          ) : (
            <Group gap="xs">
              <Text size="sm" fw={500}>
                Cancel this payment?
              </Text>
              <Button
                color="red"
                size="compact-sm"
                radius="md"
                loading={cancel === 'sending'}
                onClick={() => void cancelPayment()}
              >
                Yes, cancel
              </Button>
              <Button
                variant="default"
                size="compact-sm"
                radius="md"
                disabled={cancel === 'sending'}
                onClick={() => {
                  setCancel('idle');
                  setCancelError(null);
                }}
              >
                No
              </Button>
            </Group>
          )}
          {cancelError && (
            <Text size="xs" c="red.7">
              {cancelError}
            </Text>
          )}
        </Stack>
      )}

      {!paid && (
        <>
          {/* Live status of the payment check. */}
          <Group gap={8} c={checkState === 'ok' && autoCheck ? 'dimmed' : 'orange.7'}>
            {checkState === 'ok' && autoCheck ? <Loader size={14} type="dots" /> : <IconAlertTriangle size={16} />}
            <Text size="sm">
              {checkState === 'retrying'
                ? "Couldn't check the payment status; retrying…"
                : autoCheck
                  ? 'Waiting for payment… this closes by itself once paid'
                  : "Payment can't be checked automatically; use Mark as paid once the customer has paid"}
            </Text>
          </Group>

          {canZoom && (
            <Anchor component="button" type="button" size="sm" onClick={() => setZoomed(true)}>
              <Group gap={4} component="span">
                <IconMaximize size={14} /> Show full screen
              </Group>
            </Anchor>
          )}

          <Button
            variant="default"
            radius="md"
            w="100%"
            maw={480}
            leftSection={<IconCircleCheck size={18} />}
            onClick={() => setPaid(true)}
          >
            Mark as paid
          </Button>
        </>
      )}

      {/* Full screen: the QR as large as the screen allows, for scanning from a distance. Closes on payment. */}
      <Modal
        opened={zoomed && canZoom}
        onClose={() => setZoomed(false)}
        fullScreen
        radius={0}
        transitionProps={{ transition: 'fade', duration: 180 }}
        title={
          <Text fw={700}>
            Scan to pay ·{' '}
            <Text span c="indigo.7" fw={800}>
              {currency(amount)}
            </Text>
            {left !== undefined && (
              <Text span c={urgent ? 'red.7' : 'dimmed'} fw={600} ml="sm" style={{ fontVariantNumeric: 'tabular-nums' }}>
                ({mmss(left)} left)
              </Text>
            )}
          </Text>
        }
        styles={{
          body: {
            height: 'calc(100vh - 60px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#fff',
          },
        }}
      >
        <Box
          p={24}
          bg="#fff"
          style={{ width: 'min(90vw, calc(100vh - 120px))', aspectRatio: '1', cursor: 'zoom-out' }}
          onClick={() => setZoomed(false)}
        >
          <QrImage src={qr.imageUrl} onError={() => setImageFailed(true)} />
        </Box>
      </Modal>
    </Stack>
  );
}
