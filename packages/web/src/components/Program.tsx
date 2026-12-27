import { SyncBadge } from '@/components/SyncBadge';
import type { SyncApi } from '@/lib/sync';
import { Check, ChevronLeft, ChevronRight, Clock, ListChecks, PersonStanding, Settings as SettingsIcon, Shuffle, Sparkles, TrendingUp, Waves, Wind, Zap } from 'lucide-react';
import { MuscleMap } from '@/components/MuscleMap';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import { effortOf, WEEKS_AHEAD, type Plan, type PlanWorkout } from '@/lib/plan';
import { daysSincePostureCheck, POSTURE_INTERVAL_DAYS, type Profile } from '@/lib/profile';
import { useEffect, useState } from 'react';
import { ExerciseSheet } from '@/components/ExerciseSheet';
import type { SwapApi } from '@/lib/swap';
import { addDays, dateLabel, longDate, parseIso } from '@/lib/dates';
import { SEED_BY_ID, weekStartOf } from '@plateline/engine';

type PostureProp = { due: boolean; days: number | null; onStart: () => void };
export type StretchCard = { minutes: number; moves: string[]; doneToday: boolean; streak: number; onStart: () => void; onShuffle: () => void };

const SHORT_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function WorkoutDetail({ w, plan, swap, onStart, doneToday }: { w: PlanWorkout; plan: Plan; swap?: SwapApi; onStart: (id: string) => void; doneToday: boolean }) {
  const c = plan.block[plan.cycle - 1]!;
  const [open, setOpen] = useState<string | null>(null);
  const canStart = w.today && !doneToday;
  return (
    <DrawerContent>
      <DrawerHeader>
        <DrawerTitle>{w.name}</DrawerTitle>
        <DrawerDescription>{w.day} · about {w.minutes} min · {w.exercises.length} exercises</DrawerDescription>
      </DrawerHeader>
      <MuscleMap exercises={w.exercises} className="mb-3" />
      <div className="mx-4 max-h-[50dvh] divide-y overflow-y-auto border-y">
        {w.exercises.map((e) => (
          <button key={e.id} disabled={!swap} onClick={() => setOpen(e.id)} className="flex w-full items-baseline justify-between py-3 text-left active:bg-muted/50">
            <div>
              <div className="font-medium">{e.name}</div>
              <div className="text-sm text-muted-foreground">{e.kind === 'band' ? 'Band' : e.kind === 'bodyweight' ? 'Bodyweight' : 'Weights'}</div>
            </div>
            <div className="text-right text-sm tabular-nums">
              <div>{Math.min(c.sets, e.sets)} sets × {e.repMin}–{e.repMax}</div>
              <div className="text-muted-foreground">effort {effortOf(c.rirBySet[0]!)}</div>
            </div>
          </button>
        ))}
      </div>
      <div className="px-4 pb-6 pt-4">
        {w.status === 'done' ? (
          <p className="text-center text-sm text-muted-foreground">Done {w.day}</p>
        ) : (
          <Button
            size="lg"
            disabled={!canStart}
            className="h-14 w-full text-base disabled:bg-muted disabled:text-muted-foreground disabled:opacity-70"
            variant={w.status === 'next' ? 'default' : 'outline'}
            onClick={() => onStart(w.id)}
          >
            {doneToday ? 'Done for today' : !w.today ? `Scheduled for ${w.day}` : w.status === 'next' ? 'Start workout' : 'Start this one instead'}
          </Button>
        )}
      </div>
      {swap && open && (
        <ExerciseSheet id={open} open onOpenChange={(v) => !v && setOpen(null)} api={swap} session={false} onPick={(to) => swap.always(open, to)} />
      )}
    </DrawerContent>
  );
}

