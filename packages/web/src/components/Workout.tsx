import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, Info, Moon, Sun, Timer, Undo2 } from 'lucide-react';
import type { FixOption, Prescription } from '@plateline/engine';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { Progress } from '@/components/ui/progress';
import { BandDots, RirPicker, Stepper } from '@/components/Bits';
import { cn } from '@/lib/utils';
import { ladderTable, lastTimeText, nextTime, useWorkout, type Run } from '@/lib/useWorkout';
import { DEMO_WORKOUT } from '@/lib/demo';

type Ok = Extract<Prescription, { status: 'ok' | 'matched' | 'expanded' }>;
const isOk = (p: Prescription): p is Ok => p.status === 'ok' || p.status === 'matched' || p.status === 'expanded';

function fixLabel(o: FixOption): { title: string; sub: string } {
  switch (o.kind) {
    case 'widen_range':
      return { title: `Widen to ${o.range[0]}–${o.range[1]} reps`, sub: `Use ${o.entry.label} × ${o.reps} today` };
    case 'change_rir':
      return { title: `Aim for ${o.rir} in reserve instead`, sub: `${o.entry.label} × ${o.reps}` };
    case 'add_increment':
      return { title: `A band step near ${o.ext} kg would fit`, sub: 'Add it to your gym later; I’ll pretend you did' };
    case 'accept_out_of_range':
      return { title: `Just use ${o.entry.label} × ${o.reps}`, sub: 'Outside your range, logged without a target' };
    case 'recompute_today':
      return { title: `Closest to the middle: ${o.entry.label} × ${o.reps}`, sub: 'Ignore the program range for today' };
  }
}

function FixCard({ rx, onApply, onFree }: { rx: Extract<Prescription, { status: 'fix' }>; onApply: (o: FixOption) => void; onFree: () => void }) {
  const primary = rx.options.find((o) => o.kind === 'widen_range') ?? rx.options.find((o) => o.kind === 'accept_out_of_range');
  const rest = rx.options.filter((o) => o !== primary);
  return (
    <Alert className="border-warning/50 bg-warning/10">
      <AlertTriangle className="size-4 !text-warning" />
      <AlertTitle className="text-warning">No band fits this target</AlertTitle>
      <AlertDescription className="text-foreground/80">
        <p>{rx.explanation} Your bands jump in big steps here, so this is a setup gap, not your fault.</p>
        <div className="mt-3 flex flex-col gap-2">
          {primary && (
            <Button className="h-auto justify-start whitespace-normal py-3 text-left" onClick={() => onApply(primary)}>
              <span>
                <span className="block font-semibold">{fixLabel(primary).title}</span>
                <span className="block text-xs font-normal opacity-80">{fixLabel(primary).sub}</span>
              </span>
            </Button>
          )}
          <Button variant="ghost" className="justify-start" onClick={onFree}>Just log what I do</Button>
          {rest.length > 0 && (
            <Drawer>
              <DrawerTrigger asChild>
                <Button variant="link" className="justify-start px-0 text-muted-foreground">More options</Button>
              </DrawerTrigger>
              <DrawerContent>
                <DrawerHeader>
                  <DrawerTitle>Other ways to fix this</DrawerTitle>
                  <DrawerDescription>Each one has been checked against your current strength estimate.</DrawerDescription>
                </DrawerHeader>
                <div className="flex flex-col gap-2 p-4 pb-8">
                  {rest.map((o, i) => (
                    <Button key={i} variant="outline" className="h-auto justify-start whitespace-normal py-3 text-left" onClick={() => onApply(o)}>
                      <span>
                        <span className="block font-semibold">{fixLabel(o).title}</span>
                        <span className="block text-xs font-normal text-muted-foreground">{fixLabel(o).sub}</span>
                      </span>
                    </Button>
                  ))}
                </div>
              </DrawerContent>
            </Drawer>
          )}
        </div>
      </AlertDescription>
    </Alert>
  );
}

