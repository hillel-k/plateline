import { useState } from 'react';
import { cn } from '@/lib/utils';
import { SAMPLE_LIFTS, SAMPLE_RECENT, type Lift } from '@/lib/program';
import { Spark } from '@/components/Spark';
import { daysSincePostureCheck, POSTURE_INTERVAL_DAYS, updateProfile, type Profile } from '@/lib/profile';
import type { Plan } from '@/lib/plan';
import { SEED_BY_ID } from '@plateline/engine';

const RANGES = [{ label: '4 weeks', n: 4 }, { label: '12 weeks', n: 12 }] as const;
const SCALE = 24;

function PostureSummary({ checks }: { checks: Profile['postureChecks'] }) {
  const latest = checks.at(-1);
  if (!latest) return <p className="mt-1 border-t py-3 text-sm text-muted-foreground">No checks yet. A 3-minute solo check tracks pelvis, neck and shoulders as trends against yourself.</p>;
  const rows: [string, string][] = [];
  if (latest.sacralDeg !== undefined) rows.push(['Pelvic forward tilt', `${latest.sacralDeg.toFixed(1)}°`]);
  if (latest.headFwdDeg !== undefined) rows.push(['Head forward lean', `${latest.headFwdDeg.toFixed(1)}°`]);
  if (latest.shoulderFwd !== undefined) rows.push(['Shoulder position', latest.shoulderFwd.toFixed(2)]);
  if (latest.ttwNaturalCm !== undefined) rows.push(['Tragus-to-wall', `${latest.ttwNaturalCm.toFixed(1)} cm`]);
  if (latest.acromionFloorLeftCm !== undefined || latest.acromionFloorRightCm !== undefined) {
    const vals = [latest.acromionFloorLeftCm, latest.acromionFloorRightCm].filter((x): x is number => typeof x === 'number');
    if (vals.length > 0) rows.push(['Shoulder-to-floor', `${(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)} cm`]);
  }
  if (latest.wallAngelScore !== undefined) rows.push(['Wall Angel', `${latest.wallAngelScore}/3`]);
  if (latest.plankSec !== undefined) rows.push(['Plank hold', `${latest.plankSec} s`]);
  if (latest.scapHoldSec !== undefined) rows.push(['Scapular hold', `${latest.scapHoldSec} s`]);
  if (rows.length === 0 && latest.cva !== undefined) rows.push(['Legacy neck angle', `${latest.cva.toFixed(1)}°`]);
  return (
    <div className="mt-1 divide-y border-y">
      {rows.slice(0, 3).map(([l, val]) => (
        <div key={l} className="flex items-baseline justify-between py-3">
          <span>{l}</span>
          <span className="text-lg font-semibold tabular-nums">{val}</span>
        </div>
      ))}
      <p className="py-3 text-sm text-muted-foreground">Last check {new Date(latest.date).toLocaleDateString()}. {checks.length} saved. {(() => { const d = daysSincePostureCheck({ postureChecks: checks }) ?? 0; return d >= POSTURE_INTERVAL_DAYS ? 'A new check is due.' : `Next one in ${POSTURE_INTERVAL_DAYS - d} day${POSTURE_INTERVAL_DAYS - d === 1 ? '' : 's'}.`; })()}</p>
    </div>
  );
}

const pct = (v: number, base: number) => {
  const d = Math.round((v / base - 1) * 100);
  return `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}%`;
};

function LiftRow({ lift, range }: { lift: Lift; range: number }) {
  const [scrub, setScrub] = useState<number | null>(null);
  if (!lift.values || lift.values.length < 3) {
    return (
      <div className="py-4">
        <div className="text-lg font-medium">{lift.name}</div>
        <div className="text-sm text-muted-foreground">{lift.note ?? 'Needs 3 sessions before a trend shows'}</div>
      </div>
    );
  }
  const vals = lift.values.slice(-range);
  const i = scrub ?? vals.length - 1;
  const back = vals.length - 1 - i;
  return (
    <div className="py-4">
      <div className="flex items-baseline justify-between">
        <span className="text-lg font-medium">{lift.name}</span>
        <span className="text-lg font-semibold tabular-nums">{pct(vals[i]!, vals[0]!)}</span>
      </div>
      <div className="flex items-baseline justify-between text-sm text-muted-foreground">
        <span>{lift.now}</span>
        <span>{scrub === null ? `last ${vals.length} sessions` : back === 0 ? 'now' : `${back} sessions ago`}</span>
      </div>
      <div className="mt-2"><Spark values={vals} onScrub={setScrub} /></div>
    </div>
  );
}

