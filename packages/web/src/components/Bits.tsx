import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

export function RepsStepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const btn = 'flex size-14 items-center justify-center rounded-full border text-foreground active:bg-muted disabled:opacity-30';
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

const hue = (e: number) => Math.round(140 - e * 14);

export function EffortPicker({ rir, onChange, targetRir }: { rir: number | null; onChange: (rir: number | null) => void; targetRir: number | null }) {
  const sel = rir === null ? null : rirToEffort(rir);
  const tgt = targetRir === null ? null : rirToEffort(targetRir);
  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between text-sm text-muted-foreground">
        <span>Effort</span>
        <span>{rir === null ? (tgt !== null ? `aimed for ${tgt}` : '') : HELP(rir)}</span>
      </div>
      <div className="grid grid-cols-6 justify-items-center gap-y-2" role="radiogroup" aria-label="Effort from 0 to 10">
        {Array.from({ length: 11 }, (_, e) => (
          <button
            key={e}
            role="radio"
            aria-checked={sel === e}
            aria-label={`Effort ${e}`}
            onClick={() => onChange(sel === e ? null : effortToRir(e))}
            style={{ backgroundColor: `hsl(${hue(e)} 55% ${sel === null || sel === e ? 38 : 24}%)` }}
            className={cn(
              'flex size-12 items-center justify-center rounded-full text-lg font-semibold text-white transition-transform',
              sel === e && 'scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-background',
              sel !== null && sel !== e && 'opacity-60',
            )}
          >
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}
