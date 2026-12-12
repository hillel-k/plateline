import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Moon, Sun } from 'lucide-react';
import type { FixOption, Prescription } from '@plateline/engine';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { RepsStepper, RirPicker } from '@/components/Bits';
import { cn } from '@/lib/utils';
import { ladderTable, lastTimeText, nextTime, useWorkout, type Run } from '@/lib/useWorkout';
import { DEMO_WORKOUT } from '@/lib/demo';

type Ok = Extract<Prescription, { status: 'ok' | 'matched' | 'expanded' }>;
const isOk = (p: Prescription): p is Ok => p.status === 'ok' || p.status === 'matched' || p.status === 'expanded';

function fixLabel(o: FixOption): { title: string; sub: string } {
  switch (o.kind) {
    case 'widen_range': return { title: `Widen to ${o.range[0]}–${o.range[1]} reps`, sub: `${o.entry.label} × ${o.reps} today` };
    case 'change_rir': return { title: `Aim for ${o.rir} in reserve`, sub: `${o.entry.label} × ${o.reps}` };
    case 'add_increment': return { title: `Add a band near ${o.ext} kg`, sub: 'Fix your gear later; log as if you had it' };
    case 'accept_out_of_range': return { title: `Use ${o.entry.label} × ${o.reps}`, sub: 'Outside your range, no target' };
    case 'recompute_today': return { title: `Closest fit: ${o.entry.label} × ${o.reps}`, sub: 'Ignore the range today' };
  }
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  return now;
}