export function Progress({ plan, profile, onPosture }: { plan: Plan; profile: Profile; onPosture: () => void }) {
  const [range, setRange] = useState<number>(12);
  const { targetMin, targetMax } = profile.settings;
  const real: Lift[] = Object.entries(profile.strength).map(([id, values]) => ({ id, name: SEED_BY_ID[id]?.name ?? id, now: `${values.length} session${values.length === 1 ? '' : 's'} logged`, values }));
  const lifts = profile.sample ? SAMPLE_LIFTS : real;
  const recent = profile.sample ? SAMPLE_RECENT : profile.recent;
  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-y-auto px-5 pb-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <h1 className="mt-8 text-[2rem] font-bold leading-tight tracking-tight">Progress</h1>
        <p className="text-sm text-muted-foreground">
          {profile.sample ? 'Sample data.' : 'Built from the sets you log.'}{' '}
          <button className="underline underline-offset-4" onClick={() => updateProfile({ sample: !profile.sample })}>{profile.sample ? 'Show mine' : 'Show sample data'}</button>
        </p>

        <section className="mt-6" aria-label="Posture">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm text-muted-foreground">Posture</h2>
            <button className="-my-2 py-2 pl-3 text-sm underline underline-offset-4" onClick={onPosture}>Open posture</button>
          </div>
          <PostureSummary checks={profile.postureChecks} />
        </section>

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
            {lifts.length ? lifts.map((l) => <LiftRow key={l.id} lift={l} range={range} />) : <p className="py-4 text-muted-foreground">Nothing yet. Finish a workout and your first lines start here.</p>}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">Change in what you can do at the same effort. Lighter weeks show as dips.</p>
        </section>

        <section className="mt-8">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm text-muted-foreground">Hard sets this week</h2>
            <span className="text-sm text-muted-foreground">target {targetMin}–{targetMax}</span>
          </div>
          <div className="mt-3 space-y-4">
            {plan.volume.map((v) => {
              const total = v.done + v.planned;
              const status = total < targetMin ? 'below target' : total > targetMax ? 'above target' : '';
              return (
                <div key={v.muscle}>
                  <div className="flex items-baseline justify-between">
                    <span>{v.muscle}</span>
                    <span className="text-sm tabular-nums text-muted-foreground">{v.done} of {total} sets{status && ` · ${status}`}</span>
                  </div>
                  <div className="relative mt-1.5 h-3">
                    <div className="absolute inset-y-0 rounded-sm bg-foreground/10" style={{ left: `${(targetMin / SCALE) * 100}%`, width: `${((targetMax - targetMin) / SCALE) * 100}%` }} />
                    <div className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-foreground/30" style={{ width: `${Math.min(100, (total / SCALE) * 100)}%` }} />
                    <div className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-foreground" style={{ width: `${Math.min(100, (v.done / SCALE) * 100)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-sm text-muted-foreground">Solid is done, light is still planned this week. The shaded zone is your target range. Secondary muscles count half a set.</p>
        </section>

        <section className="mt-8 pb-2">
          <h2 className="text-sm text-muted-foreground">Recent workouts</h2>
          <div className="mt-1 divide-y border-y">
            {recent.length ? recent.map((r, i) => (
              <div key={i} className="flex items-baseline justify-between py-3">
                <span className="font-medium">{r.name}</span>
                <span className="text-sm text-muted-foreground">{r.sets} sets · {r.minutes} min</span>
              </div>
            )) : <p className="py-3 text-muted-foreground">No workouts yet.</p>}
          </div>
        </section>
      </main>
    </div>
  );
}
