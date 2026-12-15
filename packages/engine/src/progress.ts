/**
 * Progress stats for the Progress screen. Pure functions over logged history, no I/O.
 * Dates are yyyy-mm-dd strings; weeks run Monday to Sunday.
 */

export interface HistoryLike { d: string; s: unknown[] }

const toUtc = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y!, m! - 1, d!); };
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const DAY = 86400000;

/** Monday of the week containing iso. */
export function weekStartOf(iso: string): string {
  const t = toUtc(iso);
  const dow = new Date(t).getUTCDay(); // 0 = Sunday
  return fromUtc(t - ((dow + 6) % 7) * DAY);
}

export interface WeekStat { weekStart: string; workouts: number; sets: number }

/**
 * One entry per week for the last `weeks` weeks ending with the week of `today`, oldest first.
 * workouts = distinct training days; sets = logged sets (all exercises).
 */
export function weeklyTraining(history: Record<string, readonly HistoryLike[]>, today: string, weeks = 8): WeekStat[] {
  const thisWeek = weekStartOf(today);
  const out: WeekStat[] = Array.from({ length: weeks }, (_, i) => ({ weekStart: fromUtc(toUtc(thisWeek) - (weeks - 1 - i) * 7 * DAY), workouts: 0, sets: 0 }));
  const index = new Map(out.map((w, i) => [w.weekStart, i] as const));
  const days = new Map<number, Set<string>>();
  for (const entries of Object.values(history)) {
    for (const e of entries) {
      const i = index.get(weekStartOf(e.d));
      if (i === undefined) continue;
      out[i]!.sets += e.s.length;
      (days.get(i) ?? days.set(i, new Set()).get(i)!).add(e.d);
    }
  }
  for (const [i, set] of days) out[i]!.workouts = set.size;
  return out;
}

/**
 * Consecutive weeks that met `goal` workouts, counted back from the latest week.
 * The current week is still in progress: it extends the streak when it already met the goal,
 * and is skipped (not a break) when it has not yet.
 */
export function streakWeeks(weekly: readonly WeekStat[], goal: number): number {
  if (goal <= 0 || weekly.length === 0) return 0;
  let i = weekly.length - 1;
  if (weekly[i]!.workouts < goal) i -= 1;
  let n = 0;
  for (; i >= 0 && weekly[i]!.workouts >= goal; i--) n++;
  return n;
}

export interface LiftChange { id: string; sessions: number; changePct: number | null }

/** Change over the last `window` sessions (first vs last in the window); needs 3+ sessions in the window. */
export function liftChanges(strength: Record<string, readonly number[]>, window = 12): LiftChange[] {
  return Object.entries(strength).map(([id, vals]) => {
    const v = vals.slice(-window);
    const ok = v.length >= 3 && v[0]! > 0;
    return { id, sessions: vals.length, changePct: ok ? (v.at(-1)! / v[0]! - 1) * 100 : null };
  });
}

/** Headline strength change: the median change across lifts that have a trend, or null when none do. */
export function overallStrengthChange(changes: readonly LiftChange[]): { medianPct: number; lifts: number; up: number } | null {
  const vals = changes.map((c) => c.changePct).filter((v): v is number => v !== null).sort((a, b) => a - b);
  if (vals.length === 0) return null;
  const m = Math.floor(vals.length / 2);
  const medianPct = vals.length % 2 ? vals[m]! : (vals[m - 1]! + vals[m]!) / 2;
  return { medianPct, lifts: vals.length, up: vals.filter((v) => v > 0.5).length };
}