function WhyDrawer({ run, rx }: { run: Run; rx: Ok }) {
  const rows = useMemo(() => ladderTable(run), [run]);
  return (
    <Drawer>
      <DrawerTrigger asChild>
        <button className="flex w-full items-start gap-2 rounded-lg p-1 text-left text-sm text-muted-foreground active:bg-muted">
          <Info className="mt-0.5 size-4 shrink-0" />
          <span>{rx.explanation}</span>
        </button>
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Why this number</DrawerTitle>
          <DrawerDescription>{rx.explanation}</DrawerDescription>
        </DrawerHeader>
        <div className="space-y-3 px-4 pb-8 text-sm">
          <div className="grid grid-cols-3 gap-2 text-center">
            <Card className="gap-0 p-3"><div className="text-xl font-semibold tabular-nums">{run.st.e.toFixed(1)}</div><div className="text-xs text-muted-foreground">strength estimate</div></Card>
            <Card className="gap-0 p-3"><div className="text-xl font-semibold tabular-nums">{rx.eSet.toFixed(1)}</div><div className="text-xs text-muted-foreground">for this set</div></Card>
            <Card className="gap-0 p-3"><div className="text-xl font-semibold tabular-nums">{(run.st.f * 100).toFixed(1)}%</div><div className="text-xs text-muted-foreground">lost per set</div></Card>
          </div>
          <div>
            <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Reps you could do at {run.target.rir} in reserve</div>
            <div className="divide-y rounded-lg border">
              {rows.map((r) => (
                <div key={r.ext} className={cn('flex items-center justify-between px-3 py-2', r.label === rx.entry.label && 'bg-primary/10 font-semibold')}>
                  <span className="flex items-center gap-2"><BandDots label={r.label} /> {r.label}</span>
                  <span className={cn('tabular-nums', r.inRange ? 'text-success' : 'text-muted-foreground')}>{r.reps} reps {r.inRange ? '✓' : ''}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Heaviest option inside {run.target.repMin}–{run.target.repMax} reps wins. Strength estimate is in band-kg equivalents, a convention not a measurement.</p>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function RestBar({ endsAt, onSkip, nextText }: { endsAt: number; onSkip: () => void; nextText: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const pct = Math.min(100, ((60 - left) / 60) * 100);
  return (
    <div className="border-t bg-card px-4 py-2">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <Timer className="size-4 text-muted-foreground" />
          <span className="tabular-nums font-semibold">{left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Ready'}</span>
          <span className="text-muted-foreground">· Next: {nextText}</span>
        </div>
        <Button size="sm" variant="ghost" onClick={onSkip}>{left > 0 ? 'Skip' : 'Hide'}</Button>
      </div>
      <Progress value={pct} className="mt-1.5 h-1" />
    </div>
  );
}

export function Workout() {
  const w = useWorkout();
  const { run, rx, done } = w;
  const [loadIdx, setLoadIdx] = useState(0);
  const [reps, setReps] = useState(10);
  const [rir, setRir] = useState<number | null>(null);
  const [dark, setDark] = useState(true);
  const [pulse, setPulse] = useState(false);
  const j = run.logged.length + 1;
  const lastRow = run.logged[run.logged.length - 1];
  const free = run.forced !== null;

  // reset the inputs whenever the thing being asked for changes
  const key = `${w.exIdx}|${j}|${rx.status}|${isOk(rx) ? `${rx.entry.ext}|${rx.reps}` : ''}|${run.forced?.ext ?? ''}|${run.lattice.length}`;
  useEffect(() => {
    const ext = run.forced?.ext ?? (isOk(rx) ? rx.entry.ext : undefined);
    const idx = ext !== undefined ? run.lattice.findIndex((l) => l.ext === ext) : Math.min(run.lattice.length - 1, 3);
    setLoadIdx(idx < 0 ? 0 : idx);
    setReps(run.forced?.reps ?? (isOk(rx) ? rx.reps : 12));
    setRir(null);
    setPulse(true);
    const t = setTimeout(() => setPulse(false), 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  useEffect(() => {
    if (!w.undo) return;
    const t = setTimeout(() => w.setUndo(null), 6000);
    return () => clearTimeout(t);
  }, [w.undo, w.setUndo]);

  const entry = run.lattice[loadIdx]!;
  const changed =
    lastRow && isOk(rx) && lastRow.plannedReps !== null && (rx.reps !== lastRow.plannedReps || rx.entry.ext !== lastRow.plannedExt)
      ? { up: rx.entry.ext > (lastRow.plannedExt ?? 0) || (rx.entry.ext === lastRow.plannedExt && rx.reps > lastRow.plannedReps), text: rx.entry.ext !== lastRow.plannedExt ? `was ${lastRow.plannedLabel}` : `was ${lastRow.plannedReps} reps` }
      : null;

  if (w.finished) return <Summary w={w} />;

  const canAsPlanned = isOk(rx) && !free;
  const logCustom = () => rir !== null && w.logSet(entry.ext, entry.label, reps, rir, false);
  const nextPreview = isOk(rx) ? `${rx.entry.label} × ${rx.reps}` : 'adjusting';

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-4 pb-1 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div>
          <div className="text-xs text-muted-foreground">{DEMO_WORKOUT.name} · {DEMO_WORKOUT.gym}</div>
          <div className="text-sm font-medium">Exercise {w.exIdx + 1} of {w.runs.length}</div>
        </div>
        <Button variant="ghost" size="icon" onClick={() => setDark(!dark)} aria-label="Toggle theme">{dark ? <Sun /> : <Moon />}</Button>
      </header>

      <main className="flex-1 space-y-3 overflow-y-auto px-4 pb-4">
        <div>
          <h1 className="text-2xl font-bold leading-tight">{run.def.name}</h1>
          <p className="text-sm text-muted-foreground">{run.def.muscles}</p>
          <p className="text-xs text-muted-foreground">{lastTimeText(run)}</p>
        </div>

        <div className="flex gap-2" role="list" aria-label="Sets">
          {Array.from({ length: run.def.sets }, (_, i) => {
            const row = run.logged[i];
            const cur = i === run.logged.length && !done;
            return (
              <div key={i} role="listitem" className={cn('flex-1 rounded-lg border px-2 py-1.5 text-center text-xs', row && 'border-success/40 bg-success/10', cur && 'border-primary ring-1 ring-primary')}>
                <div className="text-muted-foreground">Set {i + 1}</div>
                <div className="font-semibold tabular-nums">{row ? `${row.reps} reps · ${row.rir}RIR` : cur ? 'now' : '·'}</div>
              </div>
            );
          })}
        </div>

        {done ? (
          <Card className="gap-2 p-4">
            <div className="flex items-center gap-2 text-success"><Check className="size-5" /><span className="font-semibold">Exercise done</span></div>
            <p className="text-sm text-muted-foreground">Your strength estimate moved from {run.startE?.toFixed(1) ?? '?'} to {run.st.e.toFixed(1)}. Next workout this will ask for:</p>
            <div className="flex items-center gap-2 text-xl font-semibold"><BandDots label={nextTime(run).split(' × ')[0] ?? ''} /> {nextTime(run)}</div>
          </Card>
        ) : rx.status === 'calibrate' ? (
          <Card className="gap-1 border-dashed p-4">
            <div className="font-semibold">First time: you choose</div>
            <p className="text-sm text-muted-foreground">Pick a band you could do about 12 reps with, do one set, and tell me how it felt. After that I start recommending.</p>
          </Card>
        ) : rx.status === 'fix' && !free ? (
          <FixCard rx={rx} onApply={w.applyFix} onFree={() => { const a = rx.options.find((o) => o.kind === 'accept_out_of_range'); if (a && a.kind === 'accept_out_of_range') w.applyFix(a); }} />
        ) : (
          <Card className={cn('gap-2 p-4 transition-colors', pulse && lastRow && 'ring-2 ring-primary')}>
            {free ? (
              <>
                <div className="text-sm text-muted-foreground">No target for this set</div>
                <div className="text-sm">{run.forced!.note}</div>
              </>
            ) : isOk(rx) ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Target · set {j}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-2xl font-bold leading-tight"><BandDots label={rx.entry.label} className="[&>span]:size-4" />{rx.entry.label}</div>
                    <div className="mt-1.5 text-xl tabular-nums"><span className="font-semibold">{rx.reps} reps</span> <span className="text-muted-foreground">· {rx.rir} in reserve</span></div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {rx.status === 'expanded' && <Badge variant="outline" className="border-warning/60 text-warning">range widened</Badge>}
                    {rx.status === 'matched' && <Badge variant="secondary">same load</Badge>}
                    {changed && <Badge className="gap-1">{changed.up ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}{changed.text}</Badge>}
                  </div>
                </div>
                <WhyDrawer run={run} rx={rx} />
              </>
            ) : null}
          </Card>
        )}

        {!done && !(rx.status === 'fix' && !free) && (
          <Card className="gap-4 p-4">
            <Stepper
              label={rx.status === 'calibrate' ? 'Band you used' : 'Band'}
              value={null}
              display={<span className="flex items-center justify-center gap-2"><BandDots label={entry.label} className="[&>span]:size-3.5" /><span className="truncate text-lg">{entry.label}</span></span>}
              sub={`≈ ${entry.ext} kg-equivalent`}
              onDec={() => setLoadIdx(Math.max(0, loadIdx - 1))}
              onInc={() => setLoadIdx(Math.min(run.lattice.length - 1, loadIdx + 1))}
              decDisabled={loadIdx === 0}
              incDisabled={loadIdx === run.lattice.length - 1}
            />
            <Stepper label="Reps you did" value={reps} onDec={() => setReps(Math.max(0, reps - 1))} onInc={() => setReps(reps + 1)} />
            <RirPicker value={rir} onChange={setRir} target={isOk(rx) && !free ? rx.rir : null} />
          </Card>
        )}
      </main>

      <div className="sticky bottom-0 z-10 bg-background/95 backdrop-blur">
        {w.undo && (
          <div className="mx-4 mb-2 flex items-center justify-between rounded-lg bg-foreground px-3 py-2 text-sm text-background">
            <span>Set logged</span>
            <button className="flex items-center gap-1 font-semibold underline-offset-2 active:underline" onClick={w.doUndo}><Undo2 className="size-4" />Undo</button>
          </div>
        )}
        {w.restEndsAt && !done && <RestBar endsAt={w.restEndsAt} onSkip={() => w.setRestEndsAt(null)} nextText={nextPreview} />}
        <div className="border-t px-4 pb-2 pt-3">
          {done ? (
            <Button size="lg" className="h-14 w-full text-base" onClick={w.next}>{w.exIdx + 1 >= w.runs.length ? 'Finish workout' : 'Next exercise'}<ChevronRight /></Button>
          ) : rx.status === 'fix' && !free ? (
            <p className="py-3 text-center text-sm text-muted-foreground">Choose an option above to continue</p>
          ) : (
            <div className="flex gap-2">
              {canAsPlanned && (
                <Button variant="secondary" className="h-14 flex-1 flex-col gap-0 text-sm" onClick={() => isOk(rx) && w.logSet(rx.entry.ext, rx.entry.label, rx.reps, rx.rir, true)}>
                  <span className="flex items-center gap-1 font-semibold"><Check className="size-4" />As planned</span>
                  <span className="text-[11px] font-normal opacity-70">{isOk(rx) ? `${rx.reps} reps · ${rx.rir} RIR` : ''}</span>
                </Button>
              )}
              <Button className="h-14 flex-[1.4] text-base" disabled={rir === null} onClick={logCustom}>
                {rir === null ? 'Pick reps left, then log' : 'Log set'}
              </Button>
            </div>
          )}
        </div>
        <TabBar />
      </div>
    </div>
  );
}

function TabBar() {
  const tabs = ['Today', 'Program', 'Progress', 'Settings'];
  return (
    <nav className="grid grid-cols-4 border-t pb-[max(0.25rem,env(safe-area-inset-bottom))] text-center text-xs">
      {tabs.map((t, i) => (
        <div key={t} className={cn('py-2', i === 0 ? 'font-semibold text-foreground' : 'text-muted-foreground/60')}>
          <div className={cn('mx-auto mb-0.5 h-1 w-6 rounded-full', i === 0 ? 'bg-primary' : 'bg-transparent')} />
          {t}
        </div>
      ))}
    </nav>
  );
}

function Summary({ w }: { w: ReturnType<typeof useWorkout> }) {
  return (
    <div className="flex min-h-dvh flex-col px-4 pb-6 pt-[max(1rem,env(safe-area-inset-top))]">
      <h1 className="text-2xl font-bold">Workout done</h1>
      <p className="mb-4 text-sm text-muted-foreground">Here is what changes next time, from what you actually logged.</p>
      <div className="flex-1 space-y-3">
        {w.runs.map((r) => (
          <Card key={r.def.id} className="gap-2 p-4">
            <div className="font-semibold">{r.def.name}</div>
            <div className="text-sm text-muted-foreground">Today: {r.logged.map((l) => `${l.reps}`).join(' / ') || '—'} reps</div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Strength estimate</span>
              <span className="tabular-nums">{r.startE ? `${r.startE.toFixed(1)} → ` : 'new → '}<b>{r.st.e.toFixed(1)}</b></span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-muted px-3 py-2">
              <span className="text-sm text-muted-foreground">Next time, set 1</span>
              <span className="flex items-center gap-2 font-semibold"><BandDots label={nextTime(r).split(' × ')[0] ?? ''} />{nextTime(r)}</span>
            </div>
          </Card>
        ))}
      </div>
      <Button size="lg" variant="outline" className="mt-4 h-12" onClick={w.restart}><ChevronLeft />Try the demo again</Button>
    </div>
  );
}
