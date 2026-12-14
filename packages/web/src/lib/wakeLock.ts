import { useEffect, useState } from 'react';

const KEY = 'plateline.keepScreenOn';
const EVT = 'plateline:keep-screen-on';

function readKeepOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

function writeKeepOn(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch { /* ignore */ }
  try {
    window.dispatchEvent(new CustomEvent(EVT, { detail: on }));
  } catch { /* ignore */ }
}

/** Persistent "Keep screen on during workout" preference (ON by default). */
export function useKeepScreenOn(): [boolean, () => void] {
  const [on, setOn] = useState<boolean>(readKeepOn);

  useEffect(() => {
    const sync = (e: Event) => {
      const next = (e as CustomEvent<boolean>).detail;
      setOn(typeof next === 'boolean' ? next : readKeepOn());
    };
    window.addEventListener(EVT, sync);
    return () => window.removeEventListener(EVT, sync);
  }, []);

  const toggle = () => {
    const next = !on;
    setOn(next);
    writeKeepOn(next);
  };

  return [on, toggle];
}

/** Acquires Screen Wake Lock while `active` is true, re-acquiring when returning to the tab. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    let dead = false;
    let sentinel: { release: () => Promise<void> } | null = null;
    const api = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<typeof sentinel> } }).wakeLock;
    if (!api) return;

    const acquire = () => {
      if (dead || document.visibilityState !== 'visible') return;
      api.request('screen').then((s) => {
        if (dead) { s?.release().catch(() => {}); return; }
        sentinel = s;
      }).catch(() => {});
    };

    acquire();
    const onVis = () => {
      if (document.visibilityState === 'visible') acquire();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      dead = true;
      document.removeEventListener('visibilitychange', onVis);
      sentinel?.release().catch(() => {});
    };
  }, [active]);
}
