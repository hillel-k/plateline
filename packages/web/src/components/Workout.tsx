import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeftRight, Bell, Check, ChevronLeft, ChevronRight, LogOut, Smartphone, Trophy, Volume2, VolumeX } from 'lucide-react';
import { postureTipFor, SEED_BY_ID, type FixOption, type Prescription } from '@plateline/engine';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { EffortPicker, RepsStepper, rirToEffort } from '@/components/Bits';
import { cn } from '@/lib/utils';
import { ladderTable, lastTimeText, loadText, nextTime, useWorkout, type Run } from '@/lib/useWorkout';
import type { DemoExercise } from '@/lib/demo';
import { soundCues } from '@/lib/sound';
import { haptic } from '@/lib/haptics';
import { tts, useTtsMuted } from '@/lib/tts';
import { useKeepScreenOn, useWakeLock } from '@/lib/wakeLock';
import { askPermission, remindersSupported } from '@/lib/reminders';
import {
  cancelWorkoutTimer,
  clearWorkoutNotification,
  scheduleWorkoutTimer,
  showWorkoutNotification,
  updateMediaSession,
} from '@/lib/workoutNotify';
import { ExerciseSheet } from '@/components/ExerciseSheet';
import { Mobility } from '@/components/Mobility';
import { buildWarmup } from '@plateline/engine';
import { getProfile } from '@/lib/profile';
import { MuscleMap } from '@/components/MuscleMap';
import { ExerciseVisual } from '@/components/ExerciseVisual';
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

function alertRestOver(muted: boolean) {
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* unsupported */ }
  if (muted) return;
  soundCues.unlock();
  soundCues.doubleDing();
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

