import { Check, ChevronRight, Clock, ListChecks, Moon, PersonStanding, Sun, Zap } from 'lucide-react';
import { MuscleMap } from '@/components/MuscleMap';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import { effortOf, type Plan, type PlanWorkout } from '@/lib/plan';
import { POSTURE_INTERVAL_DAYS } from '@/lib/profile';
import { useTheme } from '@/lib/theme';
import { useState } from 'react';
import { ExerciseSheet } from '@/components/ExerciseSheet';
import type { SwapApi } from '@/lib/swap';
import { longDate, isoDate } from '@/lib/dates';

type PostureProp = { due: boolean; days: number | null; onStart: () => void };

function WorkoutDetail({ w, plan, swap, onStart }: { w: PlanWorkout; plan: Plan; swap?: SwapApi; onStart: (id: string) => void }) {
  const c = plan.block[plan.cycle - 1]!;
  const [open, setOpen] = useState<string | null>(null);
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
          <Button size="lg" className="h-14 w-full text-base" variant={w.status === 'next' ? 'default' : 'outline'} onClick={() => onStart(w.id)}>
            {w.status === 'next' ? 'Start workout' : 'Start this one instead'}
          </Button>
        )}
      </div>
      {swap && open && (
        <ExerciseSheet id={open} open onOpenChange={(v) => !v && setOpen(null)} api={swap} session={false} onPick={(to) => swap.always(open, to)} />
      )}
    </DrawerContent>
  );
}

