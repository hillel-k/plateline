import { describe, expect, it } from 'vitest';
import { baselineFromMaxReps, EXPERIENCE_TREND, prescribe, startingState, addedLoadLattice } from '../src';

describe('baseline', () => {
  it('beginners are expected to progress faster than advanced lifters', () => {
    expect(startingState('new').g).toBeGreaterThan(startingState('over_3y').g);
    expect(EXPERIENCE_TREND.new).toBeGreaterThan(EXPERIENCE_TREND['1_3y']);
  });
  it('more reps in a row means a higher starting estimate', () => {
    const a = baselineFromMaxReps(48, 10);
    const b = baselineFromMaxReps(48, 25);
    expect(b.e).toBeGreaterThan(a.e);
    expect(a.nObs).toBe(1);
  });
  it('treats the max set as one rep short of failure', () => {
    const s = baselineFromMaxReps(48, 20, 'over_3y');
    expect(s.e).toBeGreaterThan(48 * (1 + 20 / 30) - 4);
    expect(s.e).toBeLessThan(48 * (1 + 22 / 30) + 4);
  });
  it('gives a sensible first push-up target', () => {
    const st = baselineFromMaxReps(48, 20);
    const rx = prescribe({
      state: st, day: 2, lattice: addedLoadLattice([]), model: { base: 0, bwCoef: 0.64, sign: 1 }, bodyweight: 75,
      target: { repMin: 8, repMax: 20, rir: 2 }, workingIndex: 1, prefs: { weightMatch: true, expandRepRange: true },
    });
    expect(rx.status === 'ok' || rx.status === 'matched' || rx.status === 'expanded').toBe(true);
    if (rx.status === 'ok' || rx.status === 'matched' || rx.status === 'expanded') {
      expect(rx.reps).toBeGreaterThanOrEqual(14);
      expect(rx.reps).toBeLessThanOrEqual(19);
    }
  });
});
