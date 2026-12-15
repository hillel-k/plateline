import { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { buildMobility, mobilityPhaseAt } from '@plateline/engine';
import { Button } from '@/components/ui/button';
import { haptic } from '@/lib/haptics';
import { soundCues } from '@/lib/sound';
import { tts, useTtsMuted } from '@/lib/tts';
import { useKeepScreenOn, useWakeLock } from '@/lib/wakeLock';
import { clearWorkoutNotification, showWorkoutNotification, updateMediaSession } from '@/lib/workoutNotify';
import { ExerciseAnimationStage } from '@/components/PoseLazy';
import { cn } from '@/lib/utils';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function Mobility({
  minutes = 5,
  workoutName,
  onSkipToWorkout,
  onExit,
}: {
  minutes?: number;
  workoutName?: string;
  onSkipToWorkout?: () => void;
  onExit: () => void;
}) {
  const steps = useMemo(() => buildMobility(minutes), [minutes]);
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(steps[0]!.seconds);
  const [running, setRunning] = useState(false);
  const [muted, toggleMute] = useTtsMuted();
  const [keepScreenOn] = useKeepScreenOn();
  const done = i >= steps.length;
  useWakeLock(keepScreenOn && !done);
  const step = steps[Math.min(i, steps.length - 1)]!;
  const activePhase = useMemo(
    () => mobilityPhaseAt(step.item.phases, step.seconds - left, step.seconds),
    [step.item.phases, step.seconds, left],
  );
  const goto = (n: number) => {
    if (n >= steps.length && onSkipToWorkout) {
      soundCues.milestone();
      haptic(40);
      tts.stop();
      onSkipToWorkout();
      return;
    }
    setI(n);
    setRunning(false);
    if (steps[n]) setLeft(steps[n]!.seconds);
  };
  const nextRef = useRef(() => {});
  nextRef.current = () => goto(i + 1);

  useEffect(() => {
    if (done) return;
    const label = step.side === 2
      ? `${step.item.name}, other side`
      : step.side === 1
        ? `${step.item.name}, first side`
        : step.item.name;
    tts.speak(label);
  }, [i, done, step.item.name, step.side]);

  useEffect(() => {
    soundCues.setBackgroundKeepAlive(running && !done);
    return () => {
      soundCues.setBackgroundKeepAlive(false);
    };
  }, [running, done]);

  useEffect(() => () => {
    tts.stop();
    soundCues.setBackgroundKeepAlive(false);
    updateMediaSession('', '', false);
    void clearWorkoutNotification();
  }, []);

  useEffect(() => {
    if (done) {
      updateMediaSession('', '', false);
      return;
    }
    const actionLabel = activePhase ? ` · ${activePhase.phase.action} (${activePhase.secondsLeft}s)` : '';
    updateMediaSession(`${step.item.name} · ${fmt(Math.max(0, left))}`, `Warm-up${actionLabel}`, running);
    if (running && left % 5 === 0) {
      void showWorkoutNotification({
        title: `Warm-up · ${step.item.name} (${fmt(Math.max(0, left))})`,
        body: activePhase ? `${activePhase.phase.action} (${activePhase.secondsLeft}s)` : step.item.cue,
        alert: false,
      });
    }
  }, [done, running, left, step.item.name, step.item.cue, activePhase]);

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

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setLeft((l) => l - 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  useEffect(() => {
    if (running && left <= 0) {
      haptic(150);
      if (!muted) soundCues.ding();
      nextRef.current();
    }
  }, [left, running, muted]);

  if (done) {
    return (
      <div className="flex h-full flex-col px-5 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <h1 className="mt-16 text-[2rem] font-bold tracking-tight">Warm-up done</h1>
        <p className="mt-2 text-muted-foreground">{steps.length} moves finished.</p>
        <div className="mt-auto pb-4">
          <Button size="lg" className="h-14 w-full text-base" onClick={onSkipToWorkout ?? onExit}>
            {onSkipToWorkout ? `Start ${workoutName ?? 'workout'}` : 'Back to program'}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-y-auto px-5 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>Warm-up · {i + 1} of {steps.length}</span>
          <span className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute voice' : 'Mute voice'}
              className="p-2 text-muted-foreground"
            >
              {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
            {onSkipToWorkout && (
              <button className="py-2 font-medium text-foreground underline underline-offset-4" onClick={() => { tts.stop(); onSkipToWorkout(); }}>
                Skip warm-up
              </button>
            )}
            <button className="-mr-2 p-2" onClick={() => { tts.stop(); onExit(); }}>Leave</button>
          </span>
        </div>
        <div className="mt-2 flex gap-1" aria-hidden>
          {steps.map((_, k) => <div key={k} className={cn('h-0.5 flex-1 rounded-full', k < i ? 'bg-foreground/50' : k === i ? 'bg-foreground' : 'bg-border')} />)}
        </div>
        <h1 className="mt-6 text-[2rem] font-bold leading-tight tracking-tight">{step.item.name}</h1>
        {step.side > 0 && <p className="text-muted-foreground">{step.side === 1 ? 'First side' : 'Other side'}</p>}
        <div className="mt-6 text-[4.5rem] font-bold leading-none tabular-nums">{fmt(Math.max(0, left))}</div>
        {activePhase && (
          <div className={cn(
            'mt-4 rounded-xl border p-3.5 transition-colors',
            activePhase.phase.kind === 'work' ? 'border-foreground/30 bg-muted/50' : 'border-border bg-background',
          )}>
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Action · Rep {activePhase.cycle} of {activePhase.totalCycles}
                </div>
                <div className="mt-0.5 text-xl font-bold tracking-tight">{activePhase.phase.action}</div>
              </div>
              <div className="text-3xl font-bold tabular-nums leading-none">{activePhase.secondsLeft}s</div>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-border">
              <div
                className={cn('h-full rounded-full transition-all duration-300', activePhase.phase.kind === 'work' ? 'bg-foreground' : 'bg-foreground/45')}
                style={{ width: `${Math.round(activePhase.progress * 100)}%` }}
              />
            </div>
            <div className="mt-1.5 text-xs text-muted-foreground">
              Next: {activePhase.nextPhase.action} ({activePhase.nextPhase.seconds}s)
            </div>
          </div>
        )}
        <div className="mt-4">
          <ExerciseAnimationStage id={step.item.id} name={step.item.name} />
        </div>
        <p className="mt-4 text-base leading-relaxed">{step.item.cue}</p>
        <p className="mt-4 text-sm text-muted-foreground">Move slowly and stop if anything hurts. {step.item.evidence === 'weak-moderate' ? 'Prepares joints and ranges used in your main sets.' : 'Feels good and warms you up.'}</p>
      </main>
      <div className="flex shrink-0 gap-3 border-t bg-background px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <Button variant="outline" size="lg" className="h-14 flex-1 text-base" onClick={() => { soundCues.unlock(); tts.unlock(); goto(i + 1); }}>Skip move</Button>
        <Button size="lg" className="h-14 flex-[2] text-base" onClick={() => { soundCues.unlock(); tts.unlock(); setRunning((r) => !r); }}>{running ? 'Pause' : left < step.seconds ? 'Resume' : 'Start'}</Button>
      </div>
    </div>
  );
}
