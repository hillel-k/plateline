import { describe, expect, it } from 'vitest';
import { gapBefore, roundIsOver, schedule } from '../src/schedule';

// 2026-12-21 is a Monday
const ids = ['a', 'b', 'c'];
const base = { ids, completed: [] as string[], lastSession: null as string | null, today: '2026-12-21', until: '2026-12-21' };
const dates = (s: ReturnType<typeof schedule>) => s.map((x) => `${x.id} ${x.date}`);

describe('schedule', () => {
  it('starts today for a new user, with rest days between workouts', () => {
    expect(dates(schedule(base))).toEqual(['a 2026-12-21', 'b 2026-12-23', 'c 2026-12-25']);
  });

  it('moves everything forward after a missed workout, keeping order and spacing', () => {
    const s = schedule({ ...base, completed: ['a'], lastSession: '2026-12-21', today: '2026-12-28' });
    expect(dates(s)).toEqual(['b 2026-12-28', 'c 2026-12-30']);
    expect(s[0]!.dueDate).toBe('2026-12-23');
    expect(s[1]!.dueDate).toBeUndefined();
  });

  it('does not call a workout missed on its due day', () => {
    const s = schedule({ ...base, completed: ['a'], lastSession: '2026-12-21', today: '2026-12-23' });
    expect(s[0]).toEqual({ id: 'b', date: '2026-12-23', round: 0 });
  });

  it('never plans a second workout on a day already trained', () => {
    const s = schedule({ ...base, completed: ['a'], lastSession: '2026-12-21' });
    expect(s[0]!.date).toBe('2026-12-23');
  });

  it('projects later rounds up to the requested day', () => {
    const s = schedule({ ...base, until: '2027-01-01' });
    expect(dates(s.filter((x) => x.round === 1))).toEqual(['a 2026-12-28', 'b 2026-12-30', 'c 2027-01-01']);
    expect(s.some((x) => x.round === 2)).toBe(false);
  });

  it('keeps the rest between rounds for every frequency', () => {
    for (const n of [2, 3, 4, 5, 6]) expect(gapBefore(0, n)).toBeGreaterThanOrEqual(1);
  });

  it('starts the next round only the day after the last workout', () => {
    expect(roundIsOver(ids, ids, '2026-12-21', '2026-12-21')).toBe(false);
    expect(roundIsOver(ids, ids, '2026-12-21', '2026-12-22')).toBe(true);
    expect(roundIsOver(ids, ['a'], '2026-12-21', '2026-12-30')).toBe(false);
  });
});
