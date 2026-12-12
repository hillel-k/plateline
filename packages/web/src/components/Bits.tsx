import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';

const DOT: Record<string, string> = {
  Light: 'bg-yellow-400',
  Medium: 'bg-green-500',
  Heavy: 'bg-blue-500',
  'X-Heavy': 'bg-red-500',
};

/** Colour dots for a band combination label like "Light + X-Heavy" (colours are an example scheme). */
export function BandDots({ label, className }: { label: string; className?: string }) {
  const parts = label.split(' + ').flatMap((p) => {
    const m = p.match(/^(.*) ×(\d)$/);
    return m ? Array<string>(Number(m[2])).fill(m[1]!) : [p];
  });
  return (
    <span className={cn('inline-flex items-center gap-1', className)} aria-hidden>
      {parts.map((p, i) => (
        <span key={i} className={cn('size-3 rounded-full ring-1 ring-black/20', DOT[p] ?? 'bg-muted-foreground')} />
      ))}
    </span>
  );
}

export function Stepper({
  label, value, onDec, onInc, decDisabled, incDisabled, display, sub,
}: {
  label: string; value: React.ReactNode; onDec: () => void; onInc: () => void;
  decDisabled?: boolean; incDisabled?: boolean; display?: React.ReactNode; sub?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <Button variant="secondary" size="icon" className="size-14 shrink-0 rounded-xl" onClick={onDec} disabled={decDisabled} aria-label={`${label} down`}>
        <Minus className="size-6" />
      </Button>
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center text-center" aria-live="polite">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
        <div className="truncate text-2xl font-semibold leading-tight tabular-nums">{display ?? value}</div>
        {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
      </div>
      <Button variant="secondary" size="icon" className="size-14 shrink-0 rounded-xl" onClick={onInc} disabled={incDisabled} aria-label={`${label} up`}>
        <Plus className="size-6" />
      </Button>
    </div>
  );
}

const RIR_HELP: Record<number, string> = {
  0: 'Nothing left: could not do another rep',
  1: 'One more rep, barely',
  2: 'Two more reps possible',
  3: 'Three more: felt comfortable',
  4: 'Four more: fairly easy',
  5: 'Five more: easy',
  6: 'Six or more: very easy',
};

export function RirPicker({ value, onChange, target }: { value: number | null; onChange: (v: number | null) => void; target: number | null }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Reps left in the tank</span>
        {target !== null && <span className="text-xs text-muted-foreground">target {target}</span>}
      </div>
      <ToggleGroup type="single" value={value === null ? '' : String(value)} onValueChange={(v) => onChange(v === '' ? null : Number(v))} className="grid w-full grid-cols-7 gap-1.5">
        {[0, 1, 2, 3, 4, 5, 6].map((n) => (
          <ToggleGroupItem
            key={n}
            value={String(n)}
            aria-label={`${n === 6 ? '6 or more' : n} reps left`}
            className={cn(
              'h-12 rounded-lg border text-base font-semibold data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground',
              target === n && value !== n && 'border-dashed border-foreground/40',
            )}
          >
            {n === 6 ? '6+' : n}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className="mt-1.5 h-4 text-xs text-muted-foreground">{value === null ? 'Tap how many more reps you could have done' : RIR_HELP[value]}</div>
    </div>
  );
}
