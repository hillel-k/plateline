import { describe, expect, it } from 'vitest';
import {
  addedLoadLattice, advanceTime, bandLattice, barbellLattice, dumbbellLattice, estimateRirBias, expandBlock, impliedE, learnFatigue,
  loadForReps, newState, observe, PLAIN_LOAD, plateBreakdown, predictedReps, repMaxEstimate, repsToFailure, roundHalfDown, stackLattice,
  warmupLadder, weeklyVolume, SEED_BY_ID, availableExercises, SEED_EXERCISES, PRESETS, unlockSuggestions, gymFromSelection, resolveExercise,
  registerEquipmentKind, rangeLattice,
} from '../src';
import { stateWith } from './helpers';

describe('curve', () => {
  it('rounds halves down', () => {
    expect(roundHalfDown(5.5)).toBe(5);
    expect(roundHalfDown(5.51)).toBe(6);
    expect(roundHalfDown(6.71)).toBe(7);
    expect(roundHalfDown(4.9)).toBe(5);
  });
  it('round-trips e1RM <-> load', () => {
    const w = loadForReps(100, 8, 2, 30);
    expect(w).toBeCloseTo(75, 6);
    expect(predictedReps(100, w, 30, 2)).toBeCloseTo(8, 6);
    expect(impliedE(w, 8, 2, 30)).toBeCloseTo(100, 6);
    expect(repsToFailure(100, 75, 30)).toBeCloseTo(10, 6);
  });
  it('derives rep maxes from e and k', () => {
    expect(repMaxEstimate(100, 30, 0)).toBe(100);
    expect(repMaxEstimate(100, 30, 10)).toBeCloseTo(75, 6);
  });
});

describe('lattices', () => {
  it('plate math: totals, bar included, and per-side breakdown', () => {
    const inv = { bar: 20, plates: [{ kg: 20, pairs: 1 }, { kg: 10, pairs: 1 }, { kg: 5, pairs: 1 }, { kg: 2.5, pairs: 2 }, { kg: 1.25, pairs: 1 }] };
    const lat = barbellLattice(inv).map((e) => e.ext);
    expect(lat[0]).toBe(20);
    expect(lat).toContain(100); // 20 + 2*(20+10+5+2.5+2.5) = 20+80 = 100
    expect(lat).not.toContain(21); // no 0.5 kg per side
    expect(plateBreakdown(inv, 100)).toEqual([20, 10, 5, 2.5, 2.5]);
    expect(plateBreakdown(inv, 21)).toBeNull();
    expect(plateBreakdown(inv, 10)).toBeNull(); // below the bar
  });
  it('band stacks: sums deduplicated, fewest bands win, counts respected', () => {
    const bands = [
      { id: 'l', label: 'Light', kg: 5 },
      { id: 'm', label: 'Medium', kg: 10 },
      { id: 'h', label: 'Heavy', kg: 17 },
      { id: 'x', label: 'X-Heavy', kg: 27 },
    ];
    const lat = bandLattice(bands, 2);
    expect(lat.map((e) => e.ext)).toEqual([5, 10, 15, 17, 22, 27, 32, 37, 44]);
    expect(lat.find((e) => e.ext === 27)!.label).toBe('X-Heavy'); // not Medium + Heavy
    expect(bandLattice([{ id: 'l', label: 'Light', kg: 5 }], 3).length).toBe(1); // owns one
    expect(bandLattice([{ id: 'l', label: 'Light', kg: 5, count: 2 }], 3).map((e) => e.ext)).toEqual([5, 10]);
  });
  it('stacks with add-ons, dumbbells, bodyweight', () => {
    expect(stackLattice([10, 20], [2.5]).map((e) => e.ext)).toEqual([10, 12.5, 20, 22.5]);
    expect(dumbbellLattice([10, 12]).map((e) => e.ext)).toEqual([20, 24]);
    expect(dumbbellLattice([10], 1)[0]!.label).toBe('10 kg');
    expect(addedLoadLattice([5, 10]).map((e) => e.ext)).toEqual([0, 5, 10]);
    expect(rangeLattice(2.5, 10, 2.5).map((e) => e.ext)).toEqual([2.5, 5, 7.5, 10]);
  });
  it('warm-up ramp snaps down to loadable weights and skips light work', () => {
    const lat = stackLattice([10, 20, 30, 40, 50, 60, 70, 80]);
    const w = warmupLadder(80, lat, { compound: true });
    expect(w.map((s) => [s.entry.ext, s.reps])).toEqual([[40, 8], [50, 5], [60, 3]]);
    expect(warmupLadder(15, lat, { compound: true })).toEqual([]);
    expect(warmupLadder(80, lat, { compound: false })).toEqual([]);
  });
});

