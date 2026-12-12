/**
 * Does the engine make good prescriptions for lifters it was NOT built around?
 * True lifters use other curve shapes, other fatigue rates, daily readiness noise,
 * noisy and biased RIR, and real strength gains. Measures how close each set lands to the target RIR.
 * Thresholds are set just inside what the engine achieves, to catch regressions.
 */
import { describe, expect, it } from 'vitest';
import { bandLattice, type EngineConfig } from '../src';
import { platesLattice, population, simulate, summarize, type Summary, type TrueLifter } from '../sim/sim';

const lat = platesLattice(2.5);
const T = { repMin: 6, repMax: 10, rir: 2 };
const OLD: Partial<EngineConfig> = { g0Var: 1e-12, qG: 0, dayVar: 1e-12 }; // no trend, no session effect

const mean = (ss: Summary[], f: (s: Summary) => number): number => ss.reduce((a, s) => a + f(s), 0) / ss.length;
const run = (pop: TrueLifter[], cfg?: Partial<EngineConfig>, oracle = false, target = T, lattice = lat): Summary[] =>
  pop.map((l, i) => summarize(simulate(l, { lattice, target, sets: 3, sessions: 30, seed: 500 + i, prefs: { expandRepRange: true }, cfg, oracle })));

const pop = population([0.02, 0.03]);
const honest = pop.filter((l) => l.rirBias === 0);

describe('robustness against a different truth', () => {
  it('honest lifters: most sets land within ±1 RIR of target, close to an oracle that knows the true strength', () => {
    const ss = run(honest);
    const oracle = run(honest.filter((l) => l.kind === 'epley'), undefined, true);
    expect(mean(ss, (s) => s.within1)).toBeGreaterThan(0.62);
    expect(mean(ss, (s) => s.within1)).toBeGreaterThan(mean(oracle, (s) => s.within1) - 0.12);
    expect(Math.abs(mean(ss, (s) => s.bias))).toBeLessThan(0.45);
  });

  it('never leaves a lifter grinding: sets 2+ reps too hard stay rare', () => {
    expect(mean(run(pop), (s) => s.tooHard2)).toBeLessThan(0.03);
  });

  it('fast-improving lifters (2% per session) are kept on target, not coasting', () => {
    const fast = honest.filter((l) => l.growth === 0.02);
    const now = run(fast);
    const before = run(fast, OLD);
    expect(mean(now, (s) => s.bias)).toBeLessThan(0.8);
    expect(mean(now, (s) => s.tooEasy2)).toBeLessThan(0.25);
    expect(mean(before, (s) => s.tooEasy2)).toBeGreaterThan(0.6); // the failure this fixed
    expect(mean(now, (s) => s.within1)).toBeGreaterThan(mean(before, (s) => s.within1) + 0.25);
  });

  it('a lifter with no real gains does not get a hallucinated trend', () => {
    const flat = honest.filter((l) => l.growth === 0);
    const ss = run(flat);
    expect(Math.abs(mean(ss, (s) => s.bias))).toBeLessThan(0.35);
    expect(mean(ss, (s) => s.tooHard2)).toBeLessThan(0.03);
  });

  it('wrong fatigue or curve assumptions are learned and corrected', () => {
    const odd = honest.filter((l) => l.kind !== 'epley' || l.k !== 30);
    expect(mean(run(odd), (s) => s.within1)).toBeGreaterThan(0.58);
    const fastFader = honest.filter((l) => l.f === 0.05 && l.growth === 0);
    expect(mean(run(fastFader), (s) => s.tooHard2)).toBeLessThan(0.03);
  });

  it('lifters who over- or under-report RIR by a rep are served consistently on their own scale', () => {
    const liars = pop.filter((l) => l.rirBias !== 0);
    const ss = run(liars);
    expect(mean(ss, (s) => s.loggedWithin1)).toBeGreaterThan(0.6);
    expect(Math.abs(mean(ss, (s) => s.loggedBias))).toBeLessThan(0.5);
  });

  it('the trend and session model beats the plain filter by a wide margin overall', () => {
    expect(mean(run(pop), (s) => s.loggedWithin1)).toBeGreaterThan(mean(run(pop, OLD), (s) => s.loggedWithin1) + 0.2);
  });

  it('coarse band ladders: picks the best available step, never grinds', () => {
    const bands = [{ id: 'l', label: 'Light', kg: 5 }, { id: 'm', label: 'Medium', kg: 10 }, { id: 'h', label: 'Heavy', kg: 17 }, { id: 'x', label: 'X-Heavy', kg: 27 }];
    const ladder = bandLattice(bands, 2);
    for (const [lo, hi] of [[12, 20], [15, 25]] as const) {
      const lifters: TrueLifter[] = [];
      for (const growth of [0, 0.01]) for (const rirBias of [0, 1]) for (const [kind, k] of [['epley', 26], ['endurance', 28]] as const)
        lifters.push({ e0: 38, growth, kind, k, f: 0.03, convexFatigue: false, dayNoise: 0.02, rirBias, rirNoise: 0.7 });
      const ss = run(lifters, undefined, false, { repMin: lo, repMax: hi, rir: 2 }, ladder);
      expect(mean(ss, (s) => s.efficiency)).toBeGreaterThan(0.95);
      expect(mean(ss, (s) => s.efficiency)).toBeLessThan(1.05);
      expect(mean(ss, (s) => s.underloaded)).toBeLessThan(0.2);
      expect(mean(ss, (s) => s.tooHard2)).toBeLessThan(0.02);
      expect(mean(ss, (s) => s.fixRate)).toBeLessThan(0.05);
    }
  });
});
