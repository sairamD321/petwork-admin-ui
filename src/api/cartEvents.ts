/**
 * "The saved cart changed somewhere else" (e.g. a line deleted from the transfer form's items):
 * every mounted cart reloads from the backend, so cards, steppers and the cart panel stay in step.
 */
const target = new EventTarget();
const CHANGED = 'cart-changed';

export function notifyCartChanged() {
  target.dispatchEvent(new Event(CHANGED));
}

/** Calls `listener` on every change; returns the unsubscribe. */
export function onCartChanged(listener: () => void): () => void {
  target.addEventListener(CHANGED, listener);
  return () => target.removeEventListener(CHANGED, listener);
}
