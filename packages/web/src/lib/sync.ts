import { useCallback, useEffect, useRef, useState } from 'react';
import { updateProfile, getProfile, migrateProfile, onProfileChange, replaceProfile, type Profile } from './profile';
import { withDefaults, mergeProfiles, syncStep, type SyncMark } from './merge';

const AUTH = 'plateline.auth';
const AT = 'plateline.at';
/** the server version this device last agreed with, and whose it was */
const MARK = 'plateline.synced';
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };
const readMark = (): SyncMark | null => { try { return JSON.parse(localStorage.getItem(MARK) ?? 'null'); } catch { return null; } };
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

  // one exchange at a time, so a change made while one is running is sent by the next
  const queue = useRef<Promise<void>>(Promise.resolve());

  const exchange = useCallback(async (token: string, user: string) => {
    try {
      const remote = (await call('/api/data', token)) as { at: number; profile: Partial<Profile> } | null;
      const mine = getProfile();
      const step = syncStep({ user, mark: readMark(), localAt: localAt(), remoteAt: remote?.at ?? null, onboarded: mine.onboarded });
      const take = (p: Partial<Profile>, at: number) => {
        applying.current = true;
        replaceProfile(p);
        write(AT, String(at));
        applying.current = false;
      };
      if (step === 'pull') {
        take(remote!.profile, remote!.at);
        write(MARK, JSON.stringify({ user, at: remote!.at }));
      } else if (step === 'push' || step === 'merge') {
        if (step === 'merge') {
          const theirs = migrateProfile(remote!.profile);
          const newer = localAt() >= remote!.at;
          take(mergeProfiles(newer ? mine : theirs, newer ? theirs : mine), Date.now());
        }
        setStatus('saving');
        const at = localAt() || stamp();
        await call('/api/data', token, { method: 'PUT', body: JSON.stringify({ at, profile: getProfile() }) });
        write(MARK, JSON.stringify({ user, at }));
      }
      setStatus('saved');
      // outside the applying guard, so anything added is saved to the account like any other change
      const added = withDefaults(getProfile(), await call('/api/routines', token).catch(() => null));
      if (added) updateProfile(added);
    } catch (e) {
      if ((e as { status?: number }).status === 401) { writeAuth({ skipped: true }); setAuth({ skipped: true }); setError('Signed out. Sign in again to keep saving.'); }
      else setStatus('waiting for connection');
    }
  }, []);
  const sync = useCallback((token: string, user: string) => { queue.current = queue.current.then(() => exchange(token, user)); }, [exchange]);

  // note when this phone last changed, signed in or not: it decides what a later sync keeps
  useEffect(() => onProfileChange(() => { if (!applying.current) stamp(); }), []);

  // exchange on app start and sign-in, a moment after each change, and when back online or back in the app
  useEffect(() => {
    const { token, user } = auth;
    if (!token || !user) return;
    const now = () => sync(token, user);
    now();
    const off = onProfileChange(() => {
      if (applying.current) return;
      clearTimeout(timer.current);
      timer.current = setTimeout(now, 1500);
    });
    const visible = () => { if (document.visibilityState === 'visible') now(); };
    window.addEventListener('online', now);
    document.addEventListener('visibilitychange', visible);
    return () => { off(); window.removeEventListener('online', now); document.removeEventListener('visibilitychange', visible); clearTimeout(timer.current); };
  }, [auth, sync]);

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
