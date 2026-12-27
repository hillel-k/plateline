import { useState } from 'react';
import { ChevronDown, ChevronRight, Sparkles, Waves, Wind } from 'lucide-react';
import { MOBILITY_ITEMS, RIB_FLARE_ITEMS, ROLL_ITEMS, type CustomRoutine, type MobilityItem } from '@plateline/engine';
import { MyRoutines } from '@/components/MyRoutines';
import { ExerciseVisual } from '@/components/ExerciseVisual';
import { hasPose } from '@/components/PoseLazy';
import { MEDIA_OF } from '@/lib/exerciseMedia';
import { cn } from '@/lib/utils';

const GROUPS: { title: string; items: MobilityItem[] }[] = [
  { title: 'Stretches', items: MOBILITY_ITEMS },
  { title: 'Ball massage', items: ROLL_ITEMS },
  { title: 'Rib flare breathing', items: RIB_FLARE_ITEMS.filter((i) => i.phases) },
];

function Start({ icon: Icon, name, detail, onClick }: { icon: typeof Waves; name: string; detail: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3.5 rounded-xl border bg-card p-4 text-left active:bg-muted/50">
      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted"><Icon className="size-5 text-foreground" /></div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold tracking-tight">{name}</div>
        <div className="mt-0.5 text-xs text-muted-foreground">{detail}</div>
      </div>
      <ChevronRight className="size-4 text-muted-foreground" />
    </button>
  );
}

/** Stretch and fascia: routines to start, then every move. Evidence and sources are in docs/FASCIA.md. */
export function FasciaPage({ stretch, rollMinutes, onStretch, onRoll, onRibFlare, routines, onRoutine }: {
  stretch: { minutes: number; moves: string[] };
  rollMinutes: number;
  onStretch: () => void;
  onRoll: () => void;
  onRibFlare: () => void;
  routines: CustomRoutine[];
  onRoutine: (id: string) => void;
}) {
  // one open at a time, so only one 3D figure is ever running
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="flex h-full flex-col">
      <header className="shrink-0 px-5 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <h1 className="text-2xl font-bold tracking-tight">Stretch &amp; fascia</h1>
      </header>
      <main className="flex-1 overflow-y-auto px-5 pb-6">
        <div className="mt-3 space-y-3">
          <Start icon={Sparkles} name="Daily stretch" detail={`${stretch.minutes} min · ${stretch.moves.join(' · ')}`} onClick={onStretch} />
          <Start icon={Waves} name="Ball massage" detail={`${rollMinutes} min · Thighs · Glutes · Upper back · Chest`} onClick={onRoll} />
          <Start icon={Wind} name="Rib flare breathing" detail="5 min · Child's pose · Seated reach" onClick={onRibFlare} />
        </div>

        <MyRoutines routines={routines} onStart={onRoutine} />

        {GROUPS.map((g) => (
          <section key={g.title}>
            <h2 className="mt-6 text-sm text-muted-foreground">{g.title}</h2>
            <ul className="mt-2 divide-y rounded-xl border bg-card">
              {g.items.map((i) => (
                <li key={i.id}>
                  <button onClick={() => setOpen(open === i.id ? null : i.id)} aria-expanded={open === i.id} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium">
                    {i.name}
                    <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open === i.id && 'rotate-180')} />
                  </button>
                  {open === i.id && (
                    <div className="px-4 pb-4">
                      {(hasPose(i.id) || MEDIA_OF[i.id]) && <ExerciseVisual id={i.id} name={i.name} compact />}
                      <p className="mt-2 text-sm leading-relaxed">{i.cue}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{i.seconds} seconds{i.sides === 2 ? ' each side' : ''}{i.rounds ? ` · ${i.rounds} sets` : ''}</p>
                      {i.video && <a href={i.video} target="_blank" rel="noreferrer" className="mt-1 inline-block py-1 text-sm text-muted-foreground underline underline-offset-4">Watch the demo (YouTube)</a>}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}

        <h2 className="mt-6 text-sm text-muted-foreground">What ball massage can do</h2>
        <p className="mt-2 text-sm leading-relaxed">It may help you move further and ease soreness a little. It probably doesn&apos;t break up or reshape fascia. Most of the research used foam rollers.</p>
      </main>
    </div>
  );
}
