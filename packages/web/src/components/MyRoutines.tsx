import { useRef, useState } from 'react';
import { ChevronRight, Trash2, Upload } from 'lucide-react';
import { buildCustom, mobilityMinutes, parseRoutines, type CustomRoutine } from '@plateline/engine';
import { updateProfile } from '@/lib/profile';

/** Routines the user imported from a file. Importing one with the same id replaces it. */
export function MyRoutines({ routines, onStart }: { routines: CustomRoutine[]; onStart: (id: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const [removing, setRemoving] = useState<string | null>(null);

  const load = async (file: File) => {
    let added: CustomRoutine[] = [];
    try { added = parseRoutines(JSON.parse(await file.text())); } catch { /* not JSON */ }
    if (!added.length) { setMessage('No routines found in that file.'); return; }
    const ids = new Set(added.map((r) => r.id));
    updateProfile((p) => ({ routines: [...p.routines.filter((r) => !ids.has(r.id)), ...added] }));
    setMessage(`Added ${added.length} routine${added.length === 1 ? '' : 's'}.`);
  };

  return (
    <section>
      <h2 className="mt-6 text-sm text-muted-foreground">My routines</h2>
      {routines.length > 0 && (
        <ul className="mt-2 divide-y rounded-xl border bg-card">
          {routines.map((r) => (
            <li key={r.id} className="flex items-stretch">
              <button onClick={() => onStart(r.id)} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{r.name}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{mobilityMinutes(buildCustom(r))} min · {r.moves.length} moves{r.note ? ` · ${r.note}` : ''}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
              {removing === r.id ? (
                <button onClick={() => { setRemoving(null); updateProfile((p) => ({ routines: p.routines.filter((x) => x.id !== r.id) })); }} onBlur={() => setRemoving(null)} autoFocus className="shrink-0 border-l px-3 text-xs font-semibold text-destructive">Remove</button>
              ) : (
                <button onClick={() => setRemoving(r.id)} aria-label={`Remove ${r.name}`} className="flex w-11 shrink-0 items-center justify-center border-l text-muted-foreground"><Trash2 className="size-4" /></button>
              )}
            </li>
          ))}
        </ul>
      )}
      <button onClick={() => input.current?.click()} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed py-3 text-sm text-muted-foreground">
        <Upload className="size-4" /> Import a routine file
      </button>
      <input ref={input} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f); e.target.value = ''; }} />
      {message && <p role="status" className="mt-2 text-xs text-muted-foreground">{message}</p>}
    </section>
  );
}
