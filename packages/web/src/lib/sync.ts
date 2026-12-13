import { useCallback, useEffect, useRef, useState } from 'react';
import { getProfile, onProfileChange, replaceProfile, type Profile } from './profile';

const AUTH = 'plateline.auth';
const AT = 'plateline.at';
interface Auth { token?: string; user?: string; skipped?: boolean }
const readAuth = (): Auth => { try { return JSON.parse(localStorage.getItem(AUTH) ?? '{}'); } catch { return {}; } };
const writeAuth = (a: Auth) => { try { localStorage.setItem(AUTH, JSON.stringify(a)); } catch { /* ignore */ } };
const localAt = () => Number(localStorage.getItem(AT) ?? 0);
const stamp = () => { const t = Date.now(); try { localStorage.setItem(AT, String(t)); } catch { /* ignore */ } return t; };

export interface SyncApi {
  /** true while the login screen must be shown */
  gate: boolean;
  user: string | null;
  status: string;
  error: string | null;
  busy: boolean;
  signIn: (username: string, password: string, create: boolean) => Promise<void>;
  skip: () => void;
  openLogin: () => void;
  signOut: () => void;
}

async function call(path: string, token: string | undefined, init?: RequestInit) {
  const res = await fetch(path, { ...init, headers: { ...(init?.headers ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error((data as { error?: string } | null)?.error ?? 'Request failed'), { status: res.status });
  return data;
}

export function useSync(): SyncApi {
  const [auth, setAuth] = useState<Auth>(readAuth);
  const [wantLogin, setWantLogin] = useState(false);
  const [status, setStatus] = useState('saved');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const applying = useRef(false);
  const dirty = useRef(false);

  const push = useCallback(async (token: string) => {
    try {
      setStatus('saving');
      await call('/api/data', token, { method: 'PUT', body: JSON.stringify({ at: localAt() || stamp(), profile: getProfile() }) });
      dirty.current = false; setStatus('saved');
    } catch (e) {
      const err = e as { status?: number };
      if (err.status === 401) { writeAuth({ skipped: true }); setAuth({ skipped: true }); setError('Signed out. Sign in again to keep saving.'); }
      else setStatus('waiting for connection');
    }
  }, []);

  // after sign-in or app start: take the newer of server and phone
  const reconcile = useCallback(async (token: string) => {
    try {
      const remote = (await call('/api/data', token)) as { at: number; profile: Partial<Profile> } | null;
      if (remote && remote.at > localAt()) {
        applying.current = true;
        replaceProfile(remote.profile);
        try { localStorage.setItem(AT, String(remote.at)); } catch { /* ignore */ }
        applying.current = false; setStatus('saved');
      } else if (getProfile().onboarded) { if (!localAt()) stamp(); await push(token); }
    } catch (e) { if ((e as { status?: number }).status === 401) { writeAuth({ skipped: true }); setAuth({ skipped: true }); } else setStatus('waiting for connection'); }
  }, [push]);

  useEffect(() => { if (auth.token) void reconcile(auth.token); }, [auth.token, reconcile]);

  // save a moment after each change; retry when the phone is back online
  useEffect(() => {
    const token = auth.token;
    if (!token) return;
    const off = onProfileChange(() => {
      if (applying.current) return;
      stamp(); dirty.current = true;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void push(token), 1500);
    });
    const online = () => { if (dirty.current) void push(token); };
    window.addEventListener('online', online);
    return () => { off(); window.removeEventListener('online', online); clearTimeout(timer.current); };
  }, [auth.token, push]);

  const signIn = useCallback(async (username: string, password: string, create: boolean) => {
    setBusy(true); setError(null);
    try {
      const r = (await call('/api/auth', undefined, { method: 'POST', body: JSON.stringify({ username, password, create }) })) as { token: string; username: string };
      const a = { token: r.token, user: r.username };
      writeAuth(a); setAuth(a); setWantLogin(false);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }, []);

  const skip = useCallback(() => { writeAuth({ skipped: true }); setAuth({ skipped: true }); setWantLogin(false); }, []);
  const signOut = useCallback(() => { writeAuth({ skipped: true }); setAuth({ skipped: true }); }, []);

  const hasAuthApi = true;
  const gate = hasAuthApi && !auth.token && (!auth.skipped || wantLogin);
  return { gate, user: auth.user ?? null, status, error, busy, signIn, skip, openLogin: () => { setError(null); setWantLogin(true); }, signOut };
}
