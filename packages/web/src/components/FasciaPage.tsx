import { ChevronLeft, ChevronRight, Waves } from 'lucide-react';

/** What fascia work can and can't do (evidence and sources in docs/FASCIA.md), and the rolling routine. */
export function FasciaPage({ minutes, onBack, onRoll }: { minutes: number; onBack: () => void; onRoll: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 items-center gap-1 px-3 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button onClick={onBack} aria-label="Back" className="p-2 text-muted-foreground"><ChevronLeft className="size-5" /></button>
        <h1 className="text-2xl font-bold tracking-tight">Fascia</h1>
      </header>
      <main className="flex-1 overflow-y-auto px-5 pb-6">
        <p className="mt-3 text-sm leading-relaxed">Fascia is the connective tissue around and between your muscles.</p>

        <button onClick={onRoll} className="mt-4 flex w-full items-center gap-3.5 rounded-xl border bg-card p-4 text-left active:bg-muted/50">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted"><Waves className="size-5 text-foreground" /></div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold tracking-tight">Self-massage roll</div>
            <div className="mt-0.5 text-xs text-muted-foreground">{minutes} min · Quads · Hamstrings · Glutes · Upper back</div>
          </div>
          <ChevronRight className="size-4 text-muted-foreground" />
        </button>

        <p className="mt-2 text-xs text-muted-foreground">You need a tennis ball, and a rolling pin or a firm water bottle.</p>

        <h2 className="mt-6 text-sm text-muted-foreground">What rolling can do</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
          <li>Increase how far you can move, especially if you keep it up for more than 4 weeks.</li>
          <li>Ease muscle soreness a little.</li>
        </ul>
        <h2 className="mt-6 text-sm text-muted-foreground">What it probably doesn&apos;t do</h2>
        <p className="mt-2 text-sm leading-relaxed">Break up or reshape fascia. The forces needed to deform the tough layers are far higher than rolling gives.</p>
      </main>
    </div>
  );
}
