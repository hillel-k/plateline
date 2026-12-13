import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import { effortOf, type Plan, type PlanWorkout } from '@/lib/plan';
import { useTheme } from '@/lib/theme';
import { useState } from 'react';
import { ExerciseSheet } from '@/components/ExerciseSheet';
import type { SwapApi } from '@/lib/swap';
import { summaryLine, type Selection } from '@/lib/gym';

function WorkoutDetail({ w, plan, swap }: { w: PlanWorkout; plan: Plan; swap?: SwapApi; posture?: { due: boolean; days: number | null; onStart: () => void } }) {
  const c = plan.block[plan.cycle - 1]!;
  const [open, setOpen] = useState<string | null>(null);
  return (
    <DrawerContent>
      <DrawerHeader>
        <DrawerTitle>{w.name}</DrawerTitle>
        <DrawerDescription>{w.day} · about {w.minutes} min · {w.exercises.length} exercises</DrawerDescription>
      </DrawerHeader>
      <div className="mx-4 mb-8 max-h-[60dvh] divide-y overflow-y-auto border-y">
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
      {swap && open && (
        <ExerciseSheet id={open} open onOpenChange={(v) => !v && setOpen(null)} api={swap} session={false} onPick={(to) => swap.always(open, to)} />
      )}
    </DrawerContent>
  );
}

export function Program({ plan, sel, days, onStart, onNextWeek, onEditGym, onMobility, swap, posture }: { plan: Plan; sel: Selection; days: number; onStart: () => void; onNextWeek: () => void; onEditGym: () => void; onMobility?: () => void; swap?: SwapApi; posture?: { due: boolean; days: number | null; onStart: () => void } }) {
  const [dark, toggle] = useTheme();
  const { block, cycle, next } = plan;
  const c = block[cycle - 1]!;
  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-y-auto px-5 pb-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">{plan.program.split}</span>
          <button onClick={toggle} aria-label="Toggle theme" className="-mr-2 p-2 text-muted-foreground">{dark ? <Sun className="size-5" /> : <Moon className="size-5" />}</button>
        </div>
        <h1 className="text-[2rem] font-bold leading-tight tracking-tight">Program</h1>
        <p className="text-sm text-muted-foreground">Week {cycle} of {block.length} · {days} workouts a week</p>

        <section className="mt-6" aria-label="Block">
          <div className="grid grid-cols-4 gap-3">
            {block.map((b, i) => {
              const cur = i + 1 === cycle;
              const past = i + 1 < cycle;
              return (
                <div key={i} className={cn('border-t-2 pt-2', cur ? 'border-foreground' : past ? 'border-foreground/40' : 'border-border')}>
                  <div className={cn('text-xs', cur ? 'font-semibold' : 'text-muted-foreground')}>{b.isDeload ? 'Deload' : `Week ${i + 1}`}</div>
                  <div className={cn('text-2xl font-semibold tabular-nums', !cur && 'text-muted-foreground')}>{effortOf(b.rirBySet[0]!)}</div>
                  <div className="text-xs text-muted-foreground">{b.isDeload ? `${b.sets} sets` : 'effort'}</div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            This week: up to {c.sets} sets per exercise at effort {effortOf(c.rirBySet[0]!)}. Effort rises each week, then a lighter week resets it.
          </p>
        </section>

        {plan.program.note && <p className="mt-4 text-sm">{plan.program.note}</p>}
        {plan.program.gaps.length > 0 && (
          <p className="mt-2 text-sm text-muted-foreground">No {plan.program.gaps.join(' or ')} exercise yet with your equipment.</p>
        )}

        <section className="mt-6" aria-label="This week">
          <h2 className="text-sm text-muted-foreground">This week</h2>
          <div className="mt-1 divide-y border-y">
            {plan.workouts.map((w) => (
              <Drawer key={w.id}>
                <DrawerTrigger asChild>
                  <button className="flex w-full items-center justify-between py-4 text-left active:bg-muted/50">
                    <div className="flex items-baseline gap-4">
                      <span className={cn('w-8 text-sm', w.status === 'next' ? 'font-semibold' : 'text-muted-foreground')}>{w.day}</span>
                      <div>
                        <div className={cn('text-lg', w.status === 'next' ? 'font-semibold' : w.status === 'done' ? 'text-muted-foreground' : 'font-medium')}>{w.name}</div>
                        <div className="text-sm text-muted-foreground">{w.exercises.length} exercises · {w.minutes} min</div>
                      </div>
                    </div>
                    <span className={cn('text-sm', w.status === 'next' ? 'font-semibold' : 'text-muted-foreground')}>{w.status === 'done' ? 'Done' : w.status === 'next' ? 'Next' : ''}</span>
                  </button>
                </DrawerTrigger>
                <WorkoutDetail w={w} plan={plan} swap={swap} />
              </Drawer>
            ))}
          </div>
        </section>

        {plan.posture && (
          <p className="mt-3 text-sm text-muted-foreground">Weekly hard sets: pushing {plan.program.balance.push}, pulling {plan.program.balance.pull}, shoulder-blade and back work {plan.program.balance.posture}.</p>
        )}
        {posture?.due && (
          <button onClick={posture.onStart} className="mt-6 flex w-full items-baseline justify-between border-y py-4 text-left active:bg-muted/50">
            <div>
              <div className="text-lg font-medium">Weekly posture check</div>
              <div className="text-sm text-muted-foreground">{posture.days === null ? 'Set your starting point' : `Last one ${posture.days} days ago`} · about 3 min</div>
            </div>
            <span className="text-sm text-muted-foreground">Start</span>
          </button>
        )}
        {onMobility && (
          <button onClick={onMobility} className="mt-6 flex w-full items-baseline justify-between border-y py-4 text-left active:bg-muted/50">
            <div>
              <div className="text-lg font-medium">Mobility</div>
              <div className="text-sm text-muted-foreground">Optional · about 5 min</div>
            </div>
            <span className="text-sm text-muted-foreground">Start</span>
          </button>
        )}

        <section className="mt-6 pb-2">
          <h2 className="text-sm text-muted-foreground">Equipment</h2>
          <div className="mt-1 flex items-baseline justify-between gap-3">
            <span>{summaryLine(sel)}</span>
            <button className="-my-3 shrink-0 py-3 pl-4 text-sm text-muted-foreground underline underline-offset-4" onClick={onEditGym}>Edit</button>
          </div>
        </section>
      </main>
      <div className="shrink-0 border-t bg-background px-5 pb-3 pt-3">
        {next ? (
          <Button size="lg" className="h-14 w-full text-base" onClick={onStart}>Start {next.name}</Button>
        ) : (
          <Button size="lg" className="h-14 w-full text-base" onClick={onNextWeek}>Week complete. Start next week</Button>
        )}
      </div>
    </div>
  );
}
