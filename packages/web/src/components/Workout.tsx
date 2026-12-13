import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Check, ChevronLeft, ChevronRight, Moon, Sun } from 'lucide-react';
import type { FixOption, Prescription } from '@plateline/engine';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { EffortPicker, RepsStepper, rirToEffort } from '@/components/Bits';
import { cn } from '@/lib/utils';
import { ladderTable, lastTimeText, loadText, nextTime, useWorkout, type Run } from '@/lib/useWorkout';
import type { DemoExercise } from '@/lib/demo';
import { getProfile } from '@/lib/profile';
import { soundCues } from '@/lib/sound';
import { useTheme } from '@/lib/theme';
import { ExerciseSheet } from '@/components/ExerciseSheet';
import { Mobility } from '@/components/Mobility';
import type { SwapApi } from '@/lib/swap';

type Ok = Extract<Prescription, { status: 'ok' | 'matched' | 'expanded' }>;
const isOk = (p: Prescription): p is Ok => p.status === 'ok' || p.status === 'matched' || p.status === 'expanded';

function fixLabel(o: FixOption): { title: string; sub: string } {
  switch (o.kind) {
    case 'widen_range': return { title: `Widen to ${o.range[0]}–${o.range[1]} reps`, sub: `${o.entry.label} × ${o.reps} today` };
    case 'change_rir': return { title: `Aim for ${o.rir} in reserve`, sub: `${o.entry.label} × ${o.reps}` };
    case 'add_increment': return { title: `I'll get something near ${o.ext} kg`, sub: 'Log as if you had it; fix your gear later' };
    case 'accept_out_of_range': return { title: `Use ${o.entry.label} × ${o.reps}`, sub: 'Outside your range, no target' };
    case 'recompute_today': return { title: `Closest fit: ${o.entry.label} × ${o.reps}`, sub: 'Ignore the range today' };
  }
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function alertRestOver() {
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* unsupported */ }
  soundCues.unlock();
  soundCues.tone(880, 180, 0.2, 0);
  soundCues.tone(880, 180, 0.2, 220);
}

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
        <button className="-my-2 shrink-0 py-2 pl-3 text-sm text-muted-foreground">Why this</button>
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Why this number</DrawerTitle>
          <DrawerDescription>{rx.explanation}</DrawerDescription>
        </DrawerHeader>
        <div className="space-y-4 px-4 pb-8 text-sm">
          <p className="font-medium">You can ignore this number. Log what you actually do and the next targets adapt.</p>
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
                  <span>{loadText(run.def.kind, r.label, r.ext)}</span>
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