function Why({ run, rx }: { run: Run; rx: Ok }) {
  const rows = useMemo(() => ladderTable(run), [run]);
  return (
    <Drawer>
      <DrawerTrigger asChild>
        <button className="text-sm text-muted-foreground underline underline-offset-4">Why this</button>
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Why this number</DrawerTitle>
          <DrawerDescription>{rx.explanation}</DrawerDescription>
        </DrawerHeader>
        <div className="space-y-4 px-4 pb-8 text-sm">
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[[run.st.e.toFixed(1), 'strength'], [rx.eSet.toFixed(1), 'this set'], [`${(run.st.f * 100).toFixed(1)}%`, 'lost per set']].map(([v, l]) => (
              <div key={l}><dd className="text-xl font-semibold tabular-nums">{v}</dd><dt className="text-xs text-muted-foreground">{l}</dt></div>
            ))}
          </dl>
          <div>
            <div className="mb-1 text-muted-foreground">Reps possible at {run.target.rir} in reserve</div>
            <div className="divide-y border-y">
              {rows.map((r) => (
                <div key={r.ext} className={cn('flex justify-between py-2', r.label === rx.entry.label && 'font-semibold')}>
                  <span>{r.label}</span>
                  <span className={cn('tabular-nums', !r.inRange && 'text-muted-foreground')}>{r.reps}{r.inRange ? '' : ' (outside range)'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function FixPanel({ rx, onApply, onFree }: { rx: Extract<Prescription, { status: 'fix' }>; onApply: (o: FixOption) => void; onFree: () => void }) {
  const primary = rx.options.find((o) => o.kind === 'widen_range') ?? rx.options.find((o) => o.kind === 'accept_out_of_range');
  const rest = rx.options.filter((o) => o !== primary);
  return (
    <section className="space-y-4 py-5">
      <div>
        <h2 className="text-xl font-semibold">No band fits</h2>
        <p className="mt-1 text-sm text-muted-foreground">{rx.explanation} Your bands jump in large steps here.</p>
      </div>
      {primary && (
        <Button size="lg" className="h-auto w-full flex-col items-start gap-0 py-3" onClick={() => onApply(primary)}>
          <span className="text-base font-semibold">{fixLabel(primary).title}</span>
          <span className="text-xs font-normal opacity-70">{fixLabel(primary).sub}</span>
        </Button>
      )}
      <div className="flex items-center justify-between">
        <button className="text-sm underline underline-offset-4" onClick={onFree}>Just log what I do</button>
        {rest.length > 0 && (
          <Drawer>
            <DrawerTrigger asChild><button className="text-sm text-muted-foreground underline underline-offset-4">Other options</button></DrawerTrigger>
            <DrawerContent>
              <DrawerHeader><DrawerTitle>Other options</DrawerTitle><DrawerDescription>Checked against your current estimate.</DrawerDescription></DrawerHeader>
              <div className="divide-y border-y mx-4 mb-8">
                {rest.map((o, i) => (
                  <button key={i} className="block w-full py-3 text-left active:bg-muted" onClick={() => onApply(o)}>
                    <div className="font-medium">{fixLabel(o).title}</div>
                    <div className="text-sm text-muted-foreground">{fixLabel(o).sub}</div>
                  </button>
                ))}
              </div>
            </DrawerContent>
          </Drawer>
        )}
      </div>
    </section>
  );
}

export function Workout() {
  const w = useWorkout();
  const { run, rx, done } = w;
  const now = useNow();
  const [loadIdx, setLoadIdx] = useState(0);
  const [reps, setReps] = useState(10);
  const [rir, setRir] = useState<number | null>(null);
  const [dark, setDark] = useState(true);
  const [workStart, setWorkStart] = useState(Date.now());
  const [changing, setChanging] = useState(false);
  const j = run.logged.length + 1;
  const lastRow = run.logged[run.logged.length - 1];
  const free = run.forced !== null;

  const key = `${w.exIdx}|${j}|${rx.status}|${isOk(rx) ? `${rx.entry.ext}|${rx.reps}` : ''}|${run.forced?.ext ?? ''}|${run.lattice.length}`;
  useEffect(() => {
    const ext = run.forced?.ext ?? (isOk(rx) ? rx.entry.ext : undefined);
    const idx = ext !== undefined ? run.lattice.findIndex((l) => l.ext === ext) : Math.min(run.lattice.length - 1, 3);
    setLoadIdx(idx < 0 ? 0 : idx);
    setReps(run.forced?.reps ?? (isOk(rx) ? rx.reps : 12));
    setRir(null);
    setChanging(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); }, [dark]);
  useEffect(() => { if (!w.restEndsAt) setWorkStart(Date.now()); }, [w.restEndsAt, w.exIdx]);

  if (w.finished) return <Summary w={w} />;

  const entry = run.lattice[loadIdx]!;
  const calibrating = rx.status === 'calibrate' || free;
  const resting = !!w.restEndsAt && now < w.restEndsAt && !done;
  const restLeft = w.restEndsAt ? Math.max(0, Math.ceil((w.restEndsAt - now) / 1000)) : 0;
  const workSecs = Math.max(0, Math.floor((now - (w.restEndsAt && now >= w.restEndsAt ? w.restEndsAt : workStart)) / 1000));
  const changed =
    lastRow && isOk(rx) && lastRow.plannedReps !== null && (rx.reps !== lastRow.plannedReps || rx.entry.ext !== lastRow.plannedExt)
      ? rx.entry.ext !== lastRow.plannedExt ? `Was ${lastRow.plannedLabel}` : `Was ${lastRow.plannedReps} reps`
      : null;
  const setsLeft = run.def.sets - run.logged.length - (done ? 0 : 1);
  const showFix = rx.status === 'fix' && !free && !done;
  const planned = isOk(rx) && !free ? rx : null;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-5 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <span className="text-sm text-muted-foreground">{DEMO_WORKOUT.name} · {w.exIdx + 1} of {w.runs.length}</span>
        <button onClick={() => setDark(!dark)} aria-label="Toggle theme" className="p-2 text-muted-foreground">{dark ? <Sun className="size-5" /> : <Moon className="size-5" />}</button>
      </header>

      <main className="flex-1 px-5 pb-4">
        <h1 className="mt-2 text-[2rem] font-bold leading-tight tracking-tight">{run.def.name}</h1>
        <p className="text-sm text-muted-foreground">{lastTimeText(run)}</p>

        <div className="mt-5 flex items-end justify-between border-b pb-4">
          <div>
            <div className="text-sm font-medium text-muted-foreground">{done ? 'Done' : resting ? 'Resting' : 'Working'}</div>
            <div className="text-5xl font-semibold tabular-nums leading-none">{done ? '–:––' : mmss(resting ? restLeft : workSecs)}</div>
          </div>
          {resting && <button className="pb-1 text-sm text-muted-foreground underline underline-offset-4" onClick={() => w.setRestEndsAt(null)}>Skip rest</button>}
        </div>

        <div className="border-b py-4">
          <div className="grid grid-cols-3 gap-3">
            {Array.from({ length: run.def.sets }, (_, i) => {
              const row = run.logged[i];
              const cur = i === run.logged.length && !done;
              return (
                <div key={i} className={cn('border-t-2 pt-2', cur ? 'border-foreground' : row ? 'border-foreground/40' : 'border-border')}>
                  <div className={cn('text-xs', cur ? 'font-semibold text-foreground' : 'text-muted-foreground')}>Set {i + 1}</div>
                  <div className={cn('text-2xl font-semibold tabular-nums', !row && 'text-muted-foreground/40')}>{row ? row.reps : '–'}</div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex justify-between text-sm text-muted-foreground">
            <span>{done ? 'All sets done' : `Set ${j} of ${run.def.sets} · ${setsLeft} left after this`}</span>
            {w.undo && <button className="underline underline-offset-4" onClick={w.doUndo}>Undo last</button>}
          </div>
        </div>

        {done ? (
          <section className="py-5">
            <div className="text-sm text-muted-foreground">Next workout, set 1</div>
            <div className="text-2xl font-semibold">{nextTime(run)}</div>
          </section>
        ) : showFix ? (
          <FixPanel rx={rx as Extract<Prescription, { status: 'fix' }>} onApply={w.applyFix} onFree={() => { const a = (rx as Extract<Prescription, { status: 'fix' }>).options.find((o) => o.kind === 'accept_out_of_range'); if (a) w.applyFix(a); }} />
        ) : (
          <section className="space-y-5 py-5">
            <div>
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-muted-foreground">{calibrating ? 'Pick your band' : 'This set'}</span>
                {planned && <Why run={run} rx={planned} />}
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="text-3xl font-bold leading-tight">{entry.label}</span>
                {(changing || calibrating) && (
                  <span className="flex gap-2">
                    <button className="flex size-11 items-center justify-center rounded-full border disabled:opacity-30" disabled={loadIdx === 0} onClick={() => setLoadIdx(loadIdx - 1)} aria-label="Lighter band"><ChevronLeft className="size-5" /></button>
                    <button className="flex size-11 items-center justify-center rounded-full border disabled:opacity-30" disabled={loadIdx === run.lattice.length - 1} onClick={() => setLoadIdx(loadIdx + 1)} aria-label="Heavier band"><ChevronRight className="size-5" /></button>
                  </span>
                )}
              </div>
              <div className="mt-1 flex items-baseline justify-between text-muted-foreground">
                <span>{planned ? `Aim for ${planned.reps} reps, ${planned.rir} in reserve` : calibrating ? 'About 12 reps is a good start' : ''}</span>
                {!calibrating && <button className="text-sm underline underline-offset-4" onClick={() => setChanging(!changing)}>{changing ? 'Keep' : 'Change'}</button>}
              </div>
              {changed && <div className="mt-1 text-sm text-muted-foreground">{changed}, updated from your last set</div>}
              {planned?.status === 'expanded' && <div className="mt-1 text-sm text-muted-foreground">Range widened for this set</div>}
            </div>
            <RepsStepper value={reps} onChange={setReps} />
            <RirPicker value={rir} onChange={setRir} target={planned ? planned.rir : null} />
          </section>
        )}
      </main>

      <div className="sticky bottom-0 border-t bg-background px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        {done ? (
          <Button size="lg" className="h-14 w-full text-base" onClick={w.next}>{w.exIdx + 1 >= w.runs.length ? 'Finish workout' : 'Next exercise'}</Button>
        ) : showFix ? (
          <p className="py-4 text-center text-sm text-muted-foreground">Choose an option above</p>
        ) : (
          <div className="space-y-2">
            <Button size="lg" className="h-14 w-full text-base" disabled={rir === null} onClick={() => rir !== null && w.logSet(entry.ext, entry.label, reps, rir, false)}>
              {rir === null ? 'Select reps left to log' : `Log set ${j}`}
            </Button>
            {planned && (
              <button className="block w-full py-1 text-center text-sm text-muted-foreground underline underline-offset-4" onClick={() => w.logSet(planned.entry.ext, planned.entry.label, planned.reps, planned.rir, true)}>
                Log as planned ({planned.reps} reps, {planned.rir} left)
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Summary({ w }: { w: ReturnType<typeof useWorkout> }) {
  return (
    <div className="flex min-h-dvh flex-col px-5 pb-6 pt-[max(1rem,env(safe-area-inset-top))]">
      <h1 className="text-[2rem] font-bold tracking-tight">Workout done</h1>
      <p className="mb-4 text-sm text-muted-foreground">What changes next time, based on what you logged.</p>
      <div className="flex-1 divide-y border-y">
        {w.runs.map((r) => (
          <div key={r.def.id} className="py-4">
            <div className="font-semibold">{r.def.name}</div>
            <div className="text-sm text-muted-foreground">Today: {r.logged.map((l) => l.reps).join(', ') || '–'} reps</div>
            <div className="mt-2 flex justify-between text-sm">
              <span className="text-muted-foreground">Next time, set 1</span>
              <span className="font-medium">{nextTime(r)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Strength estimate</span>
              <span className="tabular-nums">{r.startE ? `${r.startE.toFixed(1)} → ` : ''}{r.st.e.toFixed(1)}</span>
            </div>
          </div>
        ))}
      </div>
      <Button size="lg" variant="outline" className="mt-4 h-12" onClick={w.restart}>Restart demo</Button>
    </div>
  );
}
