import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { MuscleMap } from '@/components/MuscleMap';
import { hasPose } from '@/components/PoseLazy';
import { ExerciseVisual } from '@/components/ExerciseVisual';
import { MEDIA_OF } from '@/lib/exerciseMedia';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/Bits';
import { dateLabel } from '@/lib/dates';
import { buildExerciseList, TYPES, type ExerciseItem } from '@/lib/exercises';
import type { Profile } from '@/lib/profile';
import { cn } from '@/lib/utils';

type TypeFilter = 'All' | (typeof TYPES)[number];

function ExerciseDetail({ item, profile, onBack }: { item: ExerciseItem; profile: Profile; onBack: () => void }) {
  const hist = profile.history[item.id] ?? [];
  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-y-auto px-5 pb-8 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button
          onClick={onBack}
          className="-ml-2 flex items-center gap-1 py-2 pr-3 text-sm text-muted-foreground active:text-foreground"
        >
          <ChevronLeft className="size-4" />
          Exercises
        </button>

        <div className="mt-2">
          <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight">{item.name}</h1>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge variant="secondary">{item.type}</Badge>
            <Badge variant="outline" className="capitalize">{item.mechanic}</Badge>
            {item.unilateral && <Badge variant="outline">One side at a time</Badge>}
            <Badge variant={item.fits ? 'secondary' : 'outline'} className={!item.fits ? 'text-muted-foreground' : undefined}>
              {item.fits ? 'Fits your equipment' : `Needs ${item.missing.join(', ')}`}
            </Badge>
          </div>
        </div>

        {(hasPose(item.id) || MEDIA_OF[item.id]) && (
          <div className="mt-5 rounded-lg border bg-card/40 p-3">
            <ExerciseVisual id={item.id} name={item.name} />
          </div>
        )}

        <div className="mt-5 rounded-lg border bg-card/40 px-4 py-4">
          <MuscleMap exercises={[{ muscles: item.muscles }]} />
        </div>

        {item.cue && (
          <div className="mt-5">
            <h2 className="text-sm text-muted-foreground">Form cue</h2>
            <p className="mt-1 text-base leading-relaxed">{item.cue}</p>
          </div>
        )}

        <dl className="mt-5 divide-y border-y text-sm">
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-muted-foreground">Target reps</dt>
            <dd className="text-right font-medium tabular-nums">{item.reps}</dd>
          </div>
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-muted-foreground">Equipment</dt>
            <dd className="text-right font-medium">{item.equipment.join(', ')}</dd>
          </div>
          {!item.fits && item.missing.length > 0 && (
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-muted-foreground">Missing gear</dt>
              <dd className="text-right font-medium text-warning">{item.missing.join(', ')}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-muted-foreground">Main muscles</dt>
            <dd className="text-right font-medium">{item.primary.join(', ')}</dd>
          </div>
          {item.secondary.length > 0 && (
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-muted-foreground">Also works</dt>
              <dd className="text-right">{item.secondary.join(', ')}</dd>
            </div>
          )}
        </dl>

        <section className="mt-6" aria-label="Logged history">
          <h2 className="mb-1 text-sm text-muted-foreground">Logged history</h2>
          {hist.length === 0 ? (
            <p className="border-y py-3 text-sm text-muted-foreground">Nothing logged yet for this exercise.</p>
          ) : (
            <ul className="divide-y border-y text-sm">
              {[...hist].reverse().map((h, i) => (
                <li key={i} className="flex items-baseline justify-between gap-4 py-3">
                  <span className="shrink-0 text-muted-foreground">{dateLabel(h.d)}</span>
                  <span className="text-right tabular-nums">
                    {h.s.map((x) => x.r).join(', ')} reps{h.s[0]?.l ? ` · ${h.s[0].l}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}

export function Exercises({
  profile,
  selectedId,
  onSelect,
}: {
  profile: Profile;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState<TypeFilter>('All');
  const [equipment, setEquipment] = useState<string>('all');
  const [muscle, setMuscle] = useState<string>('all');
  const [onlyFits, setOnlyFits] = useState(false);

  const all = useMemo(() => buildExerciseList(profile), [profile]);

  const equipmentOptions = useMemo(
    () => [...new Set(all.flatMap((e) => e.equipment))].sort((a, b) => a.localeCompare(b)),
    [all],
  );
  const muscleOptions = useMemo(
    () => [...new Set(all.flatMap((e) => [...e.primary, ...e.secondary]))].sort((a, b) => a.localeCompare(b)),
    [all],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((e) => {
      if (type !== 'All' && e.type !== type) return false;
      if (equipment !== 'all' && !e.equipment.includes(equipment)) return false;
      if (muscle !== 'all' && !e.primary.includes(muscle) && !e.secondary.includes(muscle)) return false;
      if (onlyFits && !e.fits) return false;
      if (q && !e.name.toLowerCase().includes(q) && !e.primary.some((m) => m.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [all, type, equipment, muscle, onlyFits, query]);

  const selected = selectedId ? all.find((e) => e.id === selectedId) ?? null : null;
  if (selected) {
    return <ExerciseDetail item={selected} profile={profile} onBack={() => onSelect(null)} />;
  }

  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-y-auto px-5 pb-6 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <h1 className="mt-8 text-[2rem] font-bold leading-tight tracking-tight">Exercises</h1>
        <p className="text-sm text-muted-foreground">
          {filtered.length} of {all.length} exercises
        </p>

        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search exercises or muscles..."
            aria-label="Search exercises"
            className="pl-9 pr-9"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        <div className="-mx-5 mt-3 flex gap-1.5 overflow-x-auto px-5 pb-1" role="tablist" aria-label="Filter by type">
          {(['All', ...TYPES] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={type === t}
              onClick={() => setType(t)}
              className={cn(
                'shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                type === t
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border text-muted-foreground hover:text-foreground',
              )}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <Select value={equipment} onValueChange={setEquipment}>
            <SelectTrigger aria-label="Filter by equipment" className="w-full">
              <SelectValue placeholder="All equipment" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All equipment</SelectItem>
              {equipmentOptions.map((eq) => (
                <SelectItem key={eq} value={eq}>{eq}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={muscle} onValueChange={setMuscle}>
            <SelectTrigger aria-label="Filter by muscle group" className="w-full">
              <SelectValue placeholder="All muscles" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All muscles</SelectItem>
              {muscleOptions.map((m) => (
                <SelectItem key={m} value={m}>{m}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="mt-3 flex items-center justify-between border-b pb-3 text-sm">
          <span className="text-muted-foreground">Fits my equipment</span>
          <Switch on={onlyFits} onChange={setOnlyFits} label="Fits my equipment" />
        </div>

        {filtered.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            No exercises match those filters.
          </div>
        ) : (
          <div className="divide-y border-b">
            {filtered.map((item) => (
              <button
                key={item.id}
                onClick={() => onSelect(item.id)}
                className="flex w-full items-center justify-between gap-3 py-3.5 text-left active:bg-muted/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">{item.name}</span>
                    {!item.fits && (
                      <Badge variant="outline" className="shrink-0 text-[10px] text-muted-foreground">
                        Needs gear
                      </Badge>
                    )}
                  </div>
                  <div className="mt-0.5 truncate text-sm text-muted-foreground">
                    {item.primary.join(', ')} · {item.equipment.join(', ')}
                  </div>
                </div>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
