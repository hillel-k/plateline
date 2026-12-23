import type { Profile } from './profile';

/** One entry per set actually logged on the days this program week's workouts were done. */
export function loggedSets(p: Pick<Profile, 'history' | 'doneOn'>): { exerciseId: string; type: 'standard' }[] {
  const days = new Set(Object.values(p.doneOn));
  return Object.entries(p.history).flatMap(([exerciseId, entries]) =>
    entries.filter((e) => days.has(e.d)).flatMap((e) => e.s.map(() => ({ exerciseId, type: 'standard' as const }))),
  );
}
