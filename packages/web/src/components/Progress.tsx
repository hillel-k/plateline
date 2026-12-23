import { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { liftChanges, overallStrengthChange, SEED_BY_ID, streakWeeks, weeklyTraining, weekStartOf, type WeekStat } from '@plateline/engine';
import { cn } from '@/lib/utils';
import { SAMPLE_LIFTS, SAMPLE_RECENT, type Lift } from '@/lib/program';
import { Spark } from '@/components/Spark';
import { Button } from '@/components/ui/button';
import { PostureTrendCards, postureHeadline } from '@/components/PostureTrends';
import { daysSincePostureCheck, POSTURE_INTERVAL_DAYS, updateProfile, type Profile } from '@/lib/profile';
import { isV3 } from '@/lib/postureV3';
import { isoDate, parseIso } from '@/lib/dates';
import type { Plan } from '@/lib/plan';

type Tab = 'strength' | 'training' | 'posture';
const TABS: { id: Tab; label: string }[] = [{ id: 'strength', label: 'Strength' }, { id: 'training', label: 'Training' }, { id: 'posture', label: 'Posture' }];
const RANGES = [{ label: 'Last 4', n: 4 }, { label: 'Last 12', n: 12 }] as const;
const SCALE = 24;
const TOP_LIFTS = 5;
/** Small muscles need fewer weekly sets than the main target; null = prehab work with no weekly target. */
const TARGET_OVERRIDE: Record<string, { min: number; max: number } | null> = { Core: { min: 4, max: 16 }, Calves: { min: 4, max: 16 }, 'Rotator cuff': null };
const SAMPLE_WEEKS = [2, 3, 3, 4, 3, 4, 4, 3];

const pctText = (p: number) => `${p > 0.5 ? '+' : p < -0.5 ? '−' : ''}${Math.abs(Math.round(p))}%`;
const toneClass = (t: 'good' | 'warn' | 'neutral') => (t === 'good' ? 'text-emerald-500' : t === 'warn' ? 'text-amber-500' : 'text-foreground');

function Tile({ label, value, sub, tone = 'neutral', active, onClick }: { label: string; value: string; sub: string; tone?: 'good' | 'warn' | 'neutral'; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-pressed={active} className={cn('flex min-w-0 flex-col rounded-xl border p-3 text-left transition-colors', active ? 'border-foreground/60 bg-muted/40' : 'active:bg-muted/40')}>
      <span className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className={cn('mt-1 font-semibold leading-tight tabular-nums', value.length > 6 ? 'text-base' : 'text-xl', toneClass(tone))}>{value}</span>
      <span className="mt-0.5 text-[11px] leading-tight text-muted-foreground">{sub}</span>
    </button>
  );
}

function LiftRow({ lift, range }: { lift: Lift; range: number }) {
  const [scrub, setScrub] = useState<number | null>(null);
  const vals = (lift.values ?? []).slice(-range);
  const i = scrub ?? vals.length - 1;
  const back = vals.length - 1 - i;
  const change = (vals[i]! / vals[0]! - 1) * 100;
  return (
    <div className="py-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-base font-medium">{lift.name}</span>
        <span className={cn('text-lg font-semibold tabular-nums', change > 0.5 && 'text-emerald-500')}>{pctText(change)}</span>
      </div>
      <div className="flex items-baseline justify-between text-xs text-muted-foreground">
        <span>{lift.now}</span>
        <span>{scrub === null ? `over ${vals.length} sessions` : back === 0 ? 'now' : `${back} sessions ago`}</span>
      </div>
      <div className="mt-2"><Spark values={vals} onScrub={setScrub} /></div>
    </div>
  );
}

function StrengthTab({ lifts }: { lifts: Lift[] }) {
  const [range, setRange] = useState<number>(12);
  const [all, setAll] = useState(false);
  const { trending, waiting } = useMemo(() => {
    const withTrend = lifts.filter((l) => (l.values?.length ?? 0) >= 3 && l.values![0]! > 0);
    const score = (l: Lift) => { const v = l.values!.slice(-range); return v.length >= 3 ? v.at(-1)! / v[0]! : 0; };
    return { trending: [...withTrend].sort((a, b) => score(b) - score(a)), waiting: lifts.filter((l) => !withTrend.includes(l)) };
  }, [lifts, range]);
  const shown = all ? trending : trending.slice(0, TOP_LIFTS);
  return (
    <section aria-label="Strength">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Biggest gains first</p>
        <div className="flex gap-1 rounded-lg bg-muted p-0.5" role="radiogroup" aria-label="Sessions shown">
          {RANGES.map((r) => (
            <button key={r.n} role="radio" aria-checked={range === r.n} onClick={() => setRange(r.n)} className={cn('rounded-md px-3 py-1 text-xs', range === r.n ? 'bg-background font-semibold shadow-sm' : 'text-muted-foreground')}>{r.label}</button>
          ))}
        </div>
      </div>
      {trending.length === 0 ? (
        <div className="mt-4 rounded-xl border p-5 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">Your first trend appears after 3 sessions of a lift.</p>
          <p className="mt-1">{lifts.length ? `${lifts.length} lift${lifts.length === 1 ? '' : 's'} logged so far. Keep going.` : 'Finish a workout and your lifts start here.'}</p>
        </div>
      ) : (
        <div className="mt-1 divide-y border-b">
          {shown.map((l) => <LiftRow key={l.id} lift={l} range={range} />)}
        </div>
      )}
      {trending.length > TOP_LIFTS && (
        <button onClick={() => setAll(!all)} className="mt-3 flex items-center gap-1 text-sm underline underline-offset-4">
          {all ? 'Show top 5' : `Show all ${trending.length} lifts`}
        </button>
      )}
      {waiting.length > 0 && trending.length > 0 && (
        <p className="mt-4 text-xs text-muted-foreground">{waiting.length} more lift{waiting.length === 1 ? '' : 's'} need 3 sessions before they show a trend.</p>
      )}
      <p className="mt-4 text-xs text-muted-foreground">Change in what you can do at the same effort. A lighter week shows as a small dip, not a loss.</p>
    </section>
  );
}

function WeekBars({ weekly, goal }: { weekly: WeekStat[]; goal: number }) {
  const max = Math.max(goal, ...weekly.map((w) => w.workouts), 1);
  return (
    <div>
      <div className="relative flex h-28 items-end gap-1.5" role="img" aria-label={`Workouts per week, goal ${goal}`}>
        {goal > 0 && <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-muted-foreground/50" style={{ bottom: `${(goal / max) * 78}%` }} />}
        {weekly.map((w, i) => {
          const last = i === weekly.length - 1;
          const met = w.workouts >= goal;
          return (
            <div key={w.weekStart} className="flex h-full min-w-0 flex-1 flex-col justify-end">
              <span className="mb-0.5 text-center text-[10px] tabular-nums text-muted-foreground">{w.workouts || ''}</span>
              <div className={cn('w-full rounded-t-sm', met ? 'bg-foreground' : 'bg-foreground/35', last && !met && 'bg-foreground/20 ring-1 ring-inset ring-foreground/40')} style={{ height: `${Math.max(w.workouts ? 4 : 1, (w.workouts / max) * 78)}%` }} />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex gap-1.5">
        {weekly.map((w, i) => (
          <span key={w.weekStart} className={cn('min-w-0 flex-1 text-center text-[10px] text-muted-foreground', i === weekly.length - 1 && 'font-semibold text-foreground')}>{i === weekly.length - 1 ? 'now' : parseIso(w.weekStart).getDate()}</span>
        ))}
      </div>
    </div>
  );
}

function TrainingTab({ plan, profile, weekly, streak, recent }: { plan: Plan; profile: Profile; weekly: WeekStat[]; streak: number; recent: Profile['recent'] }) {
  const { targetMin, targetMax } = profile.settings;
  const rows = plan.volume.map((v) => {
    const total = v.done + v.planned;
    const t = v.muscle in TARGET_OVERRIDE ? TARGET_OVERRIDE[v.muscle]! : { min: targetMin, max: targetMax };
    const state = !t ? 'ok' : total < t.min ? 'behind' : total > t.max ? 'above' : 'ok';
    return { ...v, total, t, state } as const;
  }).sort((a, b) => (a.state === 'behind' ? 0 : 1) - (b.state === 'behind' ? 0 : 1) || a.total - b.total);
  const behind = rows.filter((r) => r.state === 'behind').length;
  return (
    <section aria-label="Training" className="space-y-7">
      <div>
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-medium">Workouts per week</h2>
          <span className="text-xs text-muted-foreground">goal {profile.days} · dashed line</span>
        </div>
        <div className="mt-3"><WeekBars weekly={weekly} goal={profile.days} /></div>
        <p className="mt-2 text-xs text-muted-foreground">{streak > 0 ? `${streak} week${streak === 1 ? '' : 's'} in a row at your goal.` : 'Hit your weekly goal to start a streak.'} Numbers under the bars are the Monday of each week.</p>
      </div>

      <div>
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-medium">Sets per muscle this week</h2>
          <span className="text-xs text-muted-foreground">shaded = target</span>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">{behind > 0 ? `${behind} muscle${behind === 1 ? ' is' : 's are'} behind target, shown first.` : 'Every muscle is on target or planned to be.'}</p>
        <div className="mt-3 space-y-3.5">
          {rows.map((v) => (
            <div key={v.muscle}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm">{v.muscle}</span>
                <span className="flex items-center gap-2 text-xs tabular-nums text-muted-foreground">
                  {v.done} of {v.total}
                  {v.state !== 'ok' && <span className={cn('rounded-full px-2 py-0.5 text-[10px]', v.state === 'behind' ? 'bg-amber-500/15 text-amber-500' : 'bg-muted')}>{v.state === 'behind' ? 'behind' : 'above'}</span>}
                </span>
              </div>
              <div className="relative mt-1.5 h-3">
                {v.t && <div className="absolute inset-y-0 rounded-sm bg-foreground/10" style={{ left: `${(v.t.min / SCALE) * 100}%`, width: `${((v.t.max - v.t.min) / SCALE) * 100}%` }} />}
                <div className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-foreground/30" style={{ width: `${Math.min(100, (v.total / SCALE) * 100)}%` }} />
                <div className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-foreground" style={{ width: `${Math.min(100, (v.done / SCALE) * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Solid = done, light = still planned, shaded = target range for that muscle. A secondary muscle counts half a set. Rotator cuff work is prehab, so it has no target.</p>
      </div>

      <div>
        <h2 className="text-sm font-medium">Recent workouts</h2>
        <div className="mt-1 divide-y border-y">
          {recent.length ? recent.slice(0, 10).map((r, i) => (
            <div key={i} className="flex items-baseline justify-between py-3">
              <span><span className="font-medium">{r.name}</span>{r.date && <span className="ml-2 text-xs text-muted-foreground">{parseIso(r.date).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</span>}</span>
              <span className="text-sm text-muted-foreground">{r.sets} sets · {r.minutes} min</span>
            </div>
          )) : <p className="py-3 text-sm text-muted-foreground">No workouts yet.</p>}
        </div>
      </div>
    </section>
  );
}

function PostureTab({ profile, onPosture }: { profile: Profile; onPosture: () => void }) {
  const checks = profile.postureChecks;
  const days = daysSincePostureCheck(profile);
  const due = days === null || days >= POSTURE_INTERVAL_DAYS;
  return (
    <section aria-label="Posture" className="space-y-3">
      {checks.some(isV3) ? (
        <>
          <PostureTrendCards checks={checks} />
          <p className="text-xs text-muted-foreground">Compared with yourself under the same setup. A change only counts once it beats your own measurement noise (the grey band).</p>
        </>
      ) : (
        <div className="rounded-xl border p-5">
          <p className="font-medium">Track your posture alone, in 3 minutes.</p>
          <p className="mt-1 text-sm text-muted-foreground">Pelvis, neck and shoulders, measured with just your phone. No photos are saved.</p>
        </div>
      )}
      <Button variant={due ? 'default' : 'outline'} className="w-full justify-between" onClick={onPosture}>
        <span>{days === null ? 'Start your first check' : due ? 'New check is due' : `Next check in ${POSTURE_INTERVAL_DAYS - days} day${POSTURE_INTERVAL_DAYS - days === 1 ? '' : 's'}`}</span>
        <ChevronRight className="size-4" />
      </Button>
    </section>
  );
}

export function Progress({ plan, profile, onPosture }: { plan: Plan; profile: Profile; onPosture: () => void }) {
  const [tab, setTab] = useState<Tab>('strength');
  const today = isoDate();
  const real: Lift[] = useMemo(() => Object.entries(profile.strength).map(([id, values]) => ({ id, name: SEED_BY_ID[id]?.name ?? id, now: `${values.length} session${values.length === 1 ? '' : 's'} logged`, values })), [profile.strength]);
  const lifts = profile.sample ? SAMPLE_LIFTS : real;
  const recent = profile.sample ? SAMPLE_RECENT : profile.recent;
  const weekly: WeekStat[] = useMemo(
    () => (profile.sample ? SAMPLE_WEEKS.map((workouts, i) => ({ weekStart: isoDate(new Date(Date.now() - (SAMPLE_WEEKS.length - 1 - i) * 7 * 86400000)), workouts, sets: workouts * 12 })) : weeklyTraining(profile.history, today, 8)),
    [profile.sample, profile.history, today],
  );
  const streak = streakWeeks(weekly, profile.days);
  const overall = useMemo(() => overallStrengthChange(liftChanges(Object.fromEntries(lifts.filter((l) => l.values).map((l) => [l.id, l.values!])), 12)), [lifts]);
  // training days in this calendar week, the same count the homepage calendar shows
  const doneN = new Set(plan.sessions.filter((x) => x.date >= weekStartOf(plan.today)).map((x) => x.date)).size;
  const posture = postureHeadline(profile.postureChecks);

  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-y-auto px-5 pb-6 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <h1 className="mt-6 text-[2rem] font-bold leading-tight tracking-tight">Progress</h1>

        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <Tile label="Training" value={`${doneN}/${plan.workouts.length}`} sub={streak > 0 ? `${streak}-week streak` : 'this week'} active={tab === 'training'} onClick={() => setTab('training')} />
          <Tile label="Strength" value={overall ? pctText(overall.medianPct) : 'Building'} sub={overall ? `${overall.up} of ${overall.lifts} lifts up` : '3 sessions a lift'} tone={overall && overall.medianPct > 0.5 ? 'good' : 'neutral'} active={tab === 'strength'} onClick={() => setTab('strength')} />
          <Tile label="Posture" value={posture.label} sub={posture.sub} tone={posture.tone} active={tab === 'posture'} onClick={() => setTab('posture')} />
        </div>

        <div className="mt-5 flex gap-1 rounded-lg bg-muted p-0.5" role="tablist" aria-label="Progress sections">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cn('flex-1 rounded-md py-1.5 text-sm', tab === t.id ? 'bg-background font-semibold shadow-sm' : 'text-muted-foreground')}>{t.label}</button>
          ))}
        </div>

        <div className="mt-5" role="tabpanel">
          {tab === 'strength' && <StrengthTab lifts={lifts} />}
          {tab === 'training' && <TrainingTab plan={plan} profile={profile} weekly={weekly} streak={streak} recent={recent} />}
          {tab === 'posture' && <PostureTab profile={profile} onPosture={onPosture} />}
        </div>

        <p className="mt-8 text-center text-xs text-muted-foreground">
          {profile.sample ? 'Showing sample data.' : 'Built from the sets you log.'}{' '}
          <button className="underline underline-offset-4" onClick={() => updateProfile({ sample: !profile.sample })}>{profile.sample ? 'Show mine' : 'Show sample data'}</button>
        </p>
      </main>
    </div>
  );
}