export function Program({ onFascia, onRibFlare, plan, profile, days, onStart, onProgress, onPosture, onSettings, swap, sync, stretch }: { onFascia?: () => void; onRibFlare?: () => void; stretch?: StretchCard; plan: Plan; profile?: Profile; days: number; onStart: (id: string, short?: boolean) => void; onProgress: () => void; onPosture?: () => void; onSettings: () => void; swap?: SwapApi; posture?: PostureProp; sync?: Pick<SyncApi, 'user' | 'status' | 'error'> }) {
  const { block, cycle, next, workouts } = plan;
  const c = block[cycle - 1]!;
  const { today, doneToday, sessions, scheduled } = plan;
  const upNext = scheduled[0];
  const preview = next ? next.exercises.slice(0, 3).map((e) => e.name).join(', ') + (next.exercises.length > 3 ? ` and ${next.exercises.length - 3} more` : '') : '';
  const canStartNext = !!next && next.today && !doneToday;

  const doneSets = Math.round(plan.volume.reduce((s, v) => s + v.done, 0));
  // the week's total: what is logged plus what is still to come
  const plannedSets = Math.round(plan.volume.reduce((s, v) => s + v.done + v.planned, 0));
  const strengthEntries = Object.entries(profile?.strength ?? {});
  const trendingLifts = strengthEntries
    .filter(([, vals]) => vals.length >= 2 && vals[0]! > 0)
    .map(([id, vals]) => ({
      name: SEED_BY_ID[id]?.name ?? id,
      pct: Math.round(((vals.at(-1)! / vals[0]!) - 1) * 100),
    }))
    .sort((a, b) => b.pct - a.pct);
  const topLift = trendingLifts[0];

  const postureDays = profile ? daysSincePostureCheck(profile) : null;
  const postureDue = postureDays === null || postureDays >= POSTURE_INTERVAL_DAYS;
  const latestPosture = profile?.postureChecks.at(-1);
  const postureMetric = latestPosture?.kind === 'v3'
    ? [latestPosture.sacralDeg !== undefined && `Pelvis ${latestPosture.sacralDeg.toFixed(1)}°`, latestPosture.headFwdDeg !== undefined && `Neck ${latestPosture.headFwdDeg.toFixed(1)}°`].filter(Boolean).join(' · ') || null
    : latestPosture?.ttwNaturalCm !== undefined
      ? `TTW ${latestPosture.ttwNaturalCm.toFixed(1)} cm`
      : latestPosture?.wallAngelScore !== undefined
        ? `Wall Angel ${latestPosture.wallAngelScore}/3`
        : latestPosture?.plankSec !== undefined
          ? `Plank ${latestPosture.plankSec}s`
          : null;

  // the calendar: real Monday-to-Sunday weeks, with what was done behind today and what is planned from today on
  const thisMonday = weekStartOf(today);
  const oldest = sessions.at(-1)?.date ?? today;
  const minOffset = Math.round((parseIso(weekStartOf(oldest)).getTime() - parseIso(thisMonday).getTime()) / (7 * 86400000));
  const [offset, setOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState(today);
  // a new day brings the calendar back to today
  useEffect(() => { setOffset(0); setSelectedDate(today); }, [today]);
  const monday = addDays(thisMonday, offset * 7);
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    const d = parseIso(date);
    return {
      date,
      label: SHORT_DAY[d.getDay()]!,
      num: d.getDate(),
      isToday: date === today,
      session: sessions.find((x) => x.date === date) ?? null,
      workout: scheduled.find((w) => w.date === date) ?? null,
    };
  });
  const selectedDay = weekDays.find((d) => d.date === selectedDate) ?? weekDays.find((d) => d.isToday) ?? weekDays[0]!;
  const weekDone = new Set(sessions.filter((x) => x.date >= monday && x.date <= weekDays[6]!.date).map((x) => x.date)).size;
  const weekTitle = offset === 0 ? 'This week' : offset === -1 ? 'Last week' : offset === 1 ? 'Next week' : `${dateLabel(monday).slice(4)} – ${dateLabel(weekDays[6]!.date).slice(4)}`;
  const goWeek = (n: number) => {
    const to = offset + n;
    setOffset(to);
    setSelectedDate(to === 0 ? today : addDays(thisMonday, to * 7));
  };

  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-y-auto px-5 pb-6 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-sm font-medium text-foreground">{longDate(today)}</div>
            <button onClick={onProgress} className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" aria-label="Progress">
              <span>{c.isDeload ? 'Lighter week' : `Program week ${cycle} of ${block.length}`} · effort {effortOf(c.rirBySet[0]!)}</span>
              <ChevronRight className="size-3.5" />
            </button>
            {sync && <div className="mt-1"><SyncBadge sync={sync} /></div>}
          </div>
          <button onClick={onSettings} aria-label="Settings" className="-mr-2 p-2 text-muted-foreground"><SettingsIcon className="size-5" /></button>
        </div>

        {next ? (
          <Drawer>
            <section className="animate-rise mt-5 rounded-xl border bg-card p-5" style={{ ["--i" as string]: 1 }} aria-label="Next workout">
              <DrawerTrigger asChild>
                <button className="block w-full text-left active:opacity-80">
                  <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    <span>{doneToday ? 'Done for today' : next.today ? 'Today' : `Next · ${next.day}`}</span>
                    <span className="flex items-center gap-0.5">Details <ChevronRight className="size-3.5" /></span>
                  </div>
                  <h1 className="mt-2 text-[1.9rem] font-bold leading-tight tracking-tight">{next.name}</h1>
                  <p className="mt-2.5 flex items-center gap-4 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1.5"><ListChecks className="size-4" />{next.exercises.length} exercises</span>
                    <span className="flex items-center gap-1.5"><Clock className="size-4" />about {next.minutes} min</span>
                  </p>
                  {next.dueDate && <p className="mt-2 text-sm font-medium">Missed {dateLabel(next.dueDate)}. Moved to today, nothing skipped.</p>}
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{preview}</p>
                </button>
              </DrawerTrigger>
              <div className="mt-5 flex gap-3">
                <Button
                  size="lg"
                  disabled={!canStartNext}
                  className="h-12 flex-1 text-base tracking-tight disabled:bg-muted disabled:text-muted-foreground disabled:opacity-70"
                  onClick={() => onStart(next.id)}
                >
                  {doneToday ? 'Done for today' : !next.today ? `Next · ${next.day}` : 'Start workout'}
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  disabled={!canStartNext}
                  className="h-12 flex-col gap-0 px-4 disabled:border-border disabled:bg-muted disabled:text-muted-foreground disabled:opacity-70"
                  onClick={() => onStart(next.id, true)}
                  aria-label={`Short version, about ${next.short.minutes} minutes`}
                >
                  <span className="flex items-center gap-1 text-sm font-medium tracking-tight"><Zap className="size-3.5" />{next.short.minutes}m</span>
                  <span className="text-[10px] font-normal tracking-wide text-muted-foreground">Short</span>
                </Button>
              </div>
            </section>
            <WorkoutDetail w={next} plan={plan} swap={swap} onStart={onStart} doneToday={doneToday} />
          </Drawer>
        ) : (
          <section className="mt-5 rounded-xl border bg-card p-5">
            <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Week {cycle} of {block.length}</div>
            <h1 className="mt-2 text-[1.9rem] font-bold leading-tight tracking-tight">Week complete</h1>
            {upNext && <p className="mt-2.5 text-sm text-muted-foreground">Next: {upNext.name} on {upNext.day}</p>}
          </section>
        )}

        <section className="animate-rise mt-6" style={{ ["--i" as string]: 2 }} aria-label="Calendar">
          <div className="flex items-center justify-between">
            <div className="flex items-baseline gap-2">
              <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{weekTitle}</h2>
              <span className="text-xs tabular-nums text-muted-foreground">{offset > 0 ? 'planned' : `${weekDone}/${days} done`}</span>
            </div>
            <div className="flex items-center">
              {offset !== 0 && <button onClick={() => goWeek(-offset)} className="px-2 py-1 text-xs font-medium underline underline-offset-4">Today</button>}
              <button onClick={() => goWeek(-1)} disabled={offset <= minOffset} aria-label="Previous week" className="p-1.5 text-muted-foreground disabled:opacity-30"><ChevronLeft className="size-4" /></button>
              <button onClick={() => goWeek(1)} disabled={offset >= WEEKS_AHEAD} aria-label="Next week" className="-mr-1.5 p-1.5 text-muted-foreground disabled:opacity-30"><ChevronRight className="size-4" /></button>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-7 gap-2">
            {weekDays.map((d) => {
              const isSelected = d.date === selectedDay.date;
              return (
                <button
                  key={d.date}
                  onClick={() => setSelectedDate(d.date)}
                  aria-label={`${d.label} ${d.num} · ${d.session ? `${d.session.name}, done` : d.workout ? `${d.workout.name}, planned` : d.date < today ? 'No workout' : 'Rest'}`}
                  aria-pressed={isSelected}
                  className={cn(
                    'flex flex-col items-center rounded-xl border py-2.5 text-center transition-colors',
                    isSelected ? 'border-foreground bg-muted/70' : 'border-border/70 bg-card/40 hover:bg-muted/40',
                    d.isToday && !isSelected && 'border-foreground/40',
                  )}
                >
                  <span className={cn('text-[10px] uppercase tracking-wider', d.isToday ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{d.label}</span>
                  <span className={cn('mt-1 text-sm tabular-nums', d.isToday ? 'font-bold text-foreground' : 'font-medium')}>{d.num}</span>
                  <span className="mt-1.5 flex h-3 items-center justify-center">
                    {d.session ? (
                      <Check className="size-3 text-emerald-500" strokeWidth={2.75} />
                    ) : d.workout?.status === 'next' ? (
                      <span className="size-2 rounded-full bg-foreground" />
                    ) : d.workout ? (
                      <span className="size-2 rounded-full border border-muted-foreground/70" />
                    ) : (
                      <span className="h-0.5 w-2 rounded-full bg-border" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 empty:hidden">
            {selectedDay.isToday && next && !selectedDay.session && selectedDay.workout?.id === next.id ? null : selectedDay.session ? (
              <div className="flex items-center justify-between rounded-xl border bg-card px-4 py-3.5">
                <div>
                  <div className="text-base tracking-tight text-muted-foreground">{selectedDay.session.name}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {selectedDay.isToday ? 'Today' : dateLabel(selectedDay.date)}
                    {selectedDay.session.sets !== undefined && ` · ${selectedDay.session.sets} set${selectedDay.session.sets === 1 ? '' : 's'} · ${selectedDay.session.minutes} min`}
                  </div>
                </div>
                <Check className="size-4 text-emerald-500" />
              </div>
            ) : selectedDay.workout ? (
              <Drawer>
                <DrawerTrigger asChild>
                  <button className="flex w-full items-center justify-between rounded-xl border bg-card px-4 py-3.5 text-left active:bg-muted/50">
                    <div>
                      <div className={cn('text-base tracking-tight', selectedDay.workout.status === 'next' ? 'font-semibold' : 'font-medium')}>
                        {selectedDay.workout.name}
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {selectedDay.isToday ? 'Today' : selectedDay.workout.day} · {selectedDay.workout.exercises.length} exercises · {selectedDay.workout.minutes} min
                      </div>
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </button>
                </DrawerTrigger>
                <WorkoutDetail w={selectedDay.workout} plan={plan} swap={swap} onStart={onStart} doneToday={doneToday} />
              </Drawer>
            ) : (
              <div className="rounded-xl border border-dashed px-4 py-3.5 text-xs text-muted-foreground">
                {selectedDay.isToday ? 'Today' : dateLabel(selectedDay.date)} · {selectedDay.date < today ? 'No workout logged' : 'Rest day'}
              </div>
            )}
          </div>
        </section>

        {plan.program.note && <p className="mt-4 text-sm text-muted-foreground">{plan.program.note}</p>}
        {plan.program.gaps.length > 0 && <p className="mt-2 text-sm text-muted-foreground">No {plan.program.gaps.join(' or ')} exercise yet with your equipment.</p>}

        {sessions.length > 0 && <section className="animate-rise mt-6 grid grid-cols-2 gap-3" style={{ ["--i" as string]: 3 }} aria-label="Progress summary">
          <button onClick={onProgress} className="flex flex-col justify-between rounded-xl border bg-card p-4 text-left active:bg-muted/50">
            <div className="flex w-full items-center justify-between text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              <span>Volume</span>
              <ChevronRight className="size-3.5" />
            </div>
            <div className="mt-2.5 text-2xl font-bold tracking-tight tabular-nums">{doneSets}/{plannedSets} <span className="text-xs font-normal tracking-normal text-muted-foreground">sets</span></div>
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-border">
              <div className="h-full rounded-full bg-foreground transition-all" style={{ width: `${plannedSets > 0 ? Math.min(100, Math.round((doneSets / plannedSets) * 100)) : 0}%` }} />
            </div>
          </button>

          <button onClick={onProgress} className="flex flex-col justify-between rounded-xl border bg-card p-4 text-left active:bg-muted/50">
            <div className="flex w-full items-center justify-between text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              <span>Strength</span>
              <TrendingUp className="size-3.5" />
            </div>
            <div className="mt-2.5 text-2xl font-bold tracking-tight tabular-nums">
              {topLift ? `${topLift.pct >= 0 ? '+' : ''}${topLift.pct}%` : 'Not yet'}
            </div>
            <div className="mt-2 truncate text-xs text-muted-foreground">
              {topLift ? topLift.name : 'Needs 2 sessions'}
            </div>
          </button>
        </section>}

        {onPosture && (
          <section className="animate-rise mt-3" style={{ ["--i" as string]: 4 }} aria-label="Posture summary">
            <button onClick={onPosture} className="flex w-full items-center justify-between rounded-xl border bg-card p-4 text-left active:bg-muted/50">
              <div className="flex items-center gap-3.5">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <PersonStanding className="size-5 text-foreground" />
                </div>
                <div>
                  <div className="text-sm font-semibold tracking-tight">Posture</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {postureDays === null
                      ? 'No baseline check yet · tap to start'
                      : `${postureMetric ? `${postureMetric} · ` : ''}${postureDays === 0 ? 'Checked today' : `${postureDays}d ago`}`}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                {postureDue && <span className="rounded-full bg-foreground px-2.5 py-0.5 text-[11px] font-medium tracking-wide text-background">Due</span>}
                <ChevronRight className="size-4 text-muted-foreground" />
              </div>
            </button>
          </section>
        )}

        {stretch && (
          <section className="animate-rise mt-3" style={{ ["--i" as string]: 5 }} aria-label="Daily stretch">
            <div className="flex items-stretch overflow-hidden rounded-xl border bg-card">
              <button onClick={stretch.onStart} className="flex min-w-0 flex-1 items-center gap-3.5 p-4 text-left active:bg-muted/50">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <Sparkles className="size-5 text-foreground" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold tracking-tight">
                    Daily stretch
                    {stretch.doneToday && <span className="flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400"><Check className="size-3.5" />Done</span>}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-muted-foreground">
                    {stretch.minutes} min · {stretch.moves.join(' · ')}{stretch.streak > 1 ? ` · ${stretch.streak} days in a row` : ''}
                  </div>
                </div>
              </button>
              <button onClick={stretch.onShuffle} aria-label="Pick different stretches" className="flex w-12 shrink-0 items-center justify-center border-l text-muted-foreground active:bg-muted/50">
                <Shuffle className="size-4" />
              </button>
            </div>
          </section>
        )}

        {onRibFlare && (
          <section className="animate-rise mt-3" style={{ ["--i" as string]: 6 }} aria-label="Rib flare breathing">
            <button onClick={onRibFlare} className="flex w-full items-center gap-3.5 rounded-xl border bg-card p-4 text-left active:bg-muted/50">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                <Wind className="size-5 text-foreground" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold tracking-tight">Rib flare breathing</div>
                <div className="mt-0.5 truncate text-xs text-muted-foreground">5 min · Child&apos;s pose · Seated reach</div>
              </div>
              <ChevronRight className="size-4 text-muted-foreground" />
            </button>
          </section>
        )}

        {onFascia && (
          <section className="animate-rise mt-3" style={{ ["--i" as string]: 7 }} aria-label="Stretch and fascia">
            <button onClick={onFascia} className="flex w-full items-center gap-3.5 rounded-xl border bg-card p-4 text-left active:bg-muted/50">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                <Waves className="size-5 text-foreground" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold tracking-tight">Stretch &amp; fascia</div>
                <div className="mt-0.5 truncate text-xs text-muted-foreground">Routines and all exercises</div>
              </div>
              <ChevronRight className="size-4 text-muted-foreground" />
            </button>
          </section>
        )}
      </main>
    </div>
  );
}
