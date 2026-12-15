import { Check, CloudOff, LoaderCircle, SmartphoneNfc } from 'lucide-react';
import type { SyncApi } from '@/lib/sync';

/** Tiny home-screen indicator: is the latest data on the server? */
export function SyncBadge({ sync }: { sync: Pick<SyncApi, 'user' | 'status' | 'error'> }) {
  if (!sync.user) {
    return <span className="flex items-center gap-1 text-[11px] text-muted-foreground" title="Not signed in: data is only on this phone"><SmartphoneNfc className="size-3" />Phone only</span>;
  }
  const saved = sync.status === 'saved';
  const saving = sync.status === 'saving';
  return (
    <span className="flex items-center gap-1 text-[11px] text-muted-foreground" role="status" aria-live="polite" title={sync.error ?? `Signed in as ${sync.user}`}>
      {saved ? <Check className="size-3 text-emerald-500" /> : saving ? <LoaderCircle className="size-3 animate-spin" /> : <CloudOff className="size-3 text-amber-500" />}
      {saved ? 'Saved to server' : saving ? 'Saving…' : 'Waiting for connection'}
    </span>
  );
}