export function Program({ plan, days, onStart, onNextWeek, onProgress, onMobility, swap, posture }: { plan: Plan; days: number; onStart: (id: string, short?: boolean) => void; onNextWeek: () => void; onProgress: () => void; onMobility?: () => void; swap?: SwapApi; posture?: PostureProp }) {
  const [dark, toggle] = useTheme();
  const { block, cycle, next, workouts } = plan;
  const c = block[cycle - 1]!;
  const doneN = workouts.filter((w) => w.status === 'done').length;
  const preview = next ? next.exercises.slice(0, 3).map((e) => e.name).join(', ') + (next.exercises.length > 3 ? ` and ${next.exercises.length - 3} more` : '') : '';
  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-y-auto px-5 pb-6 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">{longDate(isoDate())}</span>
          <button onClick={toggle} aria-label="Toggle theme" className="-mr-2 p-2 text-muted-foreground">{dark ? <Sun className="size-5" /> : <Moon className="size-5" />}</button>
        </div>

        <button onClick={onProgress} className="animate-rise mt-3 block w-full rounded-lg border px-4 py-3 text-left active:bg-muted/50" aria-label="Progress">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">{c.isDeload ? 'Lighter week' : `Week ${cycle} of ${block.length}`} · effort {effortOf(c.rirBySet[0]!)}</span>
            <span className="flex items-center gap-1 tabular-nums">{doneN} of {workouts.length} done<ChevronRight className="size-4 text-muted-foreground" /></span>
          </div>
          <div className="mt-2 flex gap-1.5">
            {workouts.map((w) => <div key={w.id} className={cn('h-1.5 flex-1 rounded-full transition-colors duration-500', w.status === 'done' ? 'bg-foreground' : 'bg-border')} />)}
          </div>
        </button>

        {(posture || onMobility) && (
          <Drawer>
            <DrawerTrigger asChild>
              <button className="animate-rise mt-2.5 flex w-full items-center justify-between rounded-lg border px-4 py-2.5 text-left active:bg-muted/50" aria-label="Posture and mobility">
                <div className="flex items-center gap-2.5">
                  <PersonStanding className="size-4 shrink-0 text-muted-foreground" />
                  <div>
                    <div className="text-sm font-medium">Posture &amp; Mobility</div>
                    <div className="text-xs text-muted-foreground">
                      {posture?.due
                        ? (posture.days === null ? 'Set posture baseline' : `Check due (${posture.days}d ago)`)
                        : posture
                          ? `Next check in ${Math.max(1, POSTURE_INTERVAL_DAYS - (posture.days ?? 0))}d`
                          : 'Warm-up & posture check'}
                      {onMobility ? ' · 5-min routine' : ''}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {posture?.due && <span className="rounded-full bg-foreground px-2 py-0.5 text-[11px] font-medium text-background">Due</span>}
                  <ChevronRight className="size-4 text-muted-foreground" />
                </div>
              </button>
            </DrawerTrigger>
            <DrawerContent>
              <DrawerHeader>
                <DrawerTitle>Posture &amp; Mobility</DrawerTitle>
                <DrawerDescription>
                  {plan.posture
                    ? `This week: ${plan.program.balance.pull + plan.program.balance.posture} pull & posture sets vs ${plan.program.balance.push} push sets.`
                    : 'Optional warm-up and posture tracking.'}
                </DrawerDescription>
              </DrawerHeader>
              <div className="mx-4 mb-8 divide-y border-y">
                {onMobility && (
                  <DrawerClose asChild>
                    <button onClick={onMobility} className="flex w-full items-baseline justify-between py-3.5 text-left active:bg-muted/50">
                      <div>
                        <div className="font-medium">Mobility warm-up</div>
                        <div className="text-sm text-muted-foreground">Hips, thoracic extension, chest, neck &amp; Wall Angels · about 5 min</div>
                      </div>
                      <span className="text-sm font-medium underline underline-offset-4">Start</span>
                    </button>
                  </DrawerClose>
                )}
                {posture && (
                  <DrawerClose asChild>
                    <button onClick={posture.onStart} className="flex w-full items-baseline justify-between py-3.5 text-left active:bg-muted/50">
                      <div>
                        <div className="font-medium">Posture check</div>
                        <div className="text-sm text-muted-foreground">
                          {posture.days === null ? 'Set your starting point (wall/floor cm, holds & optional mirror)' : `Last check ${posture.days} days ago · ${posture.due ? 'retest due' : 'view trends'}`}
                        </div>
                      </div>
                      <span className="text-sm font-medium underline underline-offset-4">{posture.due ? 'Start' : 'Open'}</span>
                    </button>
                  </DrawerClose>
                )}
              </div>
            </DrawerContent>
          </Drawer>
        )}

        {next ? (
          <Drawer>
            <section className="animate-rise mt-3" style={{ ["--i" as string]: 1 }} aria-label="Next workout">
              <DrawerTrigger asChild>
                <button className="block w-full rounded-lg border p-5 text-left active:bg-muted/50">
                  <div className="text-sm text-muted-foreground">{next.today ? 'Today' : `Next · ${next.day}`}</div>
                  <h1 className="mt-1 text-[2rem] font-bold leading-tight tracking-tight">{next.name}</h1>
                  <p className="mt-2 flex items-center gap-4 text-sm text-muted-foreground"><span className="flex items-center gap-1.5"><ListChecks className="size-4" />{next.exercises.length} exercises</span><span className="flex items-center gap-1.5"><Clock className="size-4" />about {next.minutes} min</span></p>
                  <p className="mt-3 text-sm">{preview}</p>
                </button>
              </DrawerTrigger>
              <div className="mt-3 flex gap-3">
                <Button size="lg" className="h-14 flex-1 text-base" onClick={() => onStart(next.id)}>Start workout</Button>
                <Button size="lg" variant="outline" className="h-14 flex-col gap-0 px-5" onClick={() => onStart(next.id, true)} aria-label={`Short version, about ${next.short.minutes} minutes`}>
                  <span className="flex items-center gap-1.5 text-base"><Zap className="size-4" />{next.short.minutes} min</span>
                  <span className="text-xs font-normal text-muted-foreground">Short</span>
                </Button>
              </div>
            </section>
            <WorkoutDetail w={next} plan={plan} swap={swap} onStart={onStart} />
          </Drawer>
        ) : (
          <section className="mt-4 rounded-lg border p-5">
            <div className="text-sm text-muted-foreground">Week {cycle} of {block.length}</div>
            <h1 className="mt-1 text-[2rem] font-bold leading-tight tracking-tight">Week complete</h1>
            <Button size="lg" className="mt-4 h-14 w-full text-base" onClick={onNextWeek}>Start next week</Button>
          </section>
        )}

        <section className="animate-rise mt-6" style={{ ["--i" as string]: 2 }} aria-label="This week">
          <h2 className="text-sm text-muted-foreground">This week · {days} workouts</h2>
          <div className="mt-1 divide-y border-y">
            {workouts.map((w) => (
              <Drawer key={w.id}>
                <DrawerTrigger asChild>
                  <button className="flex w-full items-center justify-between py-3.5 text-left active:bg-muted/50">
                    <div>
                      <div className={cn('text-lg', w.status === 'next' ? 'font-semibold' : w.status === 'done' ? 'text-muted-foreground' : 'font-medium')}>{w.name}</div>
                      <div className="text-sm text-muted-foreground">{w.today ? 'Today' : w.day} · {w.exercises.length} exercises · {w.minutes} min</div>
                    </div>
                    {w.status === 'done' ? <Check className="size-5 text-muted-foreground" /> : <ChevronRight className="size-5 text-muted-foreground" />}
                  </button>
                </DrawerTrigger>
                <WorkoutDetail w={w} plan={plan} swap={swap} onStart={onStart} />
              </Drawer>
            ))}
          </div>
        </section>

        {plan.program.note && <p className="mt-4 text-sm text-muted-foreground">{plan.program.note}</p>}
        {plan.program.gaps.length > 0 && <p className="mt-2 text-sm text-muted-foreground">No {plan.program.gaps.join(' or ')} exercise yet with your equipment.</p>}
      </main>
    </div>
  );
}
