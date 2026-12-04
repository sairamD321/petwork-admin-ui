import { apiRequest } from './client';
import { locationCodesIn } from './userLocation';

/** The signed-in user's details, as shown in the header's profile menu. */
export interface Profile {
  name?: string;
  email?: string;
  phone?: string;
  role?: string;
  location?: string;
}

type Obj = Record<string, unknown>;

const NAME_KEYS = ['name', 'fullName', 'displayName', 'userName', 'username'];
const PHONE_KEYS = ['phone', 'phoneNumber', 'mobile', 'mobileNumber', 'contactNumber'];
const ROLE_KEYS = ['role', 'roleName', 'roles', 'profileName', 'profileCode', 'profiles', 'userProfile', 'profile'];

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

function first(o: Obj, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = text(o[key]);
    if (value) return value;
  }
  return undefined;
}

/** A role from `'ADMIN'`, `{ name: 'Admin' }` or a list of either. */
function roleOf(o: Obj): string | undefined {
  for (const key of ROLE_KEYS) {
    const value = o[key];
    const list = (Array.isArray(value) ? value : [value])
      .map((v) => text(v) ?? (v && typeof v === 'object' ? first(v as Obj, ['name', 'profileName', 'roleName', 'code', 'profileCode']) : undefined))
      .filter((v): v is string => !!v);
    if (list.length) return list.join(', ');
  }
  return undefined;
}

/** GET /users/api/me — the signed-in user's own record. */
export async function fetchProfile(): Promise<Profile> {
  const body = await apiRequest<unknown>('/users/api/me');
  const o: Obj = body && typeof body === 'object' ? (body as Obj) : {};
  const fullName = [text(o.firstName), text(o.lastName)].filter(Boolean).join(' ') || undefined;
  return {
    name: first(o, NAME_KEYS) ?? fullName,
    email: text(o.email),
    phone: first(o, PHONE_KEYS),
    role: roleOf(o),
    location: locationCodesIn(o).join(', ') || undefined,
  };
}
