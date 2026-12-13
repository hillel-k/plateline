import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import { BLOCK, CURRENT_CYCLE, WEEK, effortOf, type PlanWorkout } from '@/lib/program';
import { useTheme } from '@/lib/theme';
import { summaryLine, type Selection } from '@/lib/gym';

const cycle = BLOCK[CURRENT_CYCLE - 1]!;

function WorkoutDetail({ w }: { w: PlanWorkout }) {
  const reps = `${cycle.repMin}–${cycle.repMax}`;
  return (
    <DrawerContent>
      <DrawerHeader>
        <DrawerTitle>{w.name}</DrawerTitle>
        <DrawerDescription>{w.day} · about {w.minutes} min · {w.exercises.length} exercises</DrawerDescription>
      </DrawerHeader>
      <div className="mx-4 mb-8 divide-y border-y">
        {w.exercises.map((e) => (
          <div key={e.id} className="flex items-baseline justify-between py-3">
            <div>
              <div className="font-medium">{e.name}</div>
              <div className="text-sm text-muted-foreground">{e.kind === 'band' ? 'Band' : 'Bodyweight'}</div>
            </div>
            <div className="text-right text-sm tabular-nums">
              <div>{cycle.sets} sets × {reps}</div>
              <div className="text-muted-foreground">effort {effortOf(cycle.rirBySet[0]!)}</div>
            </div>
          </div>
        ))}
      </div>
    </DrawerContent>
  );
}

export function Program({ onStart, onEditGym, sel }: { onStart: () => void; onEditGym: () => void; sel: Selection }) {
  const [dark, toggle] = useTheme();
  const next = WEEK.find((w) => w.status === 'next')!;
  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-y-auto px-5 pb-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Home strength</span>
          <button onClick={toggle} aria-label="Toggle theme" className="-mr-2 p-2 text-muted-foreground">{dark ? <Sun className="size-5" /> : <Moon className="size-5" />}</button>
        </div>
        <h1 className="text-[2rem] font-bold leading-tight tracking-tight">Program</h1>
        <p className="text-sm text-muted-foreground">Week {CURRENT_CYCLE} of {BLOCK.length} · 4 workouts a week</p>

        <section className="mt-6" aria-label="Block">
          <div className="grid grid-cols-4 gap-3">
            {BLOCK.map((c, i) => {
              const cur = i + 1 === CURRENT_CYCLE;
              const past = i + 1 < CURRENT_CYCLE;
              return (
                <div key={i} className={cn('border-t-2 pt-2', cur ? 'border-foreground' : past ? 'border-foreground/40' : 'border-border')}>
                  <div className={cn('text-xs', cur ? 'font-semibold' : 'text-muted-foreground')}>{c.isDeload ? 'Deload' : `Week ${i + 1}`}</div>
                  <div className={cn('text-2xl font-semibold tabular-nums', !cur && 'text-muted-foreground')}>{effortOf(c.rirBySet[0]!)}</div>
                  <div className="text-xs text-muted-foreground">{c.isDeload ? `${c.sets} sets` : 'effort'}</div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            This week: {cycle.sets} sets of {cycle.repMin}–{cycle.repMax} reps, effort {effortOf(cycle.rirBySet[0]!)}. Effort rises each week, then a lighter week resets it.
          </p>
        </section>

        <section className="mt-6" aria-label="This week">
          <h2 className="text-sm text-muted-foreground">This week</h2>
          <div className="mt-1 divide-y border-y">
            {WEEK.map((w) => (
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
                <WorkoutDetail w={w} />
              </Drawer>
            ))}
          </div>
        </section>

        <section className="mt-6 pb-2">
          <h2 className="text-sm text-muted-foreground">Equipment</h2>
          <div className="mt-1 flex items-baseline justify-between">
            <span>{summaryLine(sel)}</span>
            <button className="-my-3 py-3 pl-4 text-sm text-muted-foreground underline underline-offset-4" onClick={onEditGym}>Edit</button>
          </div>
        </section>
      </main>
      <div className="shrink-0 border-t bg-background px-5 pb-3 pt-3">
        <Button size="lg" className="h-14 w-full text-base" onClick={onStart}>Start {next.name}</Button>
      </div>
    </div>
  );
}
