import { useMemo, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { addedLoadLattice, baselineFromMaxReps, prescribe, type Experience } from '@plateline/engine';
import { updateProfile, type Profile } from '@/lib/profile';
import { buildPlan } from '@/lib/plan';
import { ACCESSORIES, DEFAULTS, HINTS, LOAD_KINDS, PRESET_SELECTIONS, SHORT, gymStats, summaryLine, type Selection } from '@/lib/gym';

type Mode = 'onboarding' | 'edit';
const EDITABLE = ['loop_band', 'assist_band', 'dumbbells', 'kettlebells', 'weighted_belt', 'adjustable_dumbbells'];
const EXPERIENCE: [Experience, string, string][] = [
  ['new', 'Just starting', 'Never trained regularly'],
  ['under_1y', 'Under a year', 'Training on and off or recently started'],
  ['1_3y', '1 to 3 years', 'Consistent for a while'],
  ['over_3y', 'More than 3 years', 'Long-term, steady progress is slower'],
];
const BASELINES = [
  { id: 'pushup', label: 'Push-ups', coef: 0.64, start: 10 },
  { id: 'squat', label: 'Bodyweight squats', coef: 0.65, start: 20 },
  { id: 'pullup', label: 'Pull-ups', coef: 1, start: 3, needs: 'pullup_bar' },
] as const;

function startingPoint(coef: number, bodyweight: number, maxReps: number, exp: Experience) {
  const st = baselineFromMaxReps(coef * bodyweight, maxReps, exp);
  const rx = prescribe({
    state: st, day: 2, lattice: addedLoadLattice([]), model: { base: 0, bwCoef: coef, sign: 1 }, bodyweight,
    target: { repMin: 5, repMax: 25, rir: 2 }, workingIndex: 1, prefs: { weightMatch: true, expandRepRange: true },
  });
  return rx.status === 'ok' || rx.status === 'matched' || rx.status === 'expanded' ? rx.reps : null;
}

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

export function Stepper({ value, onChange, step = 1, min = 0, unit, label }: { value: number; onChange: (v: number) => void; step?: number; min?: number; unit: string; label: string }) {
  const btn = 'size-11 rounded-full';
  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" className={btn} disabled={value - step < min} onClick={() => onChange(Math.round((value - step) * 100) / 100)} aria-label={`${label} down`}><Minus className="size-4" /></Button>
      <span className="w-16 text-center tabular-nums">{value} {unit}</span>
      <Button variant="outline" size="icon" className={btn} onClick={() => onChange(Math.round((value + step) * 100) / 100)} aria-label={`${label} up`}><Plus className="size-4" /></Button>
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

export function Onboarding({ mode, profile, onDone }: { mode: Mode; profile: Profile; onDone: () => void }) {
  const [step, setStep] = useState(0);
  const { sel, bodyweight, days, exp, maxReps } = profile;
  const setSel = (s: Selection) => updateProfile({ sel: s, completed: [] });
  const setBodyweight = (n: number) => updateProfile({ bodyweight: n });
  const setDays = (n: number) => updateProfile({ days: n, completed: [] });
  const setExp = (e: Experience) => updateProfile({ exp: e });
  const setMaxReps = (m: Record<string, number | null>) => updateProfile({ maxReps: m });
  const stats = useMemo(() => gymStats(sel), [sel]);
  const editable = Object.keys(sel).filter((k) => EDITABLE.includes(k));
  const steps = mode === 'edit' ? ['gear', 'values'] : ['gear', 'values', 'you', 'ready'];
  const cur = steps[step]!;
  const toggle = (k: string) => {
    const next = { ...sel };
    if (k in next) delete next[k]; else next[k] = DEFAULTS[k] ?? null;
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

      <main className="mt-2 flex-1 overflow-y-auto px-5 pb-4">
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
              <h2 className="text-sm text-muted-foreground">How long have you trained consistently?</h2>
              <div className="mt-1 divide-y border-y" role="radiogroup" aria-label="Training experience">
                {EXPERIENCE.map(([id, label, hint]) => (
                  <button key={id} role="radio" aria-checked={exp === id} onClick={() => setExp(id)} className="flex w-full items-center justify-between py-3 text-left active:bg-muted/50">
                    <div><div className="font-medium">{label}</div><div className="text-sm text-muted-foreground">{hint}</div></div>
                    <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full border', exp === id ? 'border-foreground bg-foreground text-background' : 'border-muted-foreground/60')}>{exp === id && <Check className="size-4" strokeWidth={3} />}</span>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-sm text-muted-foreground">Sets how fast the app expects you to improve at first. It corrects itself from your real sets.</p>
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
            <section className="mt-8">
              <h2 className="text-sm text-muted-foreground">Quick baseline, optional</h2>
              <p className="text-sm text-muted-foreground">Most reps in a row with good form. This gives you a real first target instead of a guess.</p>
              <div className="mt-1 divide-y border-y">
                {BASELINES.filter((b) => !('needs' in b) || b.needs in sel).map((b) => {
                  const v = maxReps[b.id] ?? null;
                  return (
                    <div key={b.id} className="flex items-center justify-between py-2">
                      <span>{b.label}</span>
                      {v === null ? (
                        <button className="py-2 pl-4 text-sm underline underline-offset-4" onClick={() => setMaxReps({ ...maxReps, [b.id]: b.start })}>Add</button>
                      ) : (
                        <div className="flex items-center gap-1">
                          <Stepper value={v} min={1} unit="reps" onChange={(n) => setMaxReps({ ...maxReps, [b.id]: n })} label={b.label} />
                          <button className="flex size-9 items-center justify-center text-muted-foreground" aria-label={`Clear ${b.label}`} onClick={() => setMaxReps({ ...maxReps, [b.id]: null })}><X className="size-4" /></button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {cur === 'ready' && (
          <>
            <h1 className="mt-4 text-[2rem] font-bold leading-tight tracking-tight">Ready</h1>
            <div className="mt-6 divide-y border-y">
              {[['Equipment', summaryLine(sel)], ['Body weight', `${bodyweight} kg`], ['Training history', EXPERIENCE.find(([id]) => id === exp)?.[1] ?? 'Not set'], ['Workouts', `${days} a week`], ['Exercises available', `${stats.available} of ${stats.total}`]].map(([l, v]) => (
                <div key={l} className="flex items-baseline justify-between gap-4 py-3"><span className="text-muted-foreground">{l}</span><span className="text-right font-medium">{v}</span></div>
              ))}
            </div>
            {BASELINES.some((b) => maxReps[b.id] != null) && (
              <section className="mt-6">
                <h2 className="text-sm text-muted-foreground">Your first targets</h2>
                <div className="mt-1 divide-y border-y">
                  {BASELINES.filter((b) => maxReps[b.id] != null).map((b) => {
                    const r = startingPoint(b.coef, bodyweight, maxReps[b.id]!, exp ?? 'under_1y');
                    return (
                      <div key={b.id} className="flex items-baseline justify-between py-3">
                        <span>{b.label}</span>
                        <span className="font-medium">{r ? `about ${r} reps at effort 8` : 'You choose a starting load'}</span>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2 text-sm text-muted-foreground">From your best set, assuming you stopped about one rep short of failure.</p>
              </section>
            )}
            <p className="mt-4 text-sm text-muted-foreground">The first time you do a lift, you pick a starting load and rate the effort. Targets are rough until you have done each lift twice, then they sharpen with every set.</p>
            {(() => { const pr = buildPlan(profile).program; return (
              <section className="mt-6">
                <h2 className="text-sm text-muted-foreground">Your program</h2>
                <p className="mt-1 font-medium">{pr.split}</p>
                {pr.note && <p className="mt-1 text-sm text-muted-foreground">{pr.note}</p>}
                {pr.gaps.length > 0 && <p className="mt-1 text-sm text-muted-foreground">Nothing yet for {pr.gaps.join(' or ')}. Go back to add equipment that unlocks it.</p>}
              </section>
            ); })()}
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
        <Button size="lg" className="h-14 w-full text-base" onClick={advance} disabled={cur === 'you' && !exp}>{cur === 'you' && !exp ? 'Choose your training history' : last ? (mode === 'edit' ? 'Save' : 'See my program') : 'Continue'}</Button>
      </div>
    </div>
  );
}