describe('estimator', () => {
  const ctx = { model: PLAIN_LOAD, bodyweight: 0 };
  it('first observation seeds the estimate', () => {
    const r = observe(newState(), { seq: 1, day: 0, ext: 75, reps: 8, rir: 2, type: 'standard', workingIndex: 1 }, ctx);
    expect(r.state.e).toBeCloseTo(100, 6);
    expect(r.state.nObs).toBe(1);
  });
  it('ignores warm-ups, partials and non-leading drop entries', () => {
    const s0 = stateWith(100);
    for (const set of [
      { type: 'warmup' as const },
      { type: 'standard' as const, partial: true },
      { type: 'drop' as const, clusterIndex: 1 },
    ]) {
      const r = observe(s0, { seq: 1, day: 0, ext: 75, reps: 20, rir: 0, workingIndex: 1, ...set }, ctx);
      expect(r.state).toBe(s0);
      expect(r.skipped).toBeDefined();
    }
  });
  it('a single set never moves the estimate beyond the caps', () => {
    const s0 = stateWith(100, { P: 0.0016 });
    const down = observe(s0, { seq: 1, day: 0, ext: 90, reps: 1, rir: 0, type: 'standard', workingIndex: 1 }, ctx).state;
    expect(down.e).toBeGreaterThanOrEqual(95 - 1e-9);
    const up = observe(s0, { seq: 2, day: 0, ext: 60, reps: 30, rir: 0, type: 'standard', workingIndex: 1 }, ctx).state;
    expect(up.e).toBeLessThanOrEqual(108 + 1e-9);
  });
  it('mature estimates use the tighter 3% drop cap', () => {
    const s0 = stateWith(100, { P: 0.0005 });
    const down = observe(s0, { seq: 1, day: 0, ext: 95, reps: 1, rir: 0, type: 'standard', workingIndex: 1 }, ctx).state;
    expect(down.e).toBeGreaterThanOrEqual(97 - 1e-9);
  });
  it('missing RIR is accepted but trusted less than a logged RIR', () => {
    const base = stateWith(100, { P: 0.004 });
    const set = { seq: 1, day: 0, ext: 75, reps: 12, type: 'standard' as const, workingIndex: 1 };
    const withRir = observe(base, { ...set, rir: 2 }, ctx);
    const noRir = observe(base, { ...set, rir: null }, ctx);
    expect(noRir.gain!).toBeLessThan(withRir.gain!);
  });
  it('variance grows with time; long absences decay e by at most 10%', () => {
    const s = stateWith(100, { lastDay: 0, P: 0.001 });
    // level noise + the trend's uncertainty accumulated over 7 days
    expect(advanceTime(s, 7).P).toBeCloseTo(0.001 + 0.0004 + 49 * s.Pg, 8);
    expect(advanceTime(s, 14).P).toBeGreaterThan(advanceTime(s, 7).P);
    expect(advanceTime(s, 14).e).toBe(100); // within grace
    expect(advanceTime(s, 56).e).toBeCloseTo(97, 6); // 28 days beyond grace
    expect(advanceTime(s, 5000).e).toBeCloseTo(90, 6); // capped
  });
  it('failure sets with no RIR count as RIR 0', () => {
    const a = observe(newState(), { seq: 1, day: 0, ext: 75, reps: 10, rir: null, type: 'failure', workingIndex: 1 }, ctx).state.e;
    expect(a).toBeCloseTo(100, 6);
  });
  it('assisted movements: more assistance means less total load', () => {
    const model = { base: 0, bwCoef: 1, sign: -1 as const };
    const a = observe(newState(), { seq: 1, day: 0, ext: 20, reps: 8, rir: 2, type: 'standard', workingIndex: 1 }, { model, bodyweight: 80 }).state.e;
    expect(a).toBeCloseTo(60 * (1 + 10 / 30), 6);
  });
  it('learns per-set fatigue and shrinks toward the prior', () => {
    expect(learnFatigue([], 0.025)).toBe(0.025);
    const fast = Array.from({ length: 20 }, () => ({ prevObs: 100, nextObs: 94 }));
    const slow = Array.from({ length: 20 }, () => ({ prevObs: 100, nextObs: 99 }));
    expect(learnFatigue(fast, 0.025)).toBeGreaterThan(0.045);
    expect(learnFatigue(slow, 0.025)).toBeLessThan(0.02);
  });
  it('detects RIR over-reporting only with enough evidence', () => {
    // true effort is RIR 1, user logs RIR 3 on every set
    const samples = Array.from({ length: 8 }, () => ({ total: 75, reps: 8, rir: 3 }));
    const anchor = impliedE(75, 8, 1, 30); // 97.5
    const bias = estimateRirBias(samples, anchor, 30);
    expect(bias).toBeLessThan(-1.5);
    expect(estimateRirBias(samples.slice(0, 3), anchor, 30)).toBe(0);
    expect(estimateRirBias(samples, impliedE(75, 8, 3, 30), 30)).toBe(0); // agrees
  });
});

