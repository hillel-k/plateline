import { useState } from 'react';
import { cn } from '@/lib/utils';
import { LIFTS, RECENT, weekVolume, type Lift } from '@/lib/program';
import { Spark } from '@/components/Spark';

const RANGES = [{ label: '4 weeks', n: 4 }, { label: '12 weeks', n: 12 }] as const;
const TARGET: [number, number] = [8, 16]; // hard sets per muscle per week: a starting convention, editable later
const SCALE = 20;

const pct = (v: number, base: number) => {
  const d = Math.round((v / base - 1) * 100);
  return `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}%`;
};

function LiftRow({ lift, range }: { lift: Lift; range: number }) {
  const [scrub, setScrub] = useState<number | null>(null);
  if (!lift.values) {
    return (
      <div className="py-4">
        <div className="flex items-baseline justify-between"><span className="text-lg font-medium">{lift.name}</span></div>
        <div className="text-sm text-muted-foreground">{lift.note}</div>
      </div>
    );
  }
  const vals = lift.values.slice(-range);
  const i = scrub ?? vals.length - 1;
  const weeksAgo = vals.length - 1 - i;
  return (
    <div className="py-4">
      <div className="flex items-baseline justify-between">
        <span className="text-lg font-medium">{lift.name}</span>
        <span className="text-lg font-semibold tabular-nums">{pct(vals[i]!, vals[0]!)}</span>
      </div>
      <div className="flex items-baseline justify-between text-sm text-muted-foreground">
        <span>{lift.now}</span>
        <span>{scrub === null ? `last ${vals.length} weeks` : weeksAgo === 0 ? 'now' : `${weeksAgo} wk ago`}</span>
      </div>
      <div className="mt-2"><Spark values={vals} onScrub={setScrub} /></div>
    </div>
  );
}

export function Progress() {
  const [range, setRange] = useState<number>(12);
  const volume = weekVolume();
  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-y-auto px-5 pb-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <h1 className="mt-8 text-[2rem] font-bold leading-tight tracking-tight">Progress</h1>
        <p className="text-sm text-muted-foreground">Demo data. Your own history will appear here.</p>

        <section className="mt-6">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm text-muted-foreground">Strength change</h2>
            <div className="flex gap-4" role="radiogroup" aria-label="Range">
              {RANGES.map((r) => (
                <button key={r.n} role="radio" aria-checked={range === r.n} onClick={() => setRange(r.n)} className={cn('-my-3 py-3 text-sm', range === r.n ? 'font-semibold underline underline-offset-4' : 'text-muted-foreground')}>{r.label}</button>
              ))}
            </div>
          </div>
          <div className="mt-1 divide-y border-y">
            {LIFTS.map((l) => <LiftRow key={l.id} lift={l} range={range} />)}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">Change in what you can do at the same effort. Lighter weeks show as dips.</p>
        </section>

        <section className="mt-8">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm text-muted-foreground">Hard sets this week</h2>
            <span className="text-sm text-muted-foreground">target {TARGET[0]}–{TARGET[1]}</span>
          </div>
          <div className="mt-3 space-y-4">
            {volume.map((v) => {
              const total = v.done + v.planned;
              const status = total < TARGET[0] ? 'below target' : total > TARGET[1] ? 'above target' : '';
              return (
                <div key={v.muscle}>
                  <div className="flex items-baseline justify-between">
                    <span>{v.muscle}</span>
                    <span className="text-sm tabular-nums text-muted-foreground">{v.done} of {total} sets{status && ` · ${status}`}</span>
                  </div>
                  <div className="relative mt-1.5 h-3">
                    <div className="absolute inset-y-0 rounded-sm bg-foreground/10" style={{ left: `${(TARGET[0] / SCALE) * 100}%`, width: `${((TARGET[1] - TARGET[0]) / SCALE) * 100}%` }} />
                    <div className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-foreground/30" style={{ width: `${Math.min(100, (total / SCALE) * 100)}%` }} />
                    <div className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-foreground" style={{ width: `${Math.min(100, (v.done / SCALE) * 100)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-sm text-muted-foreground">Solid is done, light is still planned this week. The shaded zone is the target range. Secondary muscles count half a set.</p>
        </section>

        <section className="mt-8 pb-2">
          <h2 className="text-sm text-muted-foreground">Recent workouts</h2>
          <div className="mt-1 divide-y border-y">
            {RECENT.map((r, i) => (
              <div key={i} className="flex items-baseline justify-between py-3">
                <div className="flex items-baseline gap-4"><span className="w-8 text-sm text-muted-foreground">{r.day}</span><span className="font-medium">{r.name}</span></div>
                <span className="text-sm text-muted-foreground">{r.detail}</span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
