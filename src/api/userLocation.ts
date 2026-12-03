import { apiRequest } from './client';
import { getSession } from './session';

const LOCATION_KEYS = ['usersLocationsCodes', 'userLocationCodes', 'locationCodes', 'locationCode'];

/** The first location code on a record: `locationCode: 'STR01'` or `usersLocationsCodes: ['STR01', ...]`. */
function locationIn(source: unknown): string | undefined {
  if (!source || typeof source !== 'object') return undefined;
  const o = source as Record<string, unknown>;
  for (const key of LOCATION_KEYS) {
    const value = o[key];
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === 'string' && first.trim()) return first.trim();
    if (first && typeof first === 'object') {
      const nested = (first as Record<string, unknown>).locationCode;
      if (typeof nested === 'string' && nested.trim()) return nested.trim();
    }
  }
  return undefined;
}

/** The token's own claims, when it is a JWT that carries the location. */
function locationFromToken(token: string): string | undefined {
  const payload = token.split('.')[1];
  if (!payload) return undefined;
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    return locationIn(JSON.parse(json));
  } catch {
    return undefined;
  }
}

/**
 * The signed-in user's location code (from their user record's `usersLocationsCodes`), or undefined
 * when it can't be found. Read from the token when it has it, else looked up by the user's email.
 */
export async function fetchSessionLocationCode(): Promise<string | undefined> {
  const session = getSession();
  if (!session) return undefined;
  const fromToken = locationFromToken(session.bearerToken);
  if (fromToken) return fromToken;
  try {
    const body = await apiRequest<unknown>(`/users/api/users?email=${encodeURIComponent(session.email)}&size=1`);
    const rows = Array.isArray(body) ? body : (body as { records?: unknown[] } | null)?.records ?? [body];
    const me = rows.find(
      (r) => r && typeof r === 'object' && String((r as Record<string, unknown>).email ?? '').toLowerCase() === session.email.toLowerCase(),
    );
    return locationIn(me ?? (rows.length === 1 ? rows[0] : undefined));
  } catch {
    return undefined;
  }
}
