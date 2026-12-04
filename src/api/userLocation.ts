import { apiRequest } from './client';
import { getSession } from './session';

const LOCATION_KEYS = ['usersLocationsCodes', 'userLocationCodes', 'locationCodes', 'locationCode'];

/** The location codes on a record: `locationCode: 'STR01'` or `usersLocationsCodes: ['STR01', ...]`. */
export function locationCodesIn(source: unknown): string[] {
  if (!source || typeof source !== 'object') return [];
  const o = source as Record<string, unknown>;
  for (const key of LOCATION_KEYS) {
    const value = o[key];
    const codes = (Array.isArray(value) ? value : [value])
      .map((v) => (v && typeof v === 'object' ? (v as Record<string, unknown>).locationCode : v))
      .filter((v): v is string => typeof v === 'string' && !!v.trim())
      .map((v) => v.trim());
    if (codes.length) return codes;
  }
  return [];
}

/** The first location code on a record. */
function locationIn(source: unknown): string | undefined {
  return locationCodesIn(source)[0];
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
 * when it can't be found. Read from the token when it has it, else from `GET /users/api/me`.
 */
export async function fetchSessionLocationCode(): Promise<string | undefined> {
  const session = getSession();
  if (!session) return undefined;
  const fromToken = locationFromToken(session.bearerToken);
  if (fromToken) return fromToken;
  try {
    return locationIn(await apiRequest<unknown>('/users/api/me'));
  } catch {
    return undefined;
  }
}
