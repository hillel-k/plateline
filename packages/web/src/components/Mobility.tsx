import { useEffect, useMemo, useRef, useState } from 'react';
import { buildMobility } from '@plateline/engine';
import { Button } from '@/components/ui/button';
import { haptic } from '@/lib/haptics';
import { soundCues } from '@/lib/sound';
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
  const done = i >= steps.length;
  const step = steps[Math.min(i, steps.length - 1)]!;
  const goto = (n: number) => {
    if (n >= steps.length && onSkipToWorkout) {
      soundCues.milestone();
      haptic(40);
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
    if (!running) return;
    const t = setInterval(() => setLeft((l) => l - 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  useEffect(() => {
    if (running && left <= 0) {
      haptic(150);
      soundCues.tick();
      nextRef.current();
    }
  }, [left, running]);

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
          <span className="flex items-center gap-3">
            {onSkipToWorkout && (
              <button className="py-2 font-medium text-foreground underline underline-offset-4" onClick={onSkipToWorkout}>
                Skip warm-up
              </button>
            )}
            <button className="-mr-2 p-2" onClick={onExit}>Leave</button>
          </span>
        </div>
        <div className="mt-2 flex gap-1" aria-hidden>
          {steps.map((_, k) => <div key={k} className={cn('h-0.5 flex-1 rounded-full', k < i ? 'bg-foreground/50' : k === i ? 'bg-foreground' : 'bg-border')} />)}
        </div>
        <h1 className="mt-6 text-[2rem] font-bold leading-tight tracking-tight">{step.item.name}</h1>
        {step.side > 0 && <p className="text-muted-foreground">{step.side === 1 ? 'First side' : 'Other side'}</p>}
        <div className="mt-6 text-[4.5rem] font-bold leading-none tabular-nums">{fmt(Math.max(0, left))}</div>
        <p className="mt-6 text-base leading-relaxed">{step.item.cue}</p>
        <p className="mt-4 text-sm text-muted-foreground">Move slowly and stop if anything hurts. {step.item.evidence === 'weak-moderate' ? 'Prepares joints and ranges used in your main sets.' : 'Feels good and warms you up.'}</p>
      </main>
      <div className="flex shrink-0 gap-3 border-t bg-background px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <Button variant="outline" size="lg" className="h-14 flex-1 text-base" onClick={() => { soundCues.unlock(); goto(i + 1); }}>Skip move</Button>
        <Button size="lg" className="h-14 flex-[2] text-base" onClick={() => { soundCues.unlock(); setRunning((r) => !r); }}>{running ? 'Pause' : left < step.seconds ? 'Resume' : 'Start'}</Button>
      </div>
    </div>
  );
}
