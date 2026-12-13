import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

export function RepsStepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const btn = 'flex size-14 [@media(max-height:700px)]:size-12 items-center justify-center rounded-full border text-foreground active:bg-muted disabled:opacity-30';
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-muted-foreground">Reps done</span>
      <div className="flex items-center gap-5">
        <button className={btn} onClick={() => onChange(Math.max(0, value - 1))} aria-label="Fewer reps"><Minus className="size-5" /></button>
        <span className="w-10 text-center text-4xl font-semibold tabular-nums" aria-live="polite">{value}</span>
        <button className={btn} onClick={() => onChange(value + 1)} aria-label="More reps"><Plus className="size-5" /></button>
      </div>
    </div>
  );
}

const HELP = (rir: number) =>
  rir === 0 ? 'All out, no reps left' : rir >= 6 ? 'Very easy, 6 or more left' : `About ${rir} more ${rir === 1 ? 'rep' : 'reps'} possible`;

/** Effort 0-10. Stored as reps-in-reserve internally: rir = clamp(10 - effort, 0, 6). */
export const effortToRir = (e: number) => Math.min(6, Math.max(0, 10 - e));
export const rirToEffort = (r: number) => 10 - r;

/** One sequential scale (light to dark violet): effort is not good or bad, only more or less. */
const swatch = (e: number) => `hsl(${255 - e * 2} ${50 + e * 2}% ${56 - e * 2.2}%)`;

export function EffortPicker({ rir, onChange, targetRir }: { rir: number | null; onChange: (rir: number | null) => void; targetRir: number | null }) {
  const sel = rir === null ? null : rirToEffort(rir);
  const tgt = targetRir === null ? null : rirToEffort(targetRir);
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-sm text-muted-foreground">
        <span>Effort</span>
        <span>{rir === null ? (tgt !== null ? `aimed for ${tgt} · 10 = all out` : '10 = all out') : HELP(rir)}</span>
      </div>
      <div className="grid grid-cols-11" role="radiogroup" aria-label="Effort from 0 to 10">
        {Array.from({ length: 11 }, (_, e) => (
          <button
            key={e}
            role="radio"
            aria-checked={sel === e}
            aria-label={`Effort ${e}`}
            onClick={() => onChange(sel === e ? null : effortToRir(e))}
            className="group flex h-12 items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              style={{ backgroundColor: swatch(e) }}
              className={cn(
                'flex aspect-square w-[78%] items-center justify-center rounded-full text-[13px] font-bold text-white transition-transform',
                sel === e && 'scale-125 ring-2 ring-foreground ring-offset-2 ring-offset-background',
                sel !== null && sel !== e && 'opacity-45',
                sel === null && tgt === e && 'ring-1 ring-foreground/60 ring-offset-2 ring-offset-background',
              )}
            >
              {e}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={cn('relative h-8 w-14 shrink-0 rounded-full border transition-colors', on ? 'border-foreground bg-foreground' : 'border-muted-foreground/60')}>
      <span className={cn('absolute top-1 size-5 rounded-full transition-all', on ? 'left-7 bg-background' : 'left-1 bg-muted-foreground')} />
    </button>
  );
}