export function Workout({ name, defs, sessionKey, warmUp = false, onSave, onExit, swap, startedAt, backRef }: { /** set while the workout is open: handles the phone's back button, true if the workout stays */ backRef?: { current: (() => boolean) | null }; name: string; defs: DemoExercise[]; sessionKey?: string; warmUp?: boolean; onSave?: (runs: Run[]) => void; onExit: (runs: Run[] | null) => void; swap?: SwapApi; startedAt?: number }) {
  const w = useWorkout(defs, sessionKey, warmUp);
  // rotates with the number of days trained; fixed once the workout is open
  const [warmUpSteps] = useState(() => buildWarmup(new Set(Object.values(getProfile().history).flat().map((h) => h.d)).size));
  const [sheet, setSheet] = useState(false);
  const origin = useRef<Record<number, string>>({});
  const { run, rx, done } = w;
  const now = useNow();
  const [loadIdx, setLoadIdx] = useState(0);
  const [reps, setReps] = useState(10);
  const [rir, setRir] = useState<number | null>(null);
  const [muted, toggleMute] = useTtsMuted();
  const [keepScreenOn, toggleKeepScreenOn] = useKeepScreenOn();
  const [notifPerm, setNotifPerm] = useState<NotificationPermission>(() => (remindersSupported() ? Notification.permission : 'denied'));
  const [workStart, setWorkStart] = useState(Date.now());
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  /** the figure shows before the first set, then folds away to make room for logging */
  const [figure, setFigure] = useState<boolean | null>(null);
  useEffect(() => setFigure(null), [run.def.id]);
  const showFigure = figure ?? run.logged.length === 0;
  useEffect(() => { if (!confirmLeave) setConfirmDiscard(false); }, [confirmLeave]);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => { if (!w.restEndsAt) setWorkStart(Date.now()); }, [w.restEndsAt, w.exIdx]);

  const prevResting = useRef(false);
  const restingNow = !!w.restEndsAt && now < w.restEndsAt && !w.done;
  const anyLogged = w.runs.some((r) => r.logged.length > 0);
  const inMainWorkout = !w.finished && (w.warmUpDone || anyLogged);
  const nextLabel = isOk(rx) && !free && !repOnly
    ? `Next: ${rx.reps} reps, ${loadText(run.def.kind, rx.entry.label, rx.entry.ext)}`
    : `Set ${j} of ${run.def.sets}`;

  // Background audio keepalive + Service Worker notification action bridge
  useEffect(() => {
    if (!inMainWorkout || w.done) {
      soundCues.setBackgroundKeepAlive(false);
      updateMediaSession('', '', false);
      if (w.finished) void clearWorkoutNotification();
      return;
    }
    soundCues.setBackgroundKeepAlive(true);
    const onSwMsg = (e: MessageEvent) => {
      if (e.data?.type !== 'WORKOUT_NOTIFICATION_ACTION') return;
      if (e.data.action === 'skip-rest') w.setRestEndsAt(null);
      else if (e.data.action === 'add-15') w.adjustRest(15);
    };
    navigator.serviceWorker?.addEventListener('message', onSwMsg);
    return () => {
      navigator.serviceWorker?.removeEventListener('message', onSwMsg);
    };
  }, [inMainWorkout, w.done, w.finished, w.setRestEndsAt, w.adjustRest]);

  useEffect(() => () => {
    soundCues.setBackgroundKeepAlive(false);
    updateMediaSession('', '', false);
    void clearWorkoutNotification();
  }, []);

  // State change dings + SW rest timer scheduling
  useEffect(() => {
    if (!inMainWorkout) {
      prevResting.current = restingNow;
      return;
    }
    const alertsOn = getProfile().settings.alerts;
    if (!prevResting.current && restingNow && w.restEndsAt) {
      if (alertsOn && !muted) {
        soundCues.unlock();
        soundCues.ding();
      }
      scheduleWorkoutTimer(w.restEndsAt, `${run.def.name} · Go!`, nextLabel);
      void showWorkoutNotification({
        title: `Resting · ${mmss(Math.max(0, Math.ceil((w.restEndsAt - Date.now()) / 1000)))}`,
        body: `${run.def.name} — ${nextLabel}`,
        resting: true,
        alert: false,
      });
    } else if (prevResting.current && !restingNow) {
      cancelWorkoutTimer();
      const expired = !!w.restEndsAt && Date.now() >= w.restEndsAt;
      if (alertsOn) {
        if (expired) alertRestOver(muted);
        else if (!muted) { soundCues.unlock(); soundCues.ding(); }
      }
      void showWorkoutNotification({
        title: `${run.def.name} · Working`,
        body: `Set ${j} of ${run.def.sets}`,
        resting: false,
        alert: true,
      });
    }
    prevResting.current = restingNow;
  }, [restingNow, w.restEndsAt, inMainWorkout, muted, run.def.name, run.def.sets, j, nextLabel]);

  // Live timer updates to Android notification & MediaSession
  const lastNotifTick = useRef(0);
  useEffect(() => {
    if (!inMainWorkout || w.done) return;
    const sec = Math.floor(now / 1000);
    if (sec === lastNotifTick.current) return;
    lastNotifTick.current = sec;

    const restSec = w.restEndsAt ? Math.max(0, Math.ceil((w.restEndsAt - now) / 1000)) : 0;
    const workSec = Math.max(0, Math.floor((now - (w.restEndsAt && now >= w.restEndsAt ? w.restEndsAt : workStart)) / 1000));
    const stateTitle = restingNow ? `Resting · ${mmss(restSec)}` : `Working · ${mmss(workSec)}`;

    updateMediaSession(stateTitle, `${run.def.name} · Set ${j}/${run.def.sets}`, true);

    const step = restingNow ? 2 : 10;
    if (sec % step === 0 && notifPerm === 'granted') {
      void showWorkoutNotification({
        title: `${run.def.name} · ${stateTitle}`,
        body: restingNow ? nextLabel : `Set ${j} of ${run.def.sets}`,
        resting: restingNow,
        alert: false,
      });
    }
  }, [now, inMainWorkout, w.done, restingNow, w.restEndsAt, workStart, run.def.name, run.def.sets, j, nextLabel, notifPerm]);

  useWakeLock(keepScreenOn && !w.finished);

  const spokenExKey = useRef<string | null>(null);
  useEffect(() => {
    if (!inMainWorkout || done) return;
    const exKey = `${w.exIdx}:${run.def.id}`;
    if (spokenExKey.current === exKey) return;
    spokenExKey.current = exKey;
    tts.speak(run.def.name);
  }, [inMainWorkout, done, w.exIdx, run.def.id, run.def.name]);
  useEffect(() => () => tts.stop(), []);

  useEffect(() => {
    if (!backRef) return;
    // back never throws away logged sets: it asks, the same as the exit button
    backRef.current = () => {
      if (w.finished) { onExit(w.runs); return false; }
      if (!anyLogged) { onExit(null); return false; }
      setConfirmLeave(true);
      return true;
    };
    return () => { backRef.current = null; };
  });

  if (w.finished) {
    return (
      <SummaryBoundary onFallback={() => onExit(w.runs)}>
        <Summary w={w} swap={swap} onSave={onSave} onExit={onExit} startedAt={startedAt} />
      </SummaryBoundary>
    );
  }
  if (!w.warmUpDone && !anyLogged) {
    return <Mobility steps={warmUpSteps} workoutName={name} onFinish={w.finishWarmUp} onSkip={w.finishWarmUp} onExit={() => onExit(null)} />;
  }

  const entry = run.lattice[Math.min(loadIdx, run.lattice.length - 1)]!;
  const calibrating = !repOnly && (rx.status === 'calibrate' || free);
  const resting = !!w.restEndsAt && now < w.restEndsAt && !done;
  const restLeft = w.restEndsAt ? Math.max(0, Math.ceil((w.restEndsAt - now) / 1000)) : 0;
  const workSecs = Math.max(0, Math.floor((now - (w.restEndsAt && now >= w.restEndsAt ? w.restEndsAt : workStart)) / 1000));
  const setsLeft = run.def.sets - run.logged.length - (done ? 0 : 1);
  const showFix = !repOnly && rx.status === 'fix' && !free && !done;
  const planned = !repOnly && isOk(rx) && !free ? rx : null;

  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 items-center [@media(max-height:600px)]:hidden justify-between px-5 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <span className="text-sm text-muted-foreground">{name} · {w.exIdx + 1} of {w.runs.length} · about {w.minutesLeft} min left</span>
        <span className="flex items-center">
          {remindersSupported() && notifPerm === 'default' && (
            <button
              onClick={() => { void askPermission().then(setNotifPerm); }}
              aria-label="Enable timer notifications"
              className="p-2 text-muted-foreground"
            >
              <Bell className="size-5" />
            </button>
          )}
          <button
            onClick={toggleKeepScreenOn}
            aria-label={keepScreenOn ? 'Keep screen on: ON' : 'Keep screen on: OFF'}
            title={keepScreenOn ? 'Screen stays on during workout' : 'Screen auto-lock allowed'}
            className={cn('p-2', keepScreenOn ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground')}
          >
            <Smartphone className="size-5" />
          </button>
          <button onClick={toggleMute} aria-label={muted ? 'Unmute voice' : 'Mute voice'} className="p-2 text-muted-foreground">{muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}</button>
          <button
            onClick={() => setConfirmLeave((v) => !v)}
            aria-label="Leave or finish workout"
            aria-expanded={confirmLeave}
            className="-mr-1 p-2 text-destructive"
          >
            <LogOut className="size-5" />
          </button>
        </span>
      </header>
      {confirmLeave && (
        <div className="mx-5 mt-1 flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
          <span className="font-medium">{confirmDiscard ? 'Delete logged sets?' : 'End workout?'}</span>
          <span className="flex shrink-0 items-center gap-3">
            <button onClick={() => setConfirmLeave(false)} className="text-muted-foreground underline underline-offset-4">Cancel</button>
            {anyLogged && <button onClick={() => { setConfirmLeave(false); w.finishNow(); }} className="font-semibold text-foreground underline underline-offset-4">Save &amp; finish</button>}
            <button onClick={() => { if (anyLogged && !confirmDiscard) setConfirmDiscard(true); else onExit(null); }} className="font-semibold text-destructive">{!anyLogged ? 'Leave' : confirmDiscard ? 'Yes, delete' : 'Discard'}</button>
          </span>
        </div>
      )}

      <main className="flex-1 overflow-y-auto px-5 pb-2">
        <div className="mt-2 flex gap-1.5" role="img" aria-label={`Exercise ${w.exIdx + 1} of ${w.runs.length}`}>
          {w.runs.map((r, i) => (
            <div key={r.def.id} className={cn('h-1 flex-1 rounded-full', i < w.exIdx ? 'bg-foreground/50' : i === w.exIdx ? 'bg-foreground' : 'bg-border')} />
          ))}
        </div>
        <div className="mt-3 rounded-xl border bg-card p-4 [@media(max-height:700px)]:mt-2 [@media(max-height:700px)]:p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h1 className="text-2xl font-bold leading-tight tracking-tight [@media(max-height:700px)]:text-xl">
                  {swap ? <button className="text-left" onClick={() => setSheet(true)} aria-label={`${run.def.name}, details and swap`}>{run.def.name}</button> : run.def.name}
                </h1>
                {swap && <button onClick={() => setSheet(true)} aria-label="Swap exercise" className="shrink-0 p-1 text-muted-foreground"><ArrowLeftRight className="size-4" /></button>}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{repOnly ? 'Rep & control focus · bodyweight' : lastTimeText(run)}</p>
            </div>

            <div className={cn(
              'shrink-0 rounded-lg border px-3 py-2 text-right transition-colors',
              done
                ? 'border-border bg-muted/30'
                : resting
                  ? 'border-amber-500/40 bg-amber-500/10'
                  : 'border-emerald-500/40 bg-emerald-500/10',
            )}>
              <div className={cn(
                'flex items-center justify-end gap-1.5 text-[10px] font-semibold uppercase tracking-wider',
                done
                  ? 'text-muted-foreground'
                  : resting
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400',
              )}>
                <span className={cn(
                  'inline-block size-1.5 rounded-full',
                  done ? 'bg-muted-foreground' : resting ? 'bg-amber-500' : 'bg-emerald-500',
                )} />
                {done ? 'Done' : resting ? 'Resting' : 'Working'}
              </div>
              <div className={cn(
                'mt-0.5 text-2xl font-bold tabular-nums leading-none',
                done
                  ? 'text-muted-foreground'
                  : resting
                    ? (restLeft <= 5 ? 'animate-pulse text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400')
                    : 'text-emerald-600 dark:text-emerald-400',
              )}>
                {done ? '–:––' : mmss(resting ? restLeft : workSecs)}
              </div>
            </div>
          </div>

          {resting && (
            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs">
              <span className="truncate text-muted-foreground">
                {planned ? `Next: ${planned.reps} reps, ${loadText(run.def.kind, planned.entry.label, planned.entry.ext)}` : 'Rest'}
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                <button onClick={() => w.adjustRest(-15)} className="h-7 rounded-md border border-amber-500/30 bg-background/80 px-2 font-medium tabular-nums active:bg-muted/50" aria-label="15 seconds less rest">−15</button>
                <button onClick={() => w.adjustRest(15)} className="h-7 rounded-md border border-amber-500/30 bg-background/80 px-2 font-medium tabular-nums active:bg-muted/50" aria-label="15 seconds more rest">+15</button>
                <button className="pl-1 font-medium text-muted-foreground underline underline-offset-4" onClick={() => w.setRestEndsAt(null)}>Skip</button>
              </div>
            </div>
          )}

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

          {!done && (
            <div className="[@media(max-height:600px)]:hidden">
              {showFigure && (
                <div className="mt-3">
                  <ExerciseVisual id={run.def.id} name={run.def.name} compact />
                </div>
              )}
              {run.logged.length > 0 && (
                <button type="button" aria-expanded={showFigure} onClick={() => setFigure(!showFigure)} className="-mb-2 mt-1 py-2 text-xs text-muted-foreground underline underline-offset-4">
                  {showFigure ? 'Hide form' : 'Show form'}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="border-b py-2.5">
          <div className="grid grid-cols-3 gap-3">
            {Array.from({ length: run.def.sets }, (_, i) => {
              const row = run.logged[i];
              const cur = i === run.logged.length && !done;
              return (
                <div key={i} className={cn('border-t-2 pt-2', cur ? 'border-foreground' : row ? 'border-foreground/40' : 'border-border')}>
                  <div className={cn('text-xs', cur ? 'font-semibold text-foreground' : 'text-muted-foreground')}>Set {i + 1}</div>
                  <div className={cn('text-xl font-semibold tabular-nums', !row && 'text-muted-foreground/40')}>{row ? row.reps : '–'}</div>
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
          <section className="space-y-3 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="text-base font-semibold leading-snug">
                {repOnly
                  ? `Target: ${run.target.repMin}–${run.target.repMax} reps · Effort ${rirToEffort(run.target.rir)}`
                  : planned
                    ? `Target: ${planned.reps} reps · ${loadText(run.def.kind, entry.label, entry.ext)} · Effort ${rirToEffort(planned.rir)}`
                    : calibrating
                      ? (free ? 'Log what you do' : 'First time · pick starting load')
                      : ''}
              </div>
              {planned && <Why run={run} rx={planned} />}
            </div>
            {calibrating && !repOnly && (
              <div className="flex items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2">
                <button className="flex size-10 items-center justify-center rounded-full border disabled:opacity-30" disabled={loadIdx === 0} onClick={() => setLoadIdx(loadIdx - 1)} aria-label="Lighter load"><ChevronLeft className="size-4" /></button>
                <span className="text-center text-sm font-medium">{entry.label}</span>
                <button className="flex size-10 items-center justify-center rounded-full border disabled:opacity-30" disabled={loadIdx === run.lattice.length - 1} onClick={() => setLoadIdx(loadIdx + 1)} aria-label="Heavier load"><ChevronRight className="size-4" /></button>
              </div>
            )}
          </section>
        )}
        {(run.def.cue || getProfile().posture) && (
          <div className="pb-3 [@media(max-height:600px)]:hidden">
            <Drawer>
              <DrawerTrigger asChild>
                <button className="flex w-full items-center justify-between rounded-xl border bg-card px-4 py-2.5 text-left text-xs font-medium text-muted-foreground active:bg-muted/50">
                  <span>Execution &amp; posture cues</span>
                  <ChevronRight className="size-4" />
                </button>
              </DrawerTrigger>
              <DrawerContent>
                <DrawerHeader>
                  <DrawerTitle>{run.def.name}</DrawerTitle>
                  <DrawerDescription>Execution and posture cues</DrawerDescription>
                </DrawerHeader>
                <div className="space-y-3 px-4 pb-8 text-sm leading-relaxed">
                  {run.def.cue && (
                    <div className="rounded-xl border bg-card p-3.5">
                      <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Execution</div>
                      <p className="mt-1 text-foreground">{run.def.cue}</p>
                    </div>
                  )}
                  {getProfile().posture && (
                    <div className="rounded-xl border bg-card p-3.5">
                      <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Shoulders &amp; APT</div>
                      <p className="mt-1 text-foreground">{postureTipFor(SEED_BY_ID[run.def.id] ?? {})}</p>
                    </div>
                  )}
                </div>
              </DrawerContent>
            </Drawer>
          </div>
        )}

      </main>

      {!showFix && (
        <div className="shrink-0 space-y-2.5 border-t bg-background px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5">
          {done ? (
            <Button size="lg" className="h-14 w-full text-base" onClick={() => { tts.unlock(); w.next(); }}>{w.exIdx + 1 >= w.runs.length ? 'Finish workout' : 'Next exercise'}</Button>
          ) : (
            <>
              <RepsStepper value={reps} onChange={setReps} />
              <EffortPicker rir={rir} onChange={setRir} targetRir={planned ? planned.rir : run.target.rir} />
              <Button size="lg" disabled={rir === null} className="h-12 w-full text-base disabled:bg-muted disabled:text-muted-foreground" onClick={() => { if (rir !== null) { soundCues.unlock(); tts.unlock(); w.logSet(repOnly ? 0 : entry.ext, repOnly ? 'Bodyweight' : entry.label, reps, rir, false); } }}>
                {rir === null ? 'Pick your effort' : j >= run.def.sets ? (w.exIdx + 1 >= w.runs.length ? 'Finish workout' : 'Next exercise') : 'Next set'}
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

class SummaryBoundary extends Component<{ onFallback: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex h-full flex-col items-center justify-center px-6 text-center">
        <div className="flex size-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <Trophy className="size-7" />
        </div>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">Workout complete!</h1>
        <p className="mt-1 text-sm text-muted-foreground">Your logged sets are saved.</p>
        <Button size="lg" className="mt-6 h-14 w-full text-base" onClick={this.props.onFallback}>Back to program</Button>
      </div>
    );
  }
}

function ConfettiBurst() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [alive, setAlive] = useState(true);

  useEffect(() => {
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const canvas = ref.current;
    if (reduced || !canvas) { setAlive(false); return; }

    const w = canvas.clientWidth || 360;
    const h = canvas.clientHeight || 480;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) { setAlive(false); return; }
    ctx.scale(dpr, dpr);

    const colors = ['#10b981', '#38bdf8', '#f59e0b', '#a855f7', '#f43f5e', '#facc15'];
    const particles = Array.from({ length: 36 }, (_, i) => {
      const angle = -Math.PI / 2 + ((i / 35) - 0.5) * 1.9 + (Math.random() - 0.5) * 0.25;
      const speed = 220 + Math.random() * 240;
      return {
        x: w / 2,
        y: 88,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 5 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 10,
        color: colors[i % colors.length]!,
      };
    });

    const start = performance.now();
    const duration = 1400;
    let raf = 0;

    const frame = (now: number) => {
      const t = (now - start) / 1000;
      const p = (now - start) / duration;
      if (p >= 1) { setAlive(false); return; }
      ctx.clearRect(0, 0, w, h);
      const alpha = p > 0.65 ? 1 - (p - 0.65) / 0.35 : 1;
      ctx.globalAlpha = Math.max(0, alpha);
      for (const pt of particles) {
        const px = pt.x + pt.vx * t * 0.92;
        const py = pt.y + pt.vy * t + 0.5 * 560 * t * t;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(pt.rot + pt.vr * t);
        ctx.fillStyle = pt.color;
        ctx.fillRect(-pt.size / 2, -pt.size * 0.32, pt.size, pt.size * 0.64);
        ctx.restore();
      }
      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (!alive) return null;
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 z-20 size-full" />;
}

function Summary({ w, swap, onSave, onExit, startedAt }: { w: ReturnType<typeof useWorkout>; swap?: SwapApi; onSave?: (runs: Run[]) => void; onExit: (runs: Run[] | null) => void; startedAt?: number }) {
  const [stepped, setStepped] = useState<Record<string, boolean>>({});
  const completedRuns = useMemo(() => w.runs.filter((r) => r.logged.length > 0), [w.runs]);
  const totalSets = useMemo(() => completedRuns.reduce((n, r) => n + r.logged.length, 0), [completedRuns]);
  const totalReps = useMemo(() => completedRuns.reduce((n, r) => n + r.logged.reduce((s, l) => s + l.reps, 0), 0), [completedRuns]);
  const mins = startedAt ? Math.max(1, Math.round((Date.now() - startedAt) / 60000)) : null;
  const trainedMuscles = useMemo(
    () => completedRuns.map((r) => ({ muscles: SEED_BY_ID[r.def.id]?.muscles ?? [] })).filter((m) => m.muscles.length > 0),
    [completedRuns],
  );
  const progressCount = useMemo(
    () => completedRuns.filter((r) => r.def.trackLoad !== false && r.startE && r.st.e > r.startE + 0.05).length,
    [completedRuns],
  );

  useEffect(() => {
    onSave?.(w.runs);
    soundCues.milestone();
    haptic(40);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative flex h-full flex-col">
      {completedRuns.length > 0 && <ConfettiBurst />}
      <div className="flex-1 overflow-y-auto px-5 pb-6 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
            <Trophy className="size-6" />
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight">Congratulations!</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {completedRuns.length > 0
              ? (progressCount > 0
                ? `Workout complete — ${progressCount} ${progressCount === 1 ? 'exercise' : 'exercises'} progressed!`
                : 'Workout complete — your progress is saved.')
              : 'Session ended — no sets were logged.'}
          </p>
          {completedRuns.length > 0 && (
            <dl className="mt-4 grid grid-cols-4 gap-2 border-t border-emerald-500/20 pt-3 text-center">
              {[
                [completedRuns.length, 'Moves'],
                [totalSets, 'Sets'],
                [totalReps, 'Reps'],
                [mins ?? '–', 'Min'],
              ].map(([v, l]) => (
                <div key={String(l)}>
                  <dd className="text-lg font-bold tabular-nums">{v}</dd>
                  <dt className="text-[11px] text-muted-foreground">{l}</dt>
                </div>
              ))}
            </dl>
          )}
        </div>

        {trainedMuscles.length > 0 && (
          <div className="mt-4 rounded-2xl border bg-card p-4">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Muscles trained</h2>
              <span className="text-[11px] text-muted-foreground">Bright = primary</span>
            </div>
            <MuscleMap exercises={trainedMuscles} />
          </div>
        )}

        {completedRuns.length > 0 && (
          <>
            <h2 className="mt-5 mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">What changes next time</h2>
            <div className="divide-y border-y">
              {completedRuns.map((r) => {
                const repOnly = r.def.trackLoad === false;
                const nextEx = swap?.nextOf?.(r.def.id);
                const readyToStepUp = !!nextEx && r.logged.some((l) => l.reps >= r.target.repMax && l.rir <= r.target.rir + 1);
                const isStepped = !!stepped[r.def.id];
                const pctDelta = !repOnly && r.startE && r.startE > 0
                  ? ((r.st.e - r.startE) / r.startE) * 100
                  : null;
                return (
                  <div key={r.def.id} className="py-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{r.def.name}</span>
                      {pctDelta !== null && Math.abs(pctDelta) >= 0.3 && (
                        <span className={cn(
                          'rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums',
                          pctDelta > 0
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-muted text-muted-foreground',
                        )}>
                          {pctDelta > 0 ? `+${pctDelta.toFixed(1)}%` : `${pctDelta.toFixed(1)}%`}
                        </span>
                      )}
                    </div>
                    <div className="text-sm text-muted-foreground">Today: {r.logged.map((l) => l.reps).join(', ') || '–'} reps</div>
                    <div className="mt-1.5 flex justify-between text-sm">
                      <span className="text-muted-foreground">Next time, set 1</span>
                      <span className="font-medium">
                        {repOnly ? `${r.target.repMin}–${r.target.repMax} reps at effort ${rirToEffort(r.target.rir)}` : nextTime(r)}
                      </span>
                    </div>
                    {!repOnly && !r.startE && <p className="mt-1 text-xs text-muted-foreground">First time: targets are rough until you have done this twice.</p>}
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
          </>
        )}
      </div>
      <div className="shrink-0 border-t bg-background px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <Button size="lg" className="h-14 w-full text-base" onClick={() => onExit(w.runs)}>Back to program</Button>
      </div>
    </div>
  );
}
