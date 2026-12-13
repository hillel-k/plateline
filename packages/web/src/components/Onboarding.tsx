import { useMemo, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ACCESSORIES, DEFAULTS, HINTS, LOAD_KINDS, PRESET_SELECTIONS, SHORT, gymStats, summaryLine, type Selection } from '@/lib/gym';

type Mode = 'onboarding' | 'edit';
const EDITABLE = ['loop_band', 'assist_band', 'dumbbells', 'kettlebells', 'weighted_belt', 'adjustable_dumbbells'];
const SPLIT: Record<number, string> = {
  2: 'Two full-body workouts',
  3: 'Three full-body workouts',
  4: 'Upper and lower, twice each',
  5: 'Push, pull, legs, then upper and lower',
  6: 'Push, pull, legs, twice each',
};

function Round({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} role="checkbox" aria-checked={on} aria-label={label} className="flex size-7 shrink-0 items-center justify-center">
      <span className={cn('flex size-6 items-center justify-center rounded-full border', on ? 'border-foreground bg-foreground text-background' : 'border-muted-foreground/60')}>
        {on && <Check className="size-4" strokeWidth={3} />}
      </span>
    </button>
  );
}

function Stepper({ value, onChange, step = 1, min = 0, unit, label }: { value: number; onChange: (v: number) => void; step?: number; min?: number; unit: string; label: string }) {
  const btn = 'flex size-11 items-center justify-center rounded-full border active:bg-muted disabled:opacity-30';
  return (
    <div className="flex items-center gap-2">
      <button className={btn} disabled={value - step < min} onClick={() => onChange(Math.round((value - step) * 100) / 100)} aria-label={`${label} down`}><Minus className="size-4" /></button>
      <span className="w-16 text-center tabular-nums">{value} {unit}</span>
      <button className={btn} onClick={() => onChange(Math.round((value + step) * 100) / 100)} aria-label={`${label} up`}><Plus className="size-4" /></button>
    </div>
  );
}

