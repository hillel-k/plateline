import { useEffect, useRef, useState } from 'react';
import { isStill, median, sessionValue, tiltFromGravity } from '@plateline/engine';
import { Button } from '@/components/ui/button';
import { useGravity } from '@/lib/gravity';
import { haptic } from '@/lib/haptics';
import { soundCues } from '@/lib/sound';
import { tts } from '@/lib/tts';

export interface PelvisResult { value: number; spread: number; reps: number[] }

const REPS = 3;
const WINDOW = 20; // readings at 10 Hz = 2 s of stillness
const REST_S = 6;

/**
 * Phone on the sacrum, back of the phone against your lower back, top up, screen facing away from you.
 * It listens for 2 s of stillness, records the median, beeps, then asks you to step off and stand again.
 * Three reps -> median + spread. Positive = more anterior tilt.
 */
export function PelvisTiltStep({ onDone, onSkip }: { onDone: (r: PelvisResult) => void; onSkip: () => void }) {
  const [started, setStarted] = useState(false);
  const { g, supported } = useGravity(started);
  const [live, setLive] = useState<number | null>(null);
  const [reps, setReps] = useState<number[]>([]);
  const [rest, setRest] = useState(0);
  const [hint, setHint] = useState('');
  const win = useRef<number[]>([]);
  const lock = useRef(false);

  const say = (t: string) => { setHint(t); tts.speak(t); };

  useEffect(() => {
    if (!started || !supported || reps.length >= REPS) return;
    const id = window.setInterval(() => {
      const v = g.current;
      if (!v) { setHint('Waiting for the motion sensor…'); return; }
      const mag = Math.hypot(v.x, v.y, v.z);
      const angle = tiltFromGravity(v.y, v.z);
      setLive(angle);
      if (lock.current) return;
      if (v.y < 6 || Math.abs(angle) > 40) { win.current = []; setHint('Hold the phone upright: top up, back of the phone on your lower back.'); return; }
      if (Math.abs(mag - 9.81) > 1.2) { win.current = []; setHint('Hold still…'); return; }
      win.current = [...win.current.slice(-(WINDOW - 1)), angle];
      if (win.current.length < WINDOW) { setHint('Relax, look at the dot, hold still…'); return; }
      if (!isStill(win.current, 0.5)) { setHint('Hold still…'); return; }
      lock.current = true;
      const value = median(win.current);
      win.current = [];
      soundCues.shutter();
      haptic(40);
      const next = [...reps, value];
      setReps(next);
      if (next.length >= REPS) { setHint('Done.'); return; }
      say(`Got it. Step off, then stand tall again.`);
      setRest(REST_S);
    }, 100);
    return () => window.clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, supported, reps, g]);

  useEffect(() => {
    if (rest <= 0) return;
    const id = window.setTimeout(() => {
      if (rest === 1) { lock.current = false; win.current = []; say('Phone on your lower back. Hold still.'); }
      setRest(rest - 1);
    }, 1000);
    return () => window.clearTimeout(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rest]);

  const result = reps.length >= REPS ? sessionValue(reps) : null;

  if (!supported) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">This browser has no motion sensor, so the pelvis step cannot run here. You can still do the photo step.</p>
        <Button variant="outline" className="w-full" onClick={onSkip}>Skip pelvis</Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {!started ? (
        <>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>Stand on your floor tape marks, march 3 steps on the spot, then stand relaxed and look at your eye-level dot.</li>
            <li>Hold the phone upright with its <b>back flat on the bony area just above your buttocks</b> (screen facing away from you).</li>
            <li>Stay still. It beeps when it has a reading. Then step off and stand again. Three readings, about a minute.</li>
          </ol>
          <Button className="w-full" onClick={() => { soundCues.unlock(); setStarted(true); say('Phone on your lower back. Hold still.'); }}>Start</Button>
          <Button variant="link" className="w-full" onClick={onSkip}>Skip pelvis</Button>
        </>
      ) : (
        <>
          <div className="text-center">
            <div className="text-5xl font-bold tabular-nums">{live === null ? '–' : `${live.toFixed(1)}°`}</div>
            <div className="mt-1 text-xs text-muted-foreground">live tilt · positive = more forward tilt</div>
          </div>
          <div className="flex justify-center gap-2" aria-label="Readings">
            {Array.from({ length: REPS }, (_, i) => (
              <div key={i} className="min-w-16 rounded-lg border px-3 py-2 text-center text-sm tabular-nums">{reps[i] !== undefined ? `${reps[i]!.toFixed(1)}°` : `#${i + 1}`}</div>
            ))}
          </div>
          <p className="min-h-10 text-center text-sm text-muted-foreground" role="status" aria-live="polite">{rest > 0 ? `Step off and stand again… ${rest}` : hint}</p>
          {result ? (
            <>
              <p className="text-center text-sm">Median <b>{result.value.toFixed(1)}°</b>, spread {result.spread.toFixed(1)}°{result.spread > 4 ? ' (a bit scattered: try to land the phone on the same spot)' : ''}</p>
              <Button className="w-full" onClick={() => onDone({ ...result, reps })}>Continue</Button>
              <Button variant="link" className="w-full" onClick={() => { setReps([]); lock.current = false; win.current = []; }}>Redo</Button>
            </>
          ) : (
            <Button variant="link" className="w-full" onClick={onSkip}>Skip pelvis</Button>
          )}
        </>
      )}
    </div>
  );
}
