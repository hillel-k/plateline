import { availableExercises, resolveExercise, type Exercise, type Gym } from './catalog';
import { SEED_EXERCISES } from './exercises.seed';

/** Patterns that train much the same muscles and can stand in for each other. */
const FAMILY: Record<string, string> = { rear_delt: 'blade', scap: 'blade', cuff: 'blade', hamstring_curl: 'hinge' };
const family = (pattern: string) => FAMILY[pattern] ?? pattern;

export interface Alternative {
  exercise: Exercise;
  /** short plain reason */
  note: string;
}

/** Return the next harder feasible exercise in the same progressionGroup, or null if at the top. */
export function nextProgression(exerciseId: string, gym?: Gym, pool: Exercise[] = SEED_EXERCISES): Exercise | null {
  const cur = pool.find((e) => e.id === exerciseId);
  if (!cur?.progressionGroup) return null;
  const chain = pool.filter((e) => e.progressionGroup === cur.progressionGroup);
  const idx = chain.findIndex((e) => e.id === exerciseId);
  if (idx < 0) return null;
  for (let i = idx + 1; i < chain.length; i++) {
    const cand = chain[i]!;
    if (!gym || resolveExercise(cand, gym).feasible) return cand;
  }
  return null;
}

/**
 * Exercises the gym can do that can replace `ex`, best match first:
 * same movement, then same compound/isolation type, then a stable name order.
 */
export function alternatives(ex: Exercise, gym: Gym, pool: Exercise[] = SEED_EXERCISES): Alternative[] {
  const fam = family(ex.pattern);
  return availableExercises(gym, pool)
    .filter((e) => e.id !== ex.id && family(e.pattern) === fam)
    .map((e) => {
      const same = e.pattern === ex.pattern;
      const rank = (same ? 0 : 2) + (e.mechanic === ex.mechanic ? 0 : 1);
      return { exercise: e, rank, note: same ? (e.mechanic === ex.mechanic ? 'Same movement' : 'Same movement, different type') : 'Similar muscles' };
    })
    .sort((a, b) => a.rank - b.rank || a.exercise.name.localeCompare(b.exercise.name))
    .map(({ exercise, note }) => ({ exercise, note }));
}
