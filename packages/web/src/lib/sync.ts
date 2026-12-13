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
  /** passkeys need the https address */
  passkeySupported: boolean;
  signInPasskey: () => Promise<void>;
  addPasskey: () => Promise<string>;
}
const b64u = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const post = (path: string, body: unknown, token?: string) => call(path, token, { method: 'POST', body: JSON.stringify(body) });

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

  const passkeySupported = typeof window !== 'undefined' && window.isSecureContext && 'PublicKeyCredential' in window;
  const signInPasskey = useCallback(async () => {
    setBusy(true); setError(null);
    try {
      const o = (await post('/api/pk/login-options', {})) as { challenge: string; rpId: string };
      const cred = (await navigator.credentials.get({ publicKey: { challenge: new TextEncoder().encode(o.challenge), rpId: o.rpId, userVerification: 'required', timeout: 60000 } })) as PublicKeyCredential | null;
      if (!cred) throw new Error('Cancelled');
      const r = cred.response as AuthenticatorAssertionResponse;
      const out = (await post('/api/pk/login', { id: cred.id, authenticatorData: b64u(r.authenticatorData), clientDataJSON: b64u(r.clientDataJSON), signature: b64u(r.signature) })) as { token: string; username: string };
      const a = { token: out.token, user: out.username };
      writeAuth(a); setAuth(a); setWantLogin(false);
    } catch (e) { setError((e as Error).name === 'NotAllowedError' ? 'Passkey sign-in was cancelled' : (e as Error).message); }
    finally { setBusy(false); }
  }, []);
  const addPasskey = useCallback(async () => {
    if (!auth.token) return 'Sign in first';
    try {
      const o = (await post('/api/pk/reg-options', {}, auth.token)) as { challenge: string; rpId: string; user: { id: string; name: string }; exclude: string[] };
      const cred = (await navigator.credentials.create({ publicKey: {
        challenge: new TextEncoder().encode(o.challenge), rp: { name: 'Plateline', id: o.rpId },
        user: { id: unb64u(o.user.id), name: o.user.name, displayName: o.user.name },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        excludeCredentials: o.exclude.map((id) => ({ type: 'public-key' as const, id: unb64u(id) })),
        timeout: 60000,
      } })) as PublicKeyCredential | null;
      if (!cred) return 'Cancelled';
      const r = cred.response as AuthenticatorAttestationResponse;
      const pk = r.getPublicKey?.();
      if (!pk) return 'This browser cannot add a passkey here';
      await post('/api/pk/reg-verify', { id: cred.id, publicKey: b64u(pk), clientDataJSON: b64u(r.clientDataJSON), label: navigator.userAgent.includes('Android') ? 'Android phone' : 'This device' }, auth.token);
      return 'Passkey added. Next time, sign in with it.';
    } catch (e) { return (e as Error).name === 'NotAllowedError' ? 'Cancelled' : (e as Error).message; }
  }, [auth.token]);

  const hasAuthApi = true;
  const gate = hasAuthApi && !auth.token && (!auth.skipped || wantLogin);
  return { gate, user: auth.user ?? null, status, error, busy, signIn, skip, openLogin: () => { setError(null); setWantLogin(true); }, signOut, passkeySupported, signInPasskey, addPasskey };
}