function FixPanel({ run, rx, onApply, onFree }: { run: Run; rx: Extract<Prescription, { status: 'fix' }>; onApply: (o: FixOption) => void; onFree: () => void }) {
  const primary = rx.options.find((o) => o.kind === 'widen_range') ?? rx.options.find((o) => o.kind === 'accept_out_of_range');
  const rest = rx.options.filter((o) => o !== primary);
  const t = run.target;
  return (
    <section className="space-y-4 py-5">
      <div>
        <h2 className="text-xl font-semibold">{run.def.kind === 'band' ? "Your bands don't fit today" : "Nothing fits today"}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Nothing you have keeps this set between {t.repMin} and {t.repMax} reps at effort {10 - t.rir}. The steps between your options are too big here.
        </p>
      </div>
      {primary && (
        <Button size="lg" className="h-auto w-full flex-col items-start gap-0 py-3 text-left" onClick={() => onApply(primary)}>
          <span className="text-base font-semibold">
            {primary.kind === 'widen_range' ? `Use ${loadText(run.def.kind, primary.entry.label, primary.entry.ext)}, about ${primary.reps} reps` : fixLabel(primary).title}
          </span>
          <span className="text-xs font-normal opacity-70">
            {primary.kind === 'widen_range' ? `Allows ${primary.range[0]}–${primary.range[1]} reps for this exercise today` : fixLabel(primary).sub}
          </span>
        </Button>
      )}
      <div className="flex items-center justify-between">
        <button className="-my-3 py-3 text-sm underline underline-offset-4" onClick={onFree}>Just log what I do</button>
        {rest.length > 0 && (
          <Drawer>
            <DrawerTrigger asChild><button className="-my-3 py-3 pl-4 text-sm text-muted-foreground underline underline-offset-4">Other options</button></DrawerTrigger>
            <DrawerContent>
              <DrawerHeader><DrawerTitle>Other options</DrawerTitle><DrawerDescription>Each one fits your current strength.</DrawerDescription></DrawerHeader>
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

export function Workout({ name, defs, sessionKey, warmUp = false, onExit, swap }: { name: string; defs: DemoExercise[]; sessionKey?: string; warmUp?: boolean; onExit: (runs: Run[] | null) => void; swap?: SwapApi }) {
  const w = useWorkout(defs, sessionKey, warmUp);
  const [sheet, setSheet] = useState(false);
  const origin = useRef<Record<number, string>>({});
  const { run, rx, done } = w;
  const now = useNow();
  const [loadIdx, setLoadIdx] = useState(0);
  const [reps, setReps] = useState(10);
  const [rir, setRir] = useState<number | null>(null);
  const [dark, toggleTheme] = useTheme();
  const [workStart, setWorkStart] = useState(Date.now());
  const [changing, setChanging] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const j = run.logged.length + 1;
  const free = run.forced !== null;
  const repOnly = run.def.trackLoad === false;

  const key = `${w.exIdx}|${j}|${rx.status}|${isOk(rx) ? `${rx.entry.ext}|${rx.reps}` : ''}|${run.forced?.ext ?? ''}|${run.lattice.length}|${repOnly}`;
  useEffect(() => {
    const ext = run.forced?.ext ?? (isOk(rx) ? rx.entry.ext : undefined);
    const idx = ext !== undefined ? run.lattice.findIndex((l) => l.ext === ext) : Math.min(run.lattice.length - 1, 3);
    setLoadIdx(idx < 0 ? 0 : idx);
    const prev = run.logged[run.logged.length - 1];
    const defaultRep = repOnly
      ? (prev ? prev.reps : Math.round((run.target.repMin + run.target.repMax) / 2))
      : (isOk(rx) ? rx.reps : 12);
    setReps(run.forced?.reps ?? defaultRep);
    setRir(null);
    setChanging(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => { if (!w.restEndsAt) setWorkStart(Date.now()); }, [w.restEndsAt, w.exIdx]);

  const prevResting = useRef(false);
  const restingNow = !!w.restEndsAt && now < w.restEndsAt && !w.done;
  useEffect(() => {
    if (prevResting.current && !restingNow && w.restEndsAt && Date.now() >= w.restEndsAt) if (getProfile().settings.alerts) alertRestOver();
    prevResting.current = restingNow;
  }, [restingNow, w.restEndsAt, w.done]);
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<typeof lock> } }).wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    return () => { lock?.release().catch(() => {}); };
  }, []);

  const anyLogged = w.runs.some((r) => r.logged.length > 0);
  if (w.finished) return <Summary w={w} swap={swap} onExit={onExit} />;
  if (!w.warmUpDone && !anyLogged) {
    return <Mobility minutes={5} workoutName={name} onSkipToWorkout={w.finishWarmUp} onExit={() => onExit(null)} />;
  }

  const entry = run.lattice[Math.min(loadIdx, run.lattice.length - 1)]!;
  const calibrating = !repOnly && (rx.status === 'calibrate' || free);
  const resting = !!w.restEndsAt && now < w.restEndsAt && !done;
  const restLeft = w.restEndsAt ? Math.max(0, Math.ceil((w.restEndsAt - now) / 1000)) : 0;
  const workSecs = Math.max(0, Math.floor((now - (w.restEndsAt && now >= w.restEndsAt ? w.restEndsAt : workStart)) / 1000));
  const setsLeft = run.def.sets - run.logged.length - (done ? 0 : 1);
  const showFix = !repOnly && rx.status === 'fix' && !free && !done;
  const planned = !repOnly && isOk(rx) && !free ? rx : null;
  const prevRow = run.logged[run.logged.length - 1];
  const delta = (() => {
    if (!planned || !prevRow) return null;
    if (planned.entry.ext === prevRow.ext && planned.reps === prevRow.reps) return null;
    const was = `${loadText(run.def.kind, prevRow.label, prevRow.ext)}, ${prevRow.reps} reps`;
    const why = planned.entry.ext < prevRow.ext ? 'Lighter because fatigue builds from set to set.'
      : planned.entry.ext > prevRow.ext ? 'Heavier because your last set felt easier than aimed.'
      : prevRow.rir > planned.rir ? 'Your last set felt easier than aimed.'
      : prevRow.rir < planned.rir ? 'Your last set was harder than aimed.'
      : 'Fatigue builds from set to set.';
    return `Last set: ${was}. ${why}`;
  })();

  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 items-center [@media(max-height:600px)]:hidden justify-between px-5 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <span className="text-sm text-muted-foreground">{name} · {w.exIdx + 1} of {w.runs.length} · about {w.minutesLeft} min left</span>
        <span className="flex items-center">
          {anyLogged && <button onClick={w.finishNow} className="px-3 py-3 text-sm text-muted-foreground">Finish now</button>}
          <button onClick={() => (anyLogged ? setConfirmLeave(true) : onExit(null))} className="px-3 py-3 text-sm text-muted-foreground">Leave</button>
          <button onClick={toggleTheme} aria-label="Toggle theme" className="p-2 text-muted-foreground">{dark ? <Sun className="size-5" /> : <Moon className="size-5" />}</button>
        </span>
      </header>
      {confirmLeave && (
        <div className="mx-5 mt-1 flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
          <span>Discard this workout&apos;s logged sets?</span>
          <span className="flex shrink-0 items-center gap-3">
            <button onClick={() => setConfirmLeave(false)} className="font-medium underline underline-offset-4">Stay</button>
            <button onClick={() => onExit(null)} className="font-semibold text-destructive">Discard</button>
          </span>
        </div>
      )}

      <main className="flex-1 overflow-y-auto px-5 pb-2">
        <div className="mt-2 flex gap-1.5" role="img" aria-label={`Exercise ${w.exIdx + 1} of ${w.runs.length}`}>
          {w.runs.map((r, i) => (
            <div key={r.def.id} className={cn('h-1 flex-1 rounded-full', i < w.exIdx ? 'bg-foreground/50' : i === w.exIdx ? 'bg-foreground' : 'bg-border')} />
          ))}
        </div>
        <div className="mt-3 flex items-start justify-between gap-2 [@media(max-height:700px)]:mt-2">
          <h1 className="text-[2rem] font-bold leading-tight tracking-tight [@media(max-height:700px)]:text-2xl">
            {swap ? <button className="text-left" onClick={() => setSheet(true)} aria-label={`${run.def.name}, details and swap`}>{run.def.name}</button> : run.def.name}
          </h1>
          {swap && <button onClick={() => setSheet(true)} aria-label="Swap exercise" className="-mr-2 mt-1 shrink-0 p-2 text-muted-foreground"><ArrowLeftRight className="size-5" /></button>}
        </div>
        {swap && (
          <ExerciseSheet
            id={run.def.id} open={sheet} onOpenChange={setSheet} session
            api={{ ...swap, restore: (id) => { swap.restore(id); const nd = swap.make(run.def, id); if (nd) w.replaceCurrent(nd); } }} canSwap={run.logged.length === 0}
            onPick={(to, always) => {
              const nd = swap.make(run.def, to);
              if (!nd) return;
              const from = origin.current[w.exIdx] ?? run.def.id;
              origin.current[w.exIdx] = from;
              if (always) swap.always(from, to);
              w.replaceCurrent(nd);
            }}
          />
        )}
        <p className="text-sm text-muted-foreground [@media(max-height:600px)]:hidden">{repOnly ? 'Rep & control focus · bodyweight' : lastTimeText(run)}</p>
        {run.def.cue && <p className="mt-2 text-sm leading-snug text-muted-foreground/80 [@media(max-height:700px)]:hidden">{run.def.cue}</p>}

        <div className="mt-5 flex items-end justify-between border-b pb-4 [@media(max-height:700px)]:mt-3 [@media(max-height:700px)]:pb-3">
          <div>
            <div className="text-sm font-medium text-muted-foreground">{done ? 'Done' : resting ? 'Resting' : 'Working'}</div>
            <div className={cn('text-5xl font-semibold tabular-nums leading-none [@media(max-height:700px)]:text-4xl', resting && restLeft <= 5 && 'animate-pulse')}>{done ? '–:––' : mmss(resting ? restLeft : workSecs)}</div>
            {resting && planned && <div className="mt-2 text-sm text-muted-foreground">Next: {planned.reps} reps, {loadText(run.def.kind, planned.entry.label, planned.entry.ext)}</div>}
          </div>
          {resting && (
            <div className="flex items-center gap-2 text-sm">
              <button onClick={() => w.adjustRest(-15)} className="h-10 min-w-12 rounded-lg border px-3 tabular-nums active:bg-muted/50" aria-label="15 seconds less rest">−15</button>
              <button onClick={() => w.adjustRest(15)} className="h-10 min-w-12 rounded-lg border px-3 tabular-nums active:bg-muted/50" aria-label="15 seconds more rest">+15</button>
              <button className="-my-3 py-3 pl-2 text-muted-foreground underline underline-offset-4" onClick={() => w.setRestEndsAt(null)}>Skip</button>
            </div>
          )}
        </div>

        <div className="border-b py-4 [@media(max-height:700px)]:py-2">
          <div className="grid grid-cols-3 gap-3">
            {Array.from({ length: run.def.sets }, (_, i) => {
              const row = run.logged[i];
              const cur = i === run.logged.length && !done;
              return (
                <div key={i} className={cn('border-t-2 pt-2', cur ? 'border-foreground' : row ? 'border-foreground/40' : 'border-border')}>
                  <div className={cn('text-xs', cur ? 'font-semibold text-foreground' : 'text-muted-foreground')}>Set {i + 1}</div>
                  <div className={cn('text-2xl font-semibold tabular-nums [@media(max-height:700px)]:text-xl', !row && 'text-muted-foreground/40')}>{row ? row.reps : '–'}</div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex justify-between text-sm text-muted-foreground">
            <span>{done ? 'All sets done' : `Set ${j} of ${run.def.sets} · ${setsLeft} left after this`}</span>
            {!done && <button onClick={w.skipCurrent} className="-my-3 py-3 pl-4 underline underline-offset-4">{run.logged.length > 0 ? 'Stop this exercise' : 'Skip exercise'}</button>}
            {w.undo && <button className="underline underline-offset-4" onClick={w.doUndo}>Undo last</button>}
          </div>
        </div>

        {done ? (
          <section className="py-5">
            <div className="text-sm text-muted-foreground">Next workout, set 1</div>
            <div className="text-2xl font-semibold">{repOnly ? `${run.target.repMin}–${run.target.repMax} reps at effort ${rirToEffort(run.target.rir)}` : nextTime(run)}</div>
          </section>
        ) : showFix ? (
          <FixPanel run={run} rx={rx as Extract<Prescription, { status: 'fix' }>} onApply={w.applyFix} onFree={() => { const a = (rx as Extract<Prescription, { status: 'fix' }>).options.find((o) => o.kind === 'accept_out_of_range'); if (a) w.applyFix(a); }} />
        ) : (
          <section className="space-y-4 py-4 [@media(min-height:760px)]:space-y-6 [@media(min-height:760px)]:py-5">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="text-xl font-semibold leading-snug">
                  {repOnly
                    ? `Aim for ${run.target.repMin}–${run.target.repMax} reps at effort ${rirToEffort(run.target.rir)}`
                    : planned
                      ? `Aim for ${planned.reps} reps at effort ${rirToEffort(planned.rir)}`
                      : calibrating
                        ? (free ? 'Log what you do' : 'First time on this exercise')
                        : ''}
                </div>
                {planned && <Why run={run} rx={planned} />}
              </div>
              <div className="mt-0.5 flex items-center justify-between text-sm text-muted-foreground">
                <span>{repOnly ? 'Track reps and control (no kg needed)' : calibrating && !free ? '' : loadText(run.def.kind, entry.label, entry.ext)}</span>
                {!calibrating && !repOnly && <button className="-my-3 py-3 pl-4 text-sm text-muted-foreground" onClick={() => setChanging(!changing)}>{changing ? 'Keep' : run.def.kind === 'band' ? 'Change band' : 'Change load'}</button>}
              </div>
              {calibrating && !free && <p className="mt-1 text-sm text-muted-foreground">Pick a {run.def.kind === 'band' ? 'band' : 'load'} you can do about 12 reps with, then log it. This sets your starting point.</p>}
              {delta && <p className="mt-1 text-sm text-muted-foreground">{delta}</p>}
              {(changing || calibrating) && !repOnly && (
                <div className="mt-3 flex items-center justify-between gap-2">
                  <button className="flex size-11 items-center justify-center rounded-full border disabled:opacity-30" disabled={loadIdx === 0} onClick={() => setLoadIdx(loadIdx - 1)} aria-label="Lighter band"><ChevronLeft className="size-5" /></button>
                  <span className="text-center font-medium">{entry.label}</span>
                  <button className="flex size-11 items-center justify-center rounded-full border disabled:opacity-30" disabled={loadIdx === run.lattice.length - 1} onClick={() => setLoadIdx(loadIdx + 1)} aria-label="Heavier band"><ChevronRight className="size-5" /></button>
                </div>
              )}
            </div>
            <RepsStepper value={reps} onChange={setReps} />
            <EffortPicker rir={rir} onChange={setRir} targetRir={planned ? planned.rir : run.target.rir} />
          </section>
        )}
      </main>

      <div className={cn('shrink-0 h-[88px] bg-background px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3', (done || rir !== null) && !showFix && 'border-t')}>
        {(done || rir !== null) && !showFix && (done ? (
          <Button size="lg" className="h-14 w-full text-base" onClick={w.next}>{w.exIdx + 1 >= w.runs.length ? 'Finish workout' : 'Next exercise'}</Button>
        ) : (
          <Button size="lg" className="h-14 w-full text-base" onClick={() => { if (rir !== null) { soundCues.unlock(); w.logSet(repOnly ? 0 : entry.ext, repOnly ? 'Bodyweight' : entry.label, reps, rir, false); } }}>
            {j >= run.def.sets ? 'Finish exercise' : 'Next set'}
          </Button>
        ))}
      </div>
    </div>
  );
}

function Summary({ w, swap, onExit }: { w: ReturnType<typeof useWorkout>; swap?: SwapApi; onExit: (runs: Run[] | null) => void }) {
  const [stepped, setStepped] = useState<Record<string, boolean>>({});
  return (
    <div className="flex h-full flex-col overflow-y-auto px-5 pb-6 pt-[max(1rem,env(safe-area-inset-top))]">
      <h1 className="text-[2rem] font-bold tracking-tight">Workout done</h1>
      <p className="mb-4 text-sm text-muted-foreground">What changes next time, based on what you logged.</p>
      <div className="flex-1 divide-y border-y">
        {w.runs.filter((r) => r.logged.length > 0).map((r) => {
          const repOnly = r.def.trackLoad === false;
          const nextEx = swap?.nextOf?.(r.def.id);
          const readyToStepUp = !!nextEx && r.logged.some((l) => l.reps >= r.target.repMax && l.rir <= r.target.rir + 1);
          const isStepped = !!stepped[r.def.id];
          return (
            <div key={r.def.id} className="py-4">
              <div className="font-semibold">{r.def.name}</div>
              <div className="text-sm text-muted-foreground">Today: {r.logged.map((l) => l.reps).join(', ') || '–'} reps</div>
              <div className="mt-2 flex justify-between text-sm">
                <span className="text-muted-foreground">Next time, set 1</span>
                <span className="font-medium">
                  {repOnly ? `${r.target.repMin}–${r.target.repMax} reps at effort ${rirToEffort(r.target.rir)}` : nextTime(r)}
                </span>
              </div>
              {!repOnly && !r.startE && <p className="mt-1 text-sm text-muted-foreground">First time: targets are rough until you have done this twice.</p>}
              {readyToStepUp && nextEx && swap && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-xs">
                  <span>Cleared {r.target.repMax}+ reps — ready for <strong>{nextEx.name}</strong></span>
                  <button
                    type="button"
                    disabled={isStepped}
                    onClick={() => {
                      swap.always(r.def.id, nextEx.id);
                      setStepped((s) => ({ ...s, [r.def.id]: true }));
                    }}
                    className={cn('inline-flex shrink-0 items-center gap-1 font-semibold underline underline-offset-4', isStepped && 'no-underline text-emerald-600 dark:text-emerald-400')}
                  >
                    {isStepped ? <><Check className="size-3.5" />Stepped up</> : 'Step up'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <Button size="lg" className="mt-4 h-14 text-base" onClick={() => onExit(w.runs)}>Done</Button>
    </div>
  );
}
