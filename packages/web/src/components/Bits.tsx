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

const RIR_HELP: Record<number, string> = {
  0: 'Could not do another rep',
  1: 'One more, barely',
  2: 'Two more possible',
  3: 'Three more, comfortable',
  4: 'Four more, fairly easy',
  5: 'Five more, easy',
  6: 'Six or more, very easy',
};

export function RirPicker({ value, onChange, target }: { value: number | null; onChange: (v: number | null) => void; target: number | null }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between text-sm text-muted-foreground">
        <span>Reps you had left</span>
        <span className="h-4">{value === null ? (target !== null ? `aimed for ${target}` : '') : RIR_HELP[value]}</span>
      </div>
      <div className="grid grid-cols-7 gap-1.5" role="radiogroup" aria-label="Reps left">
        {[0, 1, 2, 3, 4, 5, 6].map((n) => (
          <button
            key={n}
            role="radio"
            aria-checked={value === n}
            aria-label={`${n === 6 ? '6 or more' : n} reps left`}
            onClick={() => onChange(value === n ? null : n)}
            className={cn(
              'h-12 rounded-lg border text-lg font-medium active:bg-muted',
              value === n && 'border-foreground bg-foreground text-background active:bg-foreground',
              target === n && value !== n && 'border-foreground/50',
            )}
          >
            {n === 6 ? '6+' : n}
          </button>
        ))}
      </div>
    </div>
  );
}
