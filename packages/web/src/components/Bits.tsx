import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch as UiSwitch } from '@/components/ui/switch';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';

export function RepsStepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const btn = 'size-11 rounded-full';
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm font-medium text-muted-foreground">Reps done</span>
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" className={btn} onClick={() => onChange(Math.max(0, value - 1))} aria-label="Fewer reps"><Minus className="size-4" /></Button>
        <span className="w-10 text-center text-3xl font-bold tabular-nums" aria-live="polite">{value}</span>
        <Button variant="outline" size="icon" className={btn} onClick={() => onChange(value + 1)} aria-label="More reps"><Plus className="size-4" /></Button>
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
const swatchTint = (e: number, alpha: number) => `hsla(${255 - e * 2}, ${50 + e * 2}%, ${56 - e * 2.2}%, ${alpha})`;

const EFFORT_STEPS = [5, 6, 7, 8, 9, 10] as const;

export function EffortPicker({ rir, onChange, targetRir }: { rir: number | null; onChange: (rir: number | null) => void; targetRir: number | null }) {
  const sel = rir === null ? null : Math.max(5, rirToEffort(rir));
  const tgt = targetRir === null ? null : Math.max(5, rirToEffort(targetRir));
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between text-xs text-muted-foreground">
        <span className="text-sm font-medium">Effort</span>
        <span>{rir === null ? (tgt !== null ? `Aim for ${tgt} (dashed) · tap how it felt` : '10 = all out') : HELP(rir)}</span>
      </div>
      <div className="grid grid-cols-6 gap-1.5" role="radiogroup" aria-label="Effort from 5 to 10">
        {EFFORT_STEPS.map((e) => {
          const active = sel === e;
          const isTarget = sel === null && tgt === e;
          return (
            <button
              key={e}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`Effort ${e}`}
              onClick={() => { haptic(10); onChange(active ? null : effortToRir(e)); }}
              style={{
                backgroundColor: active ? swatch(e) : swatchTint(e, 0.11),
                borderColor: active ? 'transparent' : swatchTint(e, isTarget ? 0.9 : 0.26),
                borderStyle: isTarget ? 'dashed' : 'solid',
              }}
              className={cn(
                'flex h-11 items-center justify-center rounded-lg border text-base font-bold tabular-nums transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active
                  ? 'text-white shadow-sm ring-2 ring-foreground ring-offset-2 ring-offset-background'
                  : isTarget
                    ? 'text-foreground'
                    : 'text-foreground/80 hover:text-foreground',
              )}
            >
              {e}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <UiSwitch checked={on} onCheckedChange={onChange} aria-label={label} />;
}
