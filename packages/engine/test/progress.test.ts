import { describe, expect, it } from 'vitest';
import { liftChanges, overallStrengthChange, streakWeeks, weekStartOf, weeklyTraining } from '../src/progress';

const e = (d: string, n = 3) => ({ d, s: Array.from({ length: n }, () => ({})) });

describe('weekStartOf', () => {
  it('maps any day to its Monday', () => {
    expect(weekStartOf('2026-12-14')).toBe('2026-12-14'); // Monday
    expect(weekStartOf('2026-12-20')).toBe('2026-12-14'); // Sunday
    expect(weekStartOf('2026-12-15')).toBe('2026-12-14');
    expect(weekStartOf('2027-01-01')).toBe('2026-12-28'); // across the year
  });
});

describe('weeklyTraining', () => {
  const history = {
    a: [e('2026-12-01', 3), e('2026-12-03', 3), e('2026-12-15', 4)],
    b: [e('2026-12-01', 2), e('2026-12-15', 2)],
  };
  const w = weeklyTraining(history, '2026-12-16', 4);
  it('returns one row per week ending with the current week, oldest first', () => {
    expect(w.map((x) => x.weekStart)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14']);
  });
  it('counts distinct days and total sets', () => {
    expect(w[1]).toMatchObject({ workouts: 2, sets: 8 });
    expect(w[3]).toMatchObject({ workouts: 1, sets: 6 });
    expect(w[0]).toMatchObject({ workouts: 0, sets: 0 });
  });
  it('ignores entries outside the window', () => {
    expect(weeklyTraining({ a: [e('2020-01-01')] }, '2026-12-16', 4).every((x) => x.workouts === 0)).toBe(true);
  });
});

describe('streakWeeks', () => {
  const wk = (...n: number[]) => n.map((workouts, i) => ({ weekStart: String(i), workouts, sets: 0 }));
  it('counts consecutive goal weeks back from the latest', () => {
    expect(streakWeeks(wk(1, 3, 3, 3), 3)).toBe(3);
  });
  it('an unfinished current week is skipped, not a break', () => {
    expect(streakWeeks(wk(3, 3, 3, 1), 3)).toBe(3);
  });
  it('a missed full week breaks it', () => {
    expect(streakWeeks(wk(3, 3, 1, 3, 3), 3)).toBe(2);
  });
  it('no goal or no data is 0', () => {
    expect(streakWeeks(wk(3, 3), 0)).toBe(0);
    expect(streakWeeks([], 3)).toBe(0);
  });
});

describe('lift changes', () => {
  const ch = liftChanges({ a: [100, 104, 110], b: [50, 51], c: [200, 190, 180, 170] });
  it('needs 3 sessions for a trend', () => {
    expect(ch.find((c) => c.id === 'b')!.changePct).toBeNull();
    expect(ch.find((c) => c.id === 'a')!.changePct).toBeCloseTo(10);
    expect(ch.find((c) => c.id === 'c')!.changePct).toBeCloseTo(-15);
  });
  it('overall is the median over lifts with a trend', () => {
    const o = overallStrengthChange(ch)!;
    expect(o.lifts).toBe(2);
    expect(o.up).toBe(1);
    expect(o.medianPct).toBeCloseTo(-2.5);
  });
  it('is null when no lift has a trend yet', () => {
    expect(overallStrengthChange(liftChanges({ b: [50, 51] }))).toBeNull();
  });
  it('respects the window', () => {
    expect(liftChanges({ a: [10, 100, 101, 102] }, 3)[0]!.changePct).toBeCloseTo(2);
  });
});
