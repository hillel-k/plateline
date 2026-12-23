/**
 * When each workout of the program lands on the calendar. Pure functions, no I/O.
 *
 * The program is a queue, not a fixed timetable: a missed day moves every remaining workout forward, nothing is
 * skipped, and the rest days between workouts are kept. Dates are local calendar days as yyyy-mm-dd strings.
 */

/** Day offsets inside a training week, spaced so hard days are not back to back where possible. */
export const TRAINING_OFFSETS: Record<number, number[]> = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };

const DAY = 86400000;
const toUtc = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y!, m! - 1, d!); };
const plus = (iso: string, n: number) => new Date(toUtc(iso) + n * DAY).toISOString().slice(0, 10);

/** Days from the previous workout to workout `i` of `n`; for the first one, from the last workout of the round before. */
export function gapBefore(i: number, n: number): number {
  const offsets = TRAINING_OFFSETS[n] ?? Array.from({ length: n }, (_, k) => k);
  return i > 0 ? offsets[i]! - offsets[i - 1]! : Math.max(1, 7 - offsets[n - 1]!);
}

/** True when every workout of the round is done and that day is over, so the next round should begin. */
export function roundIsOver(ids: readonly string[], completed: readonly string[], lastSession: string | null, today: string): boolean {
  return ids.length > 0 && ids.every((id) => completed.includes(id)) && (lastSession === null || lastSession < today);
}

export interface Slot {
  id: string;
  date: string;
  /** 0 = the current round, 1 = the one after it, ... */
  round: number;
  /** set on the next workout when it was due on an earlier day than today */
  dueDate?: string;
}

export interface ScheduleInput {
  /** workout ids of one round, in order */
  ids: readonly string[];
  /** ids already done in the current round */
  completed: readonly string[];
  /** day of the latest finished workout, null if none yet */
  lastSession: string | null;
  today: string;
  /** project later rounds up to this day */
  until: string;
}

/** Workouts still to do, oldest first: the rest of the current round, then later rounds up to `until`. */
export function schedule({ ids, completed, lastSession, today, until }: ScheduleInput): Slot[] {
  const n = ids.length;
  const out: Slot[] = [];
  if (n === 0) return out;
  let prev = lastSession;
  for (let round = 0; ; round++) {
    for (let i = 0; i < n; i++) {
      if (round === 0 && completed.includes(ids[i]!)) continue;
      const due = prev === null ? today : plus(prev, gapBefore(i, n));
      const date = due < today ? today : due;
      if (round > 0 && date > until) return out;
      out.push({ id: ids[i]!, date, round, ...(due < today ? { dueDate: due } : {}) });
      prev = date;
    }
  }
}
