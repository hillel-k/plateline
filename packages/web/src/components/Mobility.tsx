import { useEffect, useMemo, useRef, useState } from 'react';
import { LogOut, Volume2, VolumeX } from 'lucide-react';
import { buildMobility, mobilityPhaseAt, type MobilityStep } from '@plateline/engine';
import { Button } from '@/components/ui/button';
import { haptic } from '@/lib/haptics';
import { soundCues } from '@/lib/sound';
import { tts, useTtsMuted } from '@/lib/tts';
import { useKeepScreenOn, useWakeLock } from '@/lib/wakeLock';
import { clearWorkoutNotification, showWorkoutNotification, updateMediaSession } from '@/lib/workoutNotify';
import { ExerciseVisual } from '@/components/ExerciseVisual';
import { hasPose } from '@/components/PoseLazy';
import { MEDIA_OF } from '@/lib/exerciseMedia';
import { cn } from '@/lib/utils';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const sideText = (s: MobilityStep) => (s.side === 1 ? 'first side' : s.side === 2 ? 'other side' : '');

/**
 * Warm-up and daily stretch. Same layout as the workout screen; the moves run on their own and flow
 * into each other (no Start tap per move). Pause stops the clock, Skip jumps to the next move.
 */
export function Mobility({
  minutes = 5,
  steps: given,
  label = 'Warm-up',
  workoutName,
  finishScreen = false,
  finishLabel,
  onFinish,
  onSkip,
  onExit,
}: {
  minutes?: number;
  /** a ready-made list of moves; defaults to the standard warm-up */
  steps?: MobilityStep[];
  label?: string;
  workoutName?: string;
  /** show a "done" screen at the end instead of going straight on */
  finishScreen?: boolean;
  finishLabel?: string;
  /** called once when the last move ends (or after the done screen) */
  onFinish?: () => void;
  /** offers "Skip warm-up" in the leave menu */
  onSkip?: () => void;
  onExit: () => void;
}) {
  const steps = useMemo(() => given ?? buildMobility(minutes), [given, minutes]);
  const [i, setI] = useState(0);
  const [running, setRunning] = useState(true);
  const [endAt, setEndAt] = useState(() => Date.now() + steps[0]!.seconds * 1000);
  const [paused, setPaused] = useState(steps[0]!.seconds);
  const [now, setNow] = useState(Date.now());
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [muted, toggleMute] = useTtsMuted();
  const [keepScreenOn] = useKeepScreenOn();
  const done = i >= steps.length;
  useWakeLock(keepScreenOn && !done);

  const step = steps[Math.min(i, steps.length - 1)]!;
  const next = steps[i + 1];
  const left = running ? Math.max(0, Math.ceil((endAt - now) / 1000)) : paused;
  const activePhase = useMemo(
    () => mobilityPhaseAt(step.item.phases, step.seconds - left, step.seconds),
    [step.item.phases, step.seconds, left],
  );
  const minutesLeft = Math.max(1, Math.ceil((steps.slice(i + 1).reduce((n, s) => n + s.seconds, 0) + left) / 60));

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [running]);

  // audio needs a gesture; the tap that opened this screen normally covers it
  useEffect(() => { soundCues.unlock(); tts.unlock(); }, []);

  const finish = () => {
    soundCues.milestone();
    haptic(40);
    tts.stop();
    onFinish?.();
  };
  const goto = (n: number) => {
    if (n >= steps.length) {
      if (finishScreen) { setI(n); setRunning(false); soundCues.milestone(); haptic(40); tts.stop(); }
      else finish();
      return;
    }
    setI(n);
    const s = steps[n]!.seconds;
    setPaused(s);
    setEndAt(Date.now() + s * 1000);
    setNow(Date.now());
  };
  const gotoRef = useRef(goto);
  gotoRef.current = goto;

  // moves flow into each other: when the clock runs out, start the next one
  useEffect(() => {
    if (running && !done && left <= 0) {
      haptic(60);
      if (!muted) soundCues.ding();
      gotoRef.current(i + 1);
    }
  }, [left, running, done, i, muted]);

  // short countdown into the next move
  const lastTick = useRef(-1);
  useEffect(() => {
    if (!running || done || muted || !next) return;
    if (left >= 1 && left <= 3 && lastTick.current !== left + i * 100) {
      lastTick.current = left + i * 100;
      soundCues.tick();
    }
  }, [left, running, done, muted, next, i]);

  const pause = () => { setPaused(left); setRunning(false); };
  const resume = () => { setEndAt(Date.now() + paused * 1000); setNow(Date.now()); setRunning(true); };

  useEffect(() => {
    if (done) return;
    const s = sideText(step);
    tts.speak(s ? `${step.item.name}, ${s}` : step.item.name);
  }, [i, done, step]);

  useEffect(() => {
    soundCues.setBackgroundKeepAlive(running && !done);
    return () => { soundCues.setBackgroundKeepAlive(false); };
  }, [running, done]);

  useEffect(() => () => {
    tts.stop();
    soundCues.setBackgroundKeepAlive(false);
    updateMediaSession('', '', false);
    void clearWorkoutNotification();
  }, []);

  useEffect(() => {
    if (done) { updateMediaSession('', '', false); return; }
    const actionLabel = activePhase ? ` · ${activePhase.phase.action} (${activePhase.secondsLeft}s)` : '';
    updateMediaSession(`${step.item.name} · ${fmt(left)}`, `${label}${actionLabel}`, running);
    if (running && left % 5 === 0) {
      void showWorkoutNotification({
        title: `${label} · ${step.item.name} (${fmt(left)})`,
        body: activePhase ? `${activePhase.phase.action} (${activePhase.secondsLeft}s)` : step.item.cue,
        alert: false,
      });
    }
  }, [done, running, left, step.item.name, step.item.cue, activePhase, label]);

  const prevPhaseKey = useRef<string | null>(null);
  useEffect(() => {
    const key = activePhase ? `${i}:${activePhase.cycle}:${activePhase.phaseIndex}` : null;
    if (running && key && prevPhaseKey.current && prevPhaseKey.current !== key && activePhase) {
      haptic(30);
      if (!muted) {
        if (activePhase.phase.kind === 'rest') soundCues.tick();
        else soundCues.ding();
      }
    }
    prevPhaseKey.current = key;
  }, [running, activePhase, i, muted]);

  if (done) {
    return (
      <div className="flex h-full flex-col px-5 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <h1 className="mt-16 text-[2rem] font-bold tracking-tight">{label} done</h1>
        <p className="mt-2 text-muted-foreground">{steps.length} moves finished.</p>
        <div className="mt-auto pb-4">
          <Button size="lg" className="h-14 w-full text-base" onClick={() => (onFinish ? onFinish() : onExit())}>
            {finishLabel ?? (workoutName ? `Start ${workoutName}` : 'Done')}
          </Button>
        </div>
      </div>
    );
  }

  const phaseRest = activePhase?.phase.kind === 'rest';
  const tone = !running ? 'idle' : phaseRest ? 'rest' : 'work';
  const chipText = !running ? 'Paused' : activePhase ? (phaseRest ? 'Easing' : 'Working') : 'Hold';
  const sideLabel = sideText(step);

  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 items-center justify-between px-5 pt-[max(0.5rem,env(safe-area-inset-top))] [@media(max-height:600px)]:hidden">
        <span className="text-sm text-muted-foreground">{label} · {i + 1} of {steps.length} · about {minutesLeft} min left</span>
        <span className="flex items-center">
          <button onClick={toggleMute} aria-label={muted ? 'Unmute voice' : 'Mute voice'} className="p-2 text-muted-foreground">
            {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
          </button>
          <button
            onClick={() => setConfirmLeave((v) => !v)}
            aria-label={`Leave ${label.toLowerCase()}`}
            aria-expanded={confirmLeave}
            className="-mr-1 p-2 text-destructive"
          >
            <LogOut className="size-5" />
          </button>
        </span>
      </header>
      {confirmLeave && (
        <div className="mx-5 mt-1 flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
          <span className="font-medium">{onSkip ? `Leave ${label.toLowerCase()}?` : 'End stretch?'}</span>
          <span className="flex shrink-0 items-center gap-3">
            <button onClick={() => setConfirmLeave(false)} className="text-muted-foreground underline underline-offset-4">Cancel</button>
            {onSkip && <button onClick={() => { tts.stop(); onSkip(); }} className="font-semibold text-foreground underline underline-offset-4">Skip warm-up</button>}
            <button onClick={() => { tts.stop(); onExit(); }} className="font-semibold text-destructive">Leave</button>
          </span>
        </div>
      )}

      <main className="flex-1 overflow-y-auto px-5 pb-2">
        <div className="mt-2 flex gap-1.5" role="img" aria-label={`Move ${i + 1} of ${steps.length}`}>
          {steps.map((_, k) => (
            <div key={k} className={cn('h-1 flex-1 rounded-full', k < i ? 'bg-foreground/50' : k === i ? 'bg-foreground' : 'bg-border')} />
          ))}
        </div>

        <div className="mt-3 rounded-xl border bg-card p-4 [@media(max-height:700px)]:mt-2 [@media(max-height:700px)]:p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-bold leading-tight tracking-tight [@media(max-height:700px)]:text-xl">{step.item.name}</h1>
              <p className="mt-1 text-xs text-muted-foreground">{sideLabel ? `${sideLabel[0]!.toUpperCase()}${sideLabel.slice(1)}` : 'Both sides at once'}</p>
            </div>
            <div className={cn(
              'shrink-0 rounded-lg border px-3 py-2 text-right transition-colors',
              tone === 'idle' && 'border-border bg-muted/30',
              tone === 'rest' && 'border-amber-500/40 bg-amber-500/10',
              tone === 'work' && 'border-emerald-500/40 bg-emerald-500/10',
            )}>
              <div className={cn(
                'flex items-center justify-end gap-1.5 text-[10px] font-semibold uppercase tracking-wider',
                tone === 'idle' && 'text-muted-foreground',
                tone === 'rest' && 'text-amber-600 dark:text-amber-400',
                tone === 'work' && 'text-emerald-600 dark:text-emerald-400',
              )}>
                <span className={cn('inline-block size-1.5 rounded-full', tone === 'idle' && 'bg-muted-foreground', tone === 'rest' && 'bg-amber-500', tone === 'work' && 'bg-emerald-500')} />
                {chipText}
              </div>
              <div className={cn(
                'mt-0.5 text-2xl font-bold tabular-nums leading-none',
                tone === 'idle' && 'text-muted-foreground',
                tone === 'rest' && 'text-amber-600 dark:text-amber-400',
                tone === 'work' && (left <= 3 && next ? 'animate-pulse text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'),
              )}>
                {fmt(left)}
              </div>
            </div>
          </div>

          {activePhase && (
            <div className={cn(
              'mt-2.5 rounded-lg border px-3 py-2 transition-colors',
              phaseRest ? 'border-amber-500/30 bg-amber-500/10' : 'border-emerald-500/30 bg-emerald-500/10',
            )}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">
                  <span className="font-semibold">{activePhase.phase.action}</span>
                  <span className="text-xs text-muted-foreground"> · rep {activePhase.cycle} of {activePhase.totalCycles}</span>
                </span>
                <span className="shrink-0 text-lg font-bold tabular-nums leading-none">{activePhase.secondsLeft}s</span>
              </div>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-border">
                <div
                  className={cn('h-full rounded-full transition-all duration-300', phaseRest ? 'bg-amber-500/70' : 'bg-emerald-500/80')}
                  style={{ width: `${Math.round(activePhase.progress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {(hasPose(step.item.id) || MEDIA_OF[step.item.id]) && (
            <div className="mt-3 [@media(max-height:600px)]:hidden">
              <ExerciseVisual id={step.item.id} name={step.item.name} compact />
            </div>
          )}
        </div>

        <p className={cn('mt-3 text-sm leading-relaxed', (hasPose(step.item.id) || MEDIA_OF[step.item.id]) && '[@media(max-height:600px)]:hidden')}>{step.item.cue}</p>
        {step.item.video && (
          <a href={step.item.video} target="_blank" rel="noreferrer" onClick={() => { if (running) pause(); }} className="mt-1 inline-block py-1 text-sm text-muted-foreground underline underline-offset-4">
            Watch the demo (Conor Harris, YouTube)
          </a>
        )}

        <div className="mt-3 flex items-center justify-between gap-3 border-t py-3 text-sm text-muted-foreground">
          <span className="min-w-0 line-clamp-2">
            {next ? <>Next: <span className="font-medium text-foreground">{next.item.name}</span>{sideText(next) ? ` · ${sideText(next)}` : ''}</> : 'Last move'}
          </span>
          <span className="flex shrink-0 gap-4">
            <button onClick={() => { soundCues.unlock(); tts.unlock(); goto(i + 1); }} className="-my-3 py-3 underline underline-offset-4">Skip move</button>
            {onSkip && <button onClick={() => { tts.stop(); onSkip(); }} className="-my-3 py-3 underline underline-offset-4">Skip warm-up</button>}
          </span>
        </div>
        <p className="pb-2 text-xs text-muted-foreground">Move slowly and stop if anything hurts.</p>
      </main>

      <div className="h-[88px] shrink-0 border-t bg-background px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <Button size="lg" variant={running ? 'outline' : 'default'} className="h-14 w-full text-base" onClick={() => { soundCues.unlock(); tts.unlock(); if (running) pause(); else resume(); }}>
          {running ? 'Pause' : 'Resume'}
        </Button>
      </div>
    </div>
  );
}