/** One editor per kind: rows of (label?, kg). */
function KindEditor({ kind, params, onChange }: { kind: string; params: any; onChange: (p: unknown) => void }) {
  if (kind === 'loop_band' || kind === 'assist_band') {
    const bands: { id: string; label: string; kg: number }[] = params.bands;
    const set = (b: typeof bands) => onChange({ ...params, bands: b });
    return (
      <div>
        <div className="divide-y border-y">
          {bands.map((b, i) => (
            <div key={b.id} className="flex items-center justify-between gap-2 py-2">
              <input value={b.label} onChange={(e) => set(bands.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} aria-label="Band name" className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none focus-visible:underline" />
              <Stepper value={b.kg} onChange={(kg) => set(bands.map((x, j) => (j === i ? { ...x, kg } : x)))} min={1} unit="kg" label={`${b.label} rating`} />
              <button className="flex size-9 items-center justify-center text-muted-foreground" aria-label={`Remove ${b.label}`} onClick={() => set(bands.filter((_, j) => j !== i))}><X className="size-4" /></button>
            </div>
          ))}
        </div>
        <button className="-mb-2 mt-1 py-3 text-sm underline underline-offset-4" onClick={() => set([...bands, { id: `n${Date.now()}`, label: `Band ${bands.length + 1}`, kg: 15 }])}>Add a band</button>
        <p className="text-sm text-muted-foreground">Rough kg ratings are fine. The app learns your real strength from your reps, so only the order and gaps matter.</p>
      </div>
    );
  }
  if (kind === 'adjustable_dumbbells') {
    return (
      <div className="divide-y border-y">
        {([['Lightest', 'min', 0.5], ['Heaviest', 'max', 1], ['Step', 'step', 0.5]] as const).map(([l, k, st]) => (
          <div key={k} className="flex items-center justify-between py-2"><span>{l}</span><Stepper value={params[k]} step={st} min={0.5} unit="kg" onChange={(v) => onChange({ ...params, [k]: v })} label={l} /></div>
        ))}
      </div>
    );
  }
  const key = kind === 'weighted_belt' ? 'added' : 'weights';
  const vals: number[] = params[key];
  const set = (v: number[]) => onChange({ ...params, [key]: [...v].sort((a, b) => a - b) });
  return (
    <div>
      <div className="divide-y border-y">
        {vals.map((v, i) => (
          <div key={i} className="flex items-center justify-between py-2">
            <Stepper value={v} step={kind === 'weighted_belt' ? 0.5 : 1} min={0.5} unit="kg" onChange={(n) => set(vals.map((x, j) => (j === i ? n : x)))} label="Weight" />
            <button className="flex size-9 items-center justify-center text-muted-foreground" aria-label="Remove" onClick={() => set(vals.filter((_, j) => j !== i))}><X className="size-4" /></button>
          </div>
        ))}
      </div>
      <button className="-mb-2 py-3 text-sm underline underline-offset-4" onClick={() => set([...vals, (vals[vals.length - 1] ?? 5) + 5])}>Add a weight</button>
    </div>
  );
}

export function Onboarding({ mode, sel, setSel, onDone }: { mode: Mode; sel: Selection; setSel: (s: Selection) => void; onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [bodyweight, setBodyweight] = useState(75);
  const [days, setDays] = useState(4);
  const stats = useMemo(() => gymStats(sel), [sel]);
  const editable = Object.keys(sel).filter((k) => EDITABLE.includes(k));
  const steps = mode === 'edit' ? ['gear', 'values'] : ['gear', 'values', 'you', 'ready'];
  const cur = steps[step]!;
  const toggle = (k: string) => {
    const next = { ...sel };
    if (k in next) delete next[k]; else next[k] = DEFAULTS[k];
    setSel(next);
  };
  const advance = () => {
    let n = step + 1;
    if (steps[n] === 'values' && editable.length === 0) n++;
    if (n >= steps.length) onDone(); else setStep(n);
  };
  const back = () => {
    let n = step - 1;
    if (steps[n] === 'values' && editable.length === 0) n--;
    if (n >= 0) setStep(n); else if (mode === 'edit') onDone();
  };
  const last = step === steps.length - 1;

  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 items-center justify-between px-5 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button className="-ml-2 py-3 pl-2 pr-4 text-sm text-muted-foreground disabled:invisible" onClick={back} disabled={step === 0 && mode === 'onboarding'}>{step === 0 && mode === 'edit' ? 'Cancel' : 'Back'}</button>
        <span className="text-sm text-muted-foreground">{mode === 'edit' ? 'Equipment' : `Step ${step + 1} of ${steps.length}`}</span>
      </header>
      <div className="mx-5 mt-1 flex gap-1.5" role="img" aria-label={`Step ${step + 1} of ${steps.length}`}>
        {steps.map((s, i) => <div key={s} className={cn('h-1 flex-1 rounded-full', i < step ? 'bg-foreground/50' : i === step ? 'bg-foreground' : 'bg-border')} />)}
      </div>

      <main className="flex-1 overflow-y-auto px-5 pb-4">
        {cur === 'gear' && (
          <>
            <h1 className="mt-4 text-[2rem] font-bold leading-tight tracking-tight">What do you train with?</h1>
            <p className="text-sm text-muted-foreground">Bodyweight is always included. Tick anything else you own. You can change this any time.</p>
            <div className="mt-4 flex items-baseline gap-5 text-sm">
              <span className="text-muted-foreground">Start from</span>
              {PRESET_SELECTIONS.map((p) => (
                <button key={p.id} className="-my-3 py-3 underline underline-offset-4" onClick={() => setSel(p.sel)}>{p.label}</button>
              ))}
            </div>
            {([['Load', LOAD_KINDS], ['Accessories', ACCESSORIES]] as const).map(([title, kinds]) => (
              <section key={title} className="mt-6">
                <h2 className="text-sm text-muted-foreground">{title}</h2>
                <div className="mt-1 divide-y border-y">
                  {kinds.map((k) => (
                    <div key={k} className="flex items-center justify-between py-3">
                      <button className="flex-1 text-left" onClick={() => toggle(k)}>
                        <div className="font-medium">{SHORT[k]}</div>
                        <div className="text-sm text-muted-foreground">{HINTS[k]}</div>
                      </button>
                      <Round on={k in sel} onClick={() => toggle(k)} label={SHORT[k]!} />
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </>
        )}

        {cur === 'values' && (
          <>
            <h1 className="mt-4 text-[2rem] font-bold leading-tight tracking-tight">Your gear</h1>
            <p className="text-sm text-muted-foreground">Tell me what you have. Other items use standard values and can be edited later.</p>
            {editable.map((k) => (
              <section key={k} className="mt-6">
                <h2 className="mb-1 text-sm text-muted-foreground">{SHORT[k]}</h2>
                <KindEditor kind={k} params={sel[k]} onChange={(p) => setSel({ ...sel, [k]: p })} />
              </section>
            ))}
          </>
        )}

        {cur === 'you' && (
          <>
            <h1 className="mt-4 text-[2rem] font-bold leading-tight tracking-tight">About you</h1>
            <p className="text-sm text-muted-foreground">Only what the app needs to choose and count your exercises.</p>
            <section className="mt-6">
              <h2 className="text-sm text-muted-foreground">Body weight</h2>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Used for push-ups, pull-ups and similar</span>
                <Stepper value={bodyweight} onChange={setBodyweight} min={30} unit="kg" label="Body weight" />
              </div>
            </section>
            <section className="mt-8">
              <h2 className="text-sm text-muted-foreground">Workouts per week</h2>
              <div className="mt-3 grid grid-cols-5 gap-2" role="radiogroup" aria-label="Workouts per week">
                {[2, 3, 4, 5, 6].map((d) => (
                  <button key={d} role="radio" aria-checked={days === d} onClick={() => setDays(d)} className={cn('h-14 rounded-lg border text-xl font-semibold tabular-nums active:bg-muted', days === d && 'border-foreground bg-foreground text-background active:bg-foreground')}>{d}</button>
                ))}
              </div>
              <p className="mt-3 text-sm text-muted-foreground">Suggested split: {SPLIT[days]}.</p>
            </section>
          </>
        )}

        {cur === 'ready' && (
          <>
            <h1 className="mt-4 text-[2rem] font-bold leading-tight tracking-tight">Ready</h1>
            <div className="mt-6 divide-y border-y">
              {[['Equipment', summaryLine(sel)], ['Body weight', `${bodyweight} kg`], ['Workouts', `${days} a week`], ['Exercises available', `${stats.available} of ${stats.total}`]].map(([l, v]) => (
                <div key={l} className="flex items-baseline justify-between gap-4 py-3"><span className="text-muted-foreground">{l}</span><span className="text-right font-medium">{v}</span></div>
              ))}
            </div>
            <p className="mt-4 text-sm text-muted-foreground">The first time you do a lift, you pick a starting load and rate the effort. Targets are rough until you have done each lift twice, then they sharpen with every set.</p>
            <p className="mt-3 text-sm text-muted-foreground">Prototype: the next screen shows a sample program, not one generated from these answers.</p>
          </>
        )}
      </main>

      <div className="shrink-0 border-t bg-background px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        {cur === 'gear' && (
          <div className="mb-2 flex items-baseline justify-between text-sm">
            <span className="whitespace-nowrap"><b className="font-semibold tabular-nums">{stats.available}</b> <span className="text-muted-foreground">of {stats.total} exercises</span></span>
            {stats.top && (
              <button className="-my-3 whitespace-nowrap py-3 pl-3 underline underline-offset-4" onClick={() => toggle(stats.top!.kind)}>+{stats.top.unlocks} with {stats.top.label.toLowerCase()}</button>
            )}
          </div>
        )}
        <Button size="lg" className="h-14 w-full text-base" onClick={advance}>{last ? (mode === 'edit' ? 'Save' : 'See my program') : 'Continue'}</Button>
      </div>
    </div>
  );
}
