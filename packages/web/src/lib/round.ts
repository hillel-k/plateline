import { roundIsOver } from '@plateline/engine';
import type { Profile } from './profile';

/** Every day with a finished workout, from all the places one is recorded. */
export function trainingDays(p: Profile): string[] {
  const days = new Set<string>(Object.values(p.doneOn));
  for (const r of p.recent) if (r.date) days.add(r.date);
  for (const entries of Object.values(p.history)) for (const e of entries) days.add(e.d);
  return [...days].sort();
}

/**
 * The profile as it stands today: once a finished round's last day is over, the next round has begun.
 * Computed rather than saved on a timer, so it is written only along with the next real change.
 */
export function currentRound(p: Profile, ids: readonly string[], today: string): Profile {
  return roundIsOver(ids, p.completed, trainingDays(p).at(-1) ?? null, today) ? { ...p, completed: [], doneOn: {}, week: p.week + 1 } : p;
}