describe('volume', () => {
  const musclesOf = (id: string) => SEED_BY_ID[id]!.muscles;
  it('1.0 primary / 0.5 secondary, each muscle once per set (push day from the plan)', () => {
    const sets = [
      ...Array.from({ length: 3 }, () => ({ exerciseId: 'band_chest_press', type: 'standard' as const })),
      ...Array.from({ length: 3 }, () => ({ exerciseId: 'band_lateral_raise', type: 'standard' as const })),
      ...Array.from({ length: 2 }, () => ({ exerciseId: 'band_overhead_triceps', type: 'standard' as const })),
    ];
    const v = weeklyVolume(sets, musclesOf);
    expect(v).toEqual({ chest: 3, front_delts: 1.5, triceps: 3.5, side_delts: 3 });
    const twice = weeklyVolume([...sets, ...sets], musclesOf);
    expect(twice.triceps).toBe(7);
  });
  it('excludes warm-ups, counts drop clusters once, halves partials, effort weighting is opt-in', () => {
    const v = weeklyVolume(
      [
        { exerciseId: 'band_curl', type: 'warmup' },
        { exerciseId: 'band_curl', type: 'drop', groupId: 'g1' },
        { exerciseId: 'band_curl', type: 'drop', groupId: 'g1' },
        { exerciseId: 'band_curl', type: 'standard', partial: true },
        { exerciseId: 'band_curl', type: 'standard', rir: 6 },
      ],
      musclesOf,
    );
    expect(v.biceps).toBe(2.5);
    const eff = weeklyVolume([{ exerciseId: 'band_curl', type: 'standard', rir: 6 }], musclesOf, { effortWeighted: true });
    expect(eff.biceps).toBe(0.5);
  });
});

describe('periodization', () => {
  it('static, flat RIR, last-cycle volume deload', () => {
    const b = expandBlock({ sets: 3, repMin: 8, repMax: 10, rir: 2, rirMode: 'flat', deload: 'last' });
    expect(b.length).toBe(5);
    expect(b.map((c) => c.isDeload)).toEqual([false, false, false, false, true]);
    expect(b[4]!.sets).toBe(2);
    expect(b[4]!.rirBySet[0]).toBe(3); // RIR + 1
    expect(b[4]!.forceWeightMatch).toBe(true);
    expect(b[0]!.repMin).toBe(8);
  });
  it('RIR wave approaches failure, oscillation alternates, set patterns', () => {
    const wave = expandBlock({ sets: 1, repMin: 8, repMax: 10, rir: 3, rirMode: 'wave', deload: 'none' });
    expect(wave.map((c) => c.rirBySet[0])).toEqual([3, 2, 1, 1]);
    const osc = expandBlock({ sets: 1, repMin: 8, repMax: 10, rir: 2, rirMode: 'oscillating', deload: 'none' });
    expect(osc.map((c) => c.rirBySet[0])).toEqual([2, 3, 2, 3]);
    expect(expandBlock({ sets: 3, repMin: 8, repMax: 10, rir: 1, setPattern: 'increase', deload: 'none' })[0]!.rirBySet).toEqual([1, 2, 3]);
    expect(expandBlock({ sets: 3, repMin: 8, repMax: 10, rir: 1, setPattern: 'decrease', deload: 'none' })[0]!.rirBySet).toEqual([3, 2, 1]);
  });
  it('rep schemes move the window across cycles', () => {
    const w = (repScheme: any) => expandBlock({ sets: 3, repMin: 8, repMax: 10, rir: 2, repScheme, deload: 'none' }).map((c) => `${c.repMin}-${c.repMax}`);
    expect(w('static')).toEqual(['8-10', '8-10', '8-10', '8-10']);
    expect(w('linear')).toEqual(['10-12', '8-10', '6-8', '4-6']);
    expect(w('reverseLinear')).toEqual(['4-6', '6-8', '8-10', '10-12']);
    expect(w('undulating')).toEqual(['6-8', '10-12', '6-8', '10-12']);
  });
  it('deload first puts the lighter cycle at the start; intensity mode does not force weight match', () => {
    const b = expandBlock({ sets: 4, repMin: 8, repMax: 10, rir: 2, deload: 'first', deloadMode: 'intensity' });
    expect(b[0]!.isDeload).toBe(true);
    expect(b[0]!.forceWeightMatch).toBe(false);
    expect(b[0]!.sets).toBe(3);
    expect(b[0]!.rirBySet[0]).toBe(4);
  });
});

