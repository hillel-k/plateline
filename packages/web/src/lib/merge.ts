import { parseRoutines } from '@plateline/engine';
import type { Profile } from './profile';

/** Combines two copies of one profile that each changed since they last agreed, so no logged work is lost. */

const union = <T>(a: T[], b: T[], key: (v: T) => string): T[] => {
  const out = new Map<string, T>();
  for (const v of [...a, ...b]) if (!out.has(key(v))) out.set(key(v), v);
  return [...out.values()];
};
const byKey = <T>(a: Record<string, T>, b: Record<string, T>, both: (x: T, y: T) => T): Record<string, T> => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = k in out ? both(out[k]!, v) : v;
  return out;
};

/** `newer` wins for settings and choices; logged work is taken from both. */
export function mergeProfiles(newer: Profile, older: Profile): Profile {
  // the copy further into the program says which workouts of the week are done
  const ahead = older.week > newer.week ? older : newer;
  const sameWeek = newer.week === older.week;
  const history = byKey(newer.history, older.history, (x, y) => union(x, y, (e) => JSON.stringify(e)).sort((a, b) => a.d.localeCompare(b.d)).slice(-40));
  // estimates follow whichever copy logged this exercise more recently
  const olderIsFresher = (id: string) => (older.history[id]?.at(-1)?.d ?? '') > (newer.history[id]?.at(-1)?.d ?? '');
  const states = { ...older.states, ...newer.states };
  const strength = { ...older.strength, ...newer.strength };
  for (const id of Object.keys(older.states)) if (olderIsFresher(id)) states[id] = older.states[id]!;
  for (const id of Object.keys(older.strength)) if (olderIsFresher(id) || (older.strength[id]!.length > (newer.strength[id]?.length ?? 0))) strength[id] = older.strength[id]!;
  return {
    ...newer,
    onboarded: newer.onboarded || older.onboarded,
    exp: newer.exp ?? older.exp,
    maxReps: { ...older.maxReps, ...newer.maxReps },
    week: ahead.week,
    completed: sameWeek ? union(newer.completed, older.completed, String) : ahead.completed,
    doneOn: sameWeek ? { ...older.doneOn, ...newer.doneOn } : ahead.doneOn,
    history,
    states,
    strength,
    recent: union(newer.recent, older.recent, (r) => `${r.date}|${r.name}|${r.sets}|${r.minutes}`).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 60),
    postureChecks: union(newer.postureChecks, older.postureChecks, (c) => c.date).sort((a, b) => a.date.localeCompare(b.date)),
    routines: union(newer.routines ?? [], older.routines ?? [], (r) => r.id),
    stretchDays: union(newer.stretchDays, older.stretchDays, String).sort().slice(-60),
  };
}

/** Adds the server's default routines when that file is new to this account; null when there is nothing to do. */
export function withDefaults(p: Pick<Profile, 'routines' | 'defaultRoutines'>, raw: unknown): Pick<Profile, 'routines' | 'defaultRoutines'> | null {
  const incoming = parseRoutines(raw);
  if (!incoming.length) return null;
  const text = JSON.stringify(incoming);
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (Math.imul(hash, 31) + text.charCodeAt(i)) | 0;
  const version = `${text.length}:${hash >>> 0}`;
  if (version === p.defaultRoutines) return null;
  const ids = new Set(incoming.map((r) => r.id));
  return { routines: [...p.routines.filter((r) => !ids.has(r.id)), ...incoming], defaultRoutines: version };
}

export interface SyncMark { user: string; at: number }
export type SyncStep = 'push' | 'pull' | 'merge' | 'none';

/**
 * What to do with the two copies. `mark` is the server version this device last agreed with,
 * `localAt` when this device last changed something, `remoteAt` the server's version (null = none yet).
 */
export function syncStep(o: { user: string; mark: SyncMark | null; localAt: number; remoteAt: number | null; onboarded: boolean }): SyncStep {
  if (o.remoteAt === null) return o.onboarded ? 'push' : 'none';
  // a phone with nothing on it takes the account's copy, unless it was just reset on purpose
  const reset = o.mark?.user === o.user && o.localAt > o.mark.at;
  if (!o.onboarded && !reset) return 'pull';
  // data that belongs to another account is never mixed into this one
  if (o.mark && o.mark.user !== o.user) return 'pull';
  if (!o.mark) return 'merge';
  const theirs = o.remoteAt !== o.mark.at;
  const ours = o.localAt > o.mark.at;
  return theirs ? (ours ? 'merge' : 'pull') : ours ? 'push' : 'none';
}
