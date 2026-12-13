import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import { effortOf, type Plan, type PlanWorkout } from '@/lib/plan';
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

export function Program({ plan, days, onStart, onNextWeek, onProgress, onMobility, swap, posture }: { plan: Plan; days: number; onStart: (id: string) => void; onNextWeek: () => void; onProgress: () => void; onMobility?: () => void; swap?: SwapApi; posture?: PostureProp }) {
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

        {next ? (
          <Drawer>
            <section className="mt-4" aria-label="Next workout">
              <DrawerTrigger asChild>
                <button className="block w-full rounded-lg border p-5 text-left active:bg-muted/50">
                  <div className="text-sm text-muted-foreground">{next.today ? 'Today' : `Next · ${next.day}`}</div>
                  <h1 className="mt-1 text-[2rem] font-bold leading-tight tracking-tight">{next.name}</h1>
                  <p className="mt-1 text-sm text-muted-foreground">{next.exercises.length} exercises · about {next.minutes} min</p>
                  <p className="mt-3 text-sm">{preview}</p>
                </button>
              </DrawerTrigger>
              <Button size="lg" className="mt-3 h-14 w-full text-base" onClick={() => onStart(next.id)}>Start workout</Button>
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

        <button onClick={onProgress} className="mt-4 block w-full rounded-lg border p-4 text-left active:bg-muted/50" aria-label="Progress">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">{c.isDeload ? 'Lighter week' : `Week ${cycle} of ${block.length}`}</span>
            <span className="text-sm tabular-nums">{doneN} of {workouts.length} done</span>
          </div>
          <div className="mt-2 flex gap-1.5">
            {workouts.map((w) => <div key={w.id} className={cn('h-1.5 flex-1 rounded-full', w.status === 'done' ? 'bg-foreground' : 'bg-border')} />)}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            Effort {effortOf(c.rirBySet[0]!)} this week{plan.posture ? ` · pulling ${plan.program.balance.pull + plan.program.balance.posture} sets to pushing ${plan.program.balance.push}` : ''}
          </p>
        </button>

        <section className="mt-6" aria-label="This week">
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
                    <span className="text-sm text-muted-foreground">{w.status === 'done' ? 'Done' : ''}</span>
                  </button>
                </DrawerTrigger>
                <WorkoutDetail w={w} plan={plan} swap={swap} onStart={onStart} />
              </Drawer>
            ))}
          </div>
        </section>

        {plan.program.note && <p className="mt-4 text-sm text-muted-foreground">{plan.program.note}</p>}
        {plan.program.gaps.length > 0 && <p className="mt-2 text-sm text-muted-foreground">No {plan.program.gaps.join(' or ')} exercise yet with your equipment.</p>}

        {(posture?.due || onMobility) && (
          <section className="mt-6 divide-y border-y">
            {posture?.due && (
              <button onClick={posture.onStart} className="flex w-full items-baseline justify-between py-3.5 text-left active:bg-muted/50">
                <div>
                  <div className="font-medium">Weekly posture check</div>
                  <div className="text-sm text-muted-foreground">{posture.days === null ? 'Set your starting point' : `Last one ${posture.days} days ago`} · about 3 min</div>
                </div>
                <span className="text-sm text-muted-foreground">Start</span>
              </button>
            )}
            {onMobility && (
              <button onClick={onMobility} className="flex w-full items-baseline justify-between py-3.5 text-left active:bg-muted/50">
                <div>
                  <div className="font-medium">Mobility</div>
                  <div className="text-sm text-muted-foreground">Optional · about 5 min</div>
                </div>
                <span className="text-sm text-muted-foreground">Start</span>
              </button>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
