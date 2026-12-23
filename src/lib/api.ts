// Talks to the king_jet functions in Supabase over plain fetch. There are no
// user accounts: the site password is exchanged for a session token, and every
// call carries that token. The publishable key is public by design.
import type { Lesson } from './types.ts';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_KEY as string | undefined;
const TOKEN_KEY = 'king-jet:key';

export const configured = !!(URL_ && KEY);

export class LockedError extends Error {}
export class ApiError extends Error {}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
function setToken(t: string | null) {
  if (t) localStorage.setItem(TOKEN_KEY, t);
  else localStorage.removeItem(TOKEN_KEY);
}

async function rpc<T>(fn: string, body: Record<string, unknown>, opts: { keepalive?: boolean } = {}): Promise<T> {
  if (!configured) throw new ApiError('Supabase is not configured for this build.');
  let res: Response;
  try {
    res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      keepalive: opts.keepalive,
      headers: {
        apikey: KEY!,
        'Content-Type': 'application/json',
        'Content-Profile': 'king_jet',
        'Accept-Profile': 'king_jet',
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Network error — check your connection.');
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    if (data?.code === '28000' || data?.message === 'locked') {
      setToken(null);
      throw new LockedError('locked');
    }
    throw new ApiError(data?.message ?? `Request failed (${res.status})`);
  }
  return data as T;
}

/** Returns true when the password is right. */
export async function unlock(password: string): Promise<boolean> {
  const token = await rpc<string | null>('unlock', { p_password: password });
  if (!token) return false;
  setToken(token);
  return true;
}

export async function lock() {
  const t = getToken();
  setToken(null);
  if (t) await rpc('lock', { p_token: t }).catch(() => {});
}

export interface BookMeta {
  id: string;
  title: string;
  subtitle?: string;
  authors: string;
  year?: number;
  cover?: { color: string; accent?: string };
  available: string[];
  parts: { title: string; lessons: OutlineLesson[] }[];
}
export interface OutlineLesson {
  number: number;
  id: string;
  title: string;
  game: string;
  page: number;
  topics: string;
}

export interface Library {
  books: BookMeta[];
  lessons: { bookId: string; lesson: Lesson }[];
}

function token(): string {
  const t = getToken();
  if (!t) throw new LockedError('locked');
  return t;
}

export const getLibrary = () => rpc<Library>('get_library', { p_token: token() });

export interface RemoteState {
  prefs: Record<string, unknown>;
  progress: Record<string, unknown>;
}
export const getState = () => rpc<RemoteState>('get_state', { p_token: token() });

export const saveState = (prefs: unknown | null, progress: Record<string, unknown> | null, keepalive = false) =>
  rpc<null>('save_state', { p_token: token(), p_prefs: prefs, p_progress: progress }, { keepalive });

export const resetProgress = () => rpc<null>('reset_progress', { p_token: token() });
