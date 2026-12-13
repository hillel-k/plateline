import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { SyncApi } from '@/lib/sync';

export function Login({ sync }: { sync: SyncApi }) {
  const [create, setCreate] = useState(false);
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const field = 'h-12 w-full rounded-lg border bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring';
  return (
    <form className="flex h-full flex-col justify-center px-6" onSubmit={(e) => { e.preventDefault(); void sync.signIn(u, p, create); }}>
      <h1 className="text-[2rem] font-bold tracking-tight">Plateline</h1>
      <p className="mb-6 text-sm text-muted-foreground">{create ? 'Create your account. It lives on your own server and keeps your program and history on every device.' : 'Sign in to load your program and history.'}</p>
      <label className="mb-1 text-sm text-muted-foreground" htmlFor="u">Username</label>
      <input id="u" className={field} autoCapitalize="none" autoCorrect="off" autoComplete="username" value={u} onChange={(e) => setU(e.target.value)} />
      <label className="mb-1 mt-4 text-sm text-muted-foreground" htmlFor="p">Password{create ? ' (8 or more characters)' : ''}</label>
      <input id="p" type="password" className={field} autoComplete={create ? 'new-password' : 'current-password'} value={p} onChange={(e) => setP(e.target.value)} />
      {sync.error && <p role="alert" className="mt-3 text-sm text-destructive">{sync.error}</p>}
      {!create && sync.passkeySupported && <Button type="button" variant="outline" size="lg" className="mb-3 mt-6 h-14 text-base" disabled={sync.busy} onClick={() => void sync.signInPasskey()}>Sign in with passkey</Button>}
      <Button size="lg" className="mt-3 h-14 text-base" disabled={sync.busy || !u || !p}>{create ? 'Create account' : 'Sign in'}</Button>
      <button type="button" className="mt-4 py-2 text-sm text-muted-foreground underline underline-offset-4" onClick={() => setCreate(!create)}>{create ? 'I already have an account' : 'Create an account'}</button>
      <button type="button" className="py-2 text-sm text-muted-foreground underline underline-offset-4" onClick={sync.skip}>Continue without an account</button>
    </form>
  );
}
