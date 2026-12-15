import { useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { postureTipFor, SEED_BY_ID } from '@plateline/engine';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Switch } from '@/components/Bits';
import type { SwapApi } from '@/lib/swap';
import { useProfile } from '@/lib/profile';
import { dateLabel } from '@/lib/dates';
import { Pose, hasPose } from '@/components/PoseLazy';

/**
 * Details for one exercise, with a way to replace it.
 * `canSwap` false hides the swap button (for example after the first set).
 * `session` true shows the "Always use this instead" switch: off means only this workout.
 */
export function ExerciseSheet({ id, open, onOpenChange, api, canSwap = true, session, onPick }: {
  id: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  api: SwapApi;
  canSwap?: boolean;
  session: boolean;
  onPick: (newId: string, always: boolean) => void;
}) {
  const [view, setView] = useState<'detail' | 'swap'>('detail');
  const [always, setAlways] = useState(false);
  useEffect(() => { if (open) { setView('detail'); setAlways(false); } }, [open, id]);

  const profile = useProfile();
  const hist = profile.history[id] ?? [];
  const d = api.detail(id);
  if (!d) return null;
  const orig = api.original(id);
  const alts = view === 'swap' ? api.alternatives(id) : [];
  const pick = (to: string) => { onPick(to, session ? always : true); onOpenChange(false); };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        {view === 'detail' ? (
          <>
            <DrawerHeader>
              <DrawerTitle>{d.name}</DrawerTitle>
              <DrawerDescription>{d.equipment} · {d.reps}</DrawerDescription>
            </DrawerHeader>
            <div className="max-h-[72dvh] space-y-4 overflow-y-auto px-4 pb-6 text-sm">
              {hasPose(id) && <Pose id={id} />}
              {d.cue && <p className="text-base">{d.cue}</p>}
              {profile.posture && (
                <div className="rounded-lg border bg-muted/30 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                  <span className="font-semibold text-foreground">Shoulders &amp; APT: </span>
                  {postureTipFor(SEED_BY_ID[id] ?? {})}
                </div>
              )}
              <dl className="divide-y border-y">
                <div className="flex justify-between gap-4 py-2.5"><dt className="text-muted-foreground">Main muscles</dt><dd className="text-right capitalize">{d.primary.join(', ')}</dd></div>
                {d.secondary.length > 0 && <div className="flex justify-between gap-4 py-2.5"><dt className="text-muted-foreground">Also works</dt><dd className="text-right capitalize">{d.secondary.join(', ')}</dd></div>}
              </dl>
              <div>
                <h3 className="mb-1 text-muted-foreground">History</h3>
                {hist.length === 0 ? <p className="border-y py-2.5 text-muted-foreground">Nothing logged yet.</p> : (
                  <ul className="max-h-40 divide-y overflow-y-auto border-y">
                    {[...hist].reverse().slice(0, 8).map((h, i) => (
                      <li key={i} className="flex justify-between gap-4 py-2.5">
                        <span className="shrink-0 text-muted-foreground">{dateLabel(h.d)}</span>
                        <span className="text-right tabular-nums">{h.s.map((x) => x.r).join(', ')} reps · {h.s[0]?.l}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {orig && (
                <p className="text-muted-foreground">
                  Replaces {orig.name}.{' '}
                  <button className="underline underline-offset-4" onClick={() => { api.restore(orig.id); onOpenChange(false); }}>Go back to {orig.name}</button>
                </p>
              )}
              {canSwap ? (
                <Button variant="outline" size="lg" className="h-12 w-full text-base" onClick={() => setView('swap')}>Swap exercise</Button>
              ) : (
                <p className="text-muted-foreground">You can swap before the first set of an exercise.</p>
              )}
            </div>
          </>
        ) : (
          <>
            <DrawerHeader>
              <button className="-ml-2 mb-1 flex items-center gap-1 self-start py-2 pr-3 text-sm text-muted-foreground" onClick={() => setView('detail')}><ChevronLeft className="size-4" />Back</button>
              <DrawerTitle>Replace {d.name}</DrawerTitle>
              <DrawerDescription>Options that fit your equipment.</DrawerDescription>
            </DrawerHeader>
            {session && (
              <div className="mx-4 flex items-center justify-between gap-4 border-y py-3">
                <div>
                  <div className="font-medium">Always use this instead</div>
                  <div className="text-sm text-muted-foreground">{always ? 'Replaces it in every workout.' : 'Off: only for this workout.'}</div>
                </div>
                <Switch on={always} onChange={setAlways} label="Always use this instead" />
              </div>
            )}
            <div className="mx-4 mb-6 max-h-[48dvh] divide-y overflow-y-auto border-b">
              {alts.length === 0 && <p className="py-4 text-sm text-muted-foreground">Nothing else fits your equipment yet. Add equipment in Settings to see more options.</p>}
              {alts.map((a) => (
                <button key={a.id} className="flex w-full items-center justify-between gap-3 py-3.5 text-left active:bg-muted/50" onClick={() => pick(a.id)}>
                  <div>
                    <div className="font-medium">{a.name}</div>
                    <div className="text-sm text-muted-foreground">{a.detail}</div>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{a.note}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