describe('equipment catalog', () => {
  it('bodyweight-only users still get a working library', () => {
    const av = availableExercises(PRESETS.bodyweight_only!, SEED_EXERCISES).map((e) => e.id);
    expect(av).toContain('push_up');
    expect(av).toContain('split_squat');
    expect(av).not.toContain('pull_up');
    expect(av).not.toContain('band_row');
  });
  it('suggests the cheapest item to unlock the most exercises', () => {
    const s = unlockSuggestions(PRESETS.bodyweight_only!, SEED_EXERCISES);
    expect(s[0]!.unlocks).toBeGreaterThan(1);
    expect(s.map((x) => x.kind)).toContain('pullup_bar');
  });
  it('a gym is a selection; new equipment kinds can be registered at runtime', () => {
    const gym = gymFromSelection('g', 'Mine', { pullup_bar: undefined, weighted_belt: { added: [5, 10] } });
    const pull = resolveExercise(SEED_BY_ID.pull_up!, gym);
    expect(pull.feasible).toBe(true);
    expect(pull.lattice.map((e) => e.ext)).toEqual([0, 5, 10]);
    expect(() => gymFromSelection('g', 'x', { nope: {} })).toThrow();
    registerEquipmentKind({ id: 'sandbag', label: 'Sandbag', category: 'load', build: (p: { w: number[] }) => p.w.map((w) => ({ ext: w, label: `${w} kg bag` })) });
    const g2 = gymFromSelection('g2', 'Bag', { sandbag: { w: [10, 20] } });
    expect(resolveExercise({ id: 'bag_squat', name: 'Bag squat', pattern: 'squat', mechanic: 'compound', loadSource: 'sandbag', muscles: [] }, g2).lattice.length).toBe(2);
  });
  it('assist bands descend: assistance is a positive magnitude with negative sign', () => {
    const gym = gymFromSelection('g', 'g', { pullup_bar: undefined, assist_band: { bands: [{ id: 'a', label: 'Light assist', kg: 15 }, { id: 'b', label: 'Heavy assist', kg: 30 }], maxStack: 1 } });
    const r = resolveExercise(SEED_BY_ID.assisted_pull_up!, gym);
    expect(r.model.sign).toBe(-1);
    expect(r.feasible).toBe(true);
  });
});

describe('equipment substitutes', () => {
  it('adjustable dumbbells serve exercises written for fixed dumbbells', async () => {
    const { resolveExercise, gymFromSelection, SEED_BY_ID } = await import('../src');
    const ex = Object.values(SEED_BY_ID).find((e) => e.loadSource === 'dumbbells' && !(e.requires ?? []).length)!;
    const gym = gymFromSelection('g', 'G', { adjustable_dumbbells: { min: 2.5, max: 10, step: 2.5 } });
    const r = resolveExercise(ex, gym);
    expect(r.feasible).toBe(true);
    expect(r.lattice.length).toBeGreaterThan(1);
  });
});
