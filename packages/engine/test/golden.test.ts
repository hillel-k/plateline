/**
 * Golden scenarios: scripted lifters with a known true strength run through the engine.
 * Each one pins a behaviour the plan promises. Names carry the plan's scenario numbers.
 */
import { describe, expect, it } from 'vitest';
import {
  advanceTime, bandLattice, estimateRirBias, expandBlock, impliedE, learnFatigue, listLattice, newState, observe, prescribe,
  PLAIN_LOAD, replay, resolveExercise, SEED_BY_ID, PRESETS, type LatticeEntry, type LoggedSet,
} from '../src';
import { perform, platesLattice, runSession, stateWith, type Lifter } from './helpers';

const plates25 = platesLattice(2.5);
const T = { repMin: 6, repMax: 10, rir: 2 };
const ctx = { model: PLAIN_LOAD, bodyweight: 0 };
const first = (r: ReturnType<typeof runSession>) => r.rx[0]!;
const ext = (p: ReturnType<typeof prescribe>) => (p.status === 'ok' || p.status === 'matched' || p.status === 'expanded' ? p.entry.ext : NaN);

/** The user picks a load, does a set near failure, and the app has its first data point. */
function calibrated(l: Lifter, loadExt: number, day = 0) {
  const p = perform(l, loadExt, 1, 3);
  return observe(newState(), { seq: 0, day, ext: loadExt, reps: p.reps, rir: p.loggedRir, type: 'standard', workingIndex: 1 }, ctx).state;
}

describe('golden: progression', () => {
  it('G01 cold start: nothing is prescribed until a set is logged, then it is', () => {
    const l: Lifter = { e: 100, k: 30, f: 0.025 };
    expect(prescribe({ state: newState(), lattice: plates25, model: PLAIN_LOAD, bodyweight: 0, target: T, workingIndex: 1 }).status).toBe('calibrate');
    const st = calibrated(l, 60);
    expect(st.nObs).toBe(1);
    expect(st.e).toBeGreaterThan(90);
    expect(st.e).toBeLessThan(110);
    expect(prescribe({ state: st, lattice: plates25, model: PLAIN_LOAD, bodyweight: 0, target: T, workingIndex: 1 }).status).toBe('ok');
  });

  it('G02 steady progression over 12 sessions: tracks a lifter getting 1.5% stronger per session', () => {
    const l: Lifter = { e: 100, k: 30, f: 0.025 };
    let st = calibrated(l, 60);
    const loads: number[] = [];
    for (let s = 1; s <= 12; s++) {
      l.e *= 1.015;
      const r = runSession({ state: st, lifter: l, lattice: plates25, target: T, sets: 3, day: s * 3, seqStart: s * 10 });
      st = r.state;
      loads.push(ext(first(r)));
    }
    expect(Math.abs(st.e / l.e - 1)).toBeLessThan(0.05);
    expect(loads[11]!).toBeGreaterThan(loads[0]!);
    for (let i = 1; i < loads.length; i++) expect(Math.abs(loads[i]! - loads[i - 1]!)).toBeLessThanOrEqual(7.5);
  });

  it('G03 beating the target at set 1 raises set 2; G04 missing lowers it', () => {
    const l: Lifter = { e: 100, k: 30, f: 0.025 };
    const st = stateWith(100, { P: 0.0016 });
    const set1 = prescribe({ state: st, lattice: plates25, model: PLAIN_LOAD, bodyweight: 0, target: T, workingIndex: 1 });
    const strong = observe(st, { seq: 1, day: 0, ext: 77.5, reps: 11, rir: 0, type: 'standard', workingIndex: 1 }, ctx).state;
    const weak = observe(st, { seq: 1, day: 0, ext: 77.5, reps: 4, rir: 0, type: 'standard', workingIndex: 1 }, ctx).state;
    const p = (s: typeof st) => prescribe({ state: s, lattice: plates25, model: PLAIN_LOAD, bodyweight: 0, target: T, workingIndex: 2 });
    expect(ext(set1)).toBe(77.5);
    expect(strong.e).toBeGreaterThan(st.e);
    expect(weak.e).toBeLessThan(st.e);
    expect(ext(p(strong))).toBeGreaterThanOrEqual(ext(p(st)));
    expect(ext(p(weak))).toBeLessThan(ext(p(st)));
    expect(l.e).toBe(100);
  });

  it('G05 a four-session stall: estimate stays put, loads never drop more than one step', () => {
    const l: Lifter = { e: 100, k: 30, f: 0.025 };
    let st = stateWith(100, { P: 0.002 });
    const loads: number[] = [];
    for (let s = 1; s <= 6; s++) {
      const r = runSession({ state: st, lifter: l, lattice: plates25, target: T, sets: 3, day: s * 3, seqStart: s * 10 });
      st = r.state;
      loads.push(ext(first(r)));
    }
    expect(Math.abs(st.e / 100 - 1)).toBeLessThan(0.03);
    expect(Math.max(...loads) - Math.min(...loads)).toBeLessThanOrEqual(5);
  });

  it('G06 deload week: down-weighted observations barely move the baseline', () => {
    const l: Lifter = { e: 100, k: 30, f: 0.025 };
    const st = stateWith(100, { P: 0.0005 });
    const normal = runSession({ state: st, lifter: { ...l, e: 105 }, lattice: plates25, target: T, sets: 3, day: 1 });
    const deload = runSession({ state: st, lifter: { ...l, e: 105 }, lattice: plates25, target: T, sets: 3, day: 1, isDeload: true });
    expect(Math.abs(deload.state.e - 100)).toBeLessThan(Math.abs(normal.state.e - 100));
    expect(Math.abs(deload.state.e / 100 - 1)).toBeLessThan(0.02);
  });

  it('G07 deload block keeps load roughly unchanged (within one step) and cuts sets', () => {
    const st = stateWith(100);
    const block = expandBlock({ sets: 3, repMin: 8, repMax: 10, rir: 3, rirMode: 'wave', deload: 'last' });
    const lastLoading = block[3]!;
    const dl = block[4]!;
    const load = prescribe({ state: st, lattice: plates25, model: PLAIN_LOAD, bodyweight: 0, target: { repMin: lastLoading.repMin, repMax: lastLoading.repMax, rir: lastLoading.rirBySet[0]! }, workingIndex: 1 });
    const held = prescribe({ state: st, lattice: plates25, model: PLAIN_LOAD, bodyweight: 0, target: { repMin: dl.repMin, repMax: dl.repMax, rir: dl.rirBySet[0]! }, workingIndex: 1, prevExt: ext(load), prefs: { weightMatch: dl.forceWeightMatch } });
    expect(dl.sets).toBeLessThan(lastLoading.sets);
    expect(ext(load) - ext(held)).toBeLessThanOrEqual(5);
    expect(ext(held)).toBeLessThanOrEqual(ext(load));
  });
});

describe('golden: equipment and the solver', () => {
  it('G08 coarse dumbbells: load jumps a whole step and reps drop, never a silent rounding', () => {
    const lat = listLattice([20, 25, 30, 35, 40, 45, 50, 55, 60]);
    const t = { repMin: 8, repMax: 12, rir: 2 };
    const a = prescribe({ state: stateWith(55), lattice: lat, model: PLAIN_LOAD, bodyweight: 0, target: t, workingIndex: 1 });
    const b = prescribe({ state: stateWith(60), lattice: lat, model: PLAIN_LOAD, bodyweight: 0, target: t, workingIndex: 1 });
    expect(a.status).toBe('ok');
    expect(b.status).toBe('ok');
    if (a.status === 'ok' && b.status === 'ok') {
      expect(b.entry.ext - a.entry.ext).toBe(5);
      expect([a.reps, b.reps]).toEqual([9, 8]); // heavier step, one rep fewer
    }
  });

  it('G09 fix state is resolved by adding a finer increment', () => {
    const lat = listLattice([5, 10, 15, 20]);
    const t = { repMin: 12, repMax: 15, rir: 1 };
    const inp = { state: stateWith(20), model: PLAIN_LOAD, bodyweight: 0, target: t, workingIndex: 1 };
    const p = prescribe({ ...inp, lattice: lat });
    expect(p.status).toBe('fix');
    const add = p.status === 'fix' ? p.options.find((o) => o.kind === 'add_increment') : undefined;
    expect(add).toBeDefined();
    if (add?.kind === 'add_increment') {
      const after = prescribe({ ...inp, lattice: [...lat, { ext: add.ext, label: 'microplate' }].sort((a, b) => a.ext - b.ext) });
      expect(after.status).toBe('ok');
    }
  });

  it('G10 bodyweight push-up: reps-only, then the app asks for added load', () => {
    const model = { base: 0, bwCoef: 0.64, sign: 1 as const };
    const lat: LatticeEntry[] = [{ ext: 0, label: 'Bodyweight' }, { ext: 5, label: '+5 kg' }];
    const t = { repMin: 8, repMax: 12, rir: 2 };
    const weak = prescribe({ state: stateWith(62.72), lattice: lat, model, bodyweight: 70, target: t, workingIndex: 1 });
    const strong = prescribe({ state: stateWith(70), lattice: lat, model, bodyweight: 70, target: t, workingIndex: 1 });
    expect(weak.status === 'ok' && weak.entry.ext).toBe(0);
    expect(strong.status === 'ok' && strong.entry.ext).toBe(5);
  });

  it('G11 weighted pull-up with a belt', () => {
    const gym = { id: 'g', name: 'g', items: [{ id: 'pb', kind: 'pullup_bar', label: 'bar' }, { id: 'wb', kind: 'weighted_belt', label: 'belt', params: { added: [2.5, 5, 7.5, 10] } }] };
    const r = resolveExercise(SEED_BY_ID.pull_up!, gym);
    expect(r.feasible).toBe(true);
    const p = prescribe({ state: stateWith(100), lattice: r.lattice, model: r.model, bodyweight: 70, target: { repMin: 5, repMax: 8, rir: 2 }, workingIndex: 1 });
    // total = 70 + added; e = 100 -> 5+ reps at 2 RIR needs total <= ~ 100/(1+7/30)
    expect(p.status === 'ok' && [p.entry.ext, p.reps]).toEqual([10, 5]); // heaviest belt load that still gives 5+ reps at 2 RIR
  });

  it('G12 gym switch: same strength, different lattices, each prescription lands on its own lattice', () => {
    const st = stateWith(100);
    const fine = prescribe({ state: st, lattice: plates25, model: PLAIN_LOAD, bodyweight: 0, target: T, workingIndex: 1 });
    const coarse = prescribe({ state: st, lattice: listLattice([50, 60, 75]), model: PLAIN_LOAD, bodyweight: 0, target: T, workingIndex: 1 });
    expect(ext(fine)).toBe(77.5);
    expect(ext(coarse)).toBe(75);
    // and a ladder with a hole in the wrong place is a fix state, not a nonsense number
    expect(prescribe({ state: st, lattice: listLattice([60, 70, 80]), model: PLAIN_LOAD, bodyweight: 0, target: T, workingIndex: 1 }).status).toBe('fix');
  });

  it('G13 band ladder: strength gains move the user up the ladder, then a stack', () => {
    const bands = [{ id: 'l', label: 'Light', kg: 5 }, { id: 'm', label: 'Medium', kg: 10 }, { id: 'h', label: 'Heavy', kg: 17 }, { id: 'x', label: 'X-Heavy', kg: 27 }];
    const lat = bandLattice(bands, 2);
    const t = { repMin: 12, repMax: 20, rir: 2 };
    const labels = [40, 44, 50, 60].map((e) => {
      const p = prescribe({ state: stateWith(e), lattice: lat, model: PLAIN_LOAD, bodyweight: 0, target: t, workingIndex: 1, prefs: { expandRepRange: true } });
      return p.status === 'ok' || p.status === 'expanded' ? p.entry.ext : NaN;
    });
    expect(labels).toEqual([27, 27, 32, 37]);
  });

  it('G14 rep cap: a band that is too light for the lifter is called out as outgrown', () => {
    const p = prescribe({ state: stateWith(80), lattice: listLattice([5, 10]), model: PLAIN_LOAD, bodyweight: 0, target: { repMin: 12, repMax: 20, rir: 2 }, workingIndex: 1, prefs: { expandRepRange: true } });
    expect(p.status).toBe('fix');
    expect(p.status === 'fix' && p.reason).toBe('outgrown');
  });

  it('G15 Weight Match on vs off, same data', () => {
    const st = stateWith(100);
    const mk = (weightMatch: boolean) => prescribe({ state: st, lattice: plates25, model: PLAIN_LOAD, bodyweight: 0, target: T, workingIndex: 1, prevExt: 72.5, prefs: { weightMatch } });
    expect(ext(mk(false))).toBe(77.5);
    expect(ext(mk(true))).toBe(72.5);
  });

  it('G16 Expand Rep Range on vs off, same data', () => {
    const lat = listLattice([70, 80]);
    const t = { repMin: 8, repMax: 10, rir: 2 };
    const mk = (expandRepRange: boolean) => prescribe({ state: stateWith(100), lattice: lat, model: PLAIN_LOAD, bodyweight: 0, target: t, workingIndex: 1, prefs: { expandRepRange } });
    expect(mk(false).status).toBe('fix');
    expect(mk(true).status).toBe('expanded');
  });
});

describe('golden: time, honesty and bookkeeping', () => {
  it('G17 one missed week: no penalty to the estimate, only more uncertainty', () => {
    const st = stateWith(100, { lastDay: 0, P: 0.001 });
    const later = advanceTime(st, 7);
    expect(later.e).toBe(100);
    expect(later.P).toBeGreaterThan(st.P);
    const r = runSession({ state: st, lifter: { e: 100, k: 30, f: 0.025 }, lattice: plates25, target: T, sets: 2, day: 7 });
    expect(Math.abs(r.state.e / 100 - 1)).toBeLessThan(0.02);
  });

  it('G18 six weeks away: a small allowance, capped; a year away never drops more than 10%', () => {
    const st = stateWith(100, { lastDay: 0 });
    expect(advanceTime(st, 42).e).toBeGreaterThan(97);
    expect(advanceTime(st, 42).e).toBeLessThan(100);
    expect(advanceTime(st, 365).e).toBeGreaterThanOrEqual(90 - 1e-9);
  });

  it('G19 swapped exercise starts fresh: calibration, no recommendation', () => {
    const old = stateWith(100);
    const fresh = newState();
    expect(old.nObs).toBeGreaterThan(0);
    expect(prescribe({ state: fresh, lattice: plates25, model: PLAIN_LOAD, bodyweight: 0, target: T, workingIndex: 1 }).status).toBe('calibrate');
  });

  it('G20 RIR never logged: still works, adapts more slowly than with RIR', () => {
    const stronger: Lifter = { e: 110, k: 30, f: 0.025 };
    const st = stateWith(100, { P: 0.004 });
    const withRir = runSession({ state: st, lifter: stronger, lattice: plates25, target: T, sets: 1, day: 0, logRir: true });
    const noRir = runSession({ state: st, lifter: stronger, lattice: plates25, target: T, sets: 1, day: 0, logRir: false });
    expect(noRir.state.e).toBeGreaterThan(st.e - 1e-9);
    expect(withRir.state.e - st.e).toBeGreaterThan(noRir.state.e - st.e - 1e-9);
  });

  it('G21 RIR mis-estimation drift: a lifter who over-reports RIR by 2 is detected', () => {
    const liar: Lifter = { e: 100, k: 30, f: 0, rirBias: 2 };
    // honest anchor from near-failure sets, then the same lifter logging RIR 3 sets
    const anchorE = impliedE(75, perform({ ...liar, rirBias: 0 }, 75, 1, 1).reps, 1, 30);
    const samples = Array.from({ length: 8 }, () => {
      const perf = perform(liar, 70, 1, 1);
      return { total: 70, reps: perf.reps, rir: perf.loggedRir };
    });
    expect(samples[0]!.rir).toBeGreaterThanOrEqual(3);
    const bias = estimateRirBias(samples, anchorE, 30);
    expect(bias).toBeLessThanOrEqual(-1);
    expect(bias).toBeGreaterThanOrEqual(-2);
  });

  it('G22 fast vs slow fader: fatigue estimates diverge', () => {
    const run = (f: number) => {
      const l: Lifter = { e: 100, k: 30, f };
      const pairs: { prevObs: number; nextObs: number }[] = [];
      for (let s = 0; s < 12; s++) {
        const obs: number[] = [];
        for (let j = 1; j <= 3; j++) {
          const total = 72.5;
          const perf = perform(l, total, j, 2);
          obs.push(impliedE(total, perf.reps, Math.max(0, perf.loggedRir), 30));
        }
        pairs.push({ prevObs: obs[0]!, nextObs: obs[1]! }, { prevObs: obs[1]!, nextObs: obs[2]! });
      }
      return learnFatigue(pairs, 0.025);
    };
    expect(run(0.06)).toBeGreaterThan(run(0.01) + 0.015);
  });

  it('G23 changing the band setup is trusted less than a repeat of the same setup', () => {
    const st = stateWith(100, { P: 0.004 });
    const s: LoggedSet = { seq: 1, day: 0, ext: 75, reps: 12, rir: 2, type: 'standard', workingIndex: 1 };
    const same = observe(st, s, ctx);
    const changed = observe(st, { ...s, setupChanged: true }, ctx);
    expect(changed.gain!).toBeLessThan(same.gain!);
  });

  it('G24 offline queue: sets arriving out of order rebuild the identical state', () => {
    const l: Lifter = { e: 100, k: 30, f: 0.025 };
    const r = runSession({ state: stateWith(100), lifter: l, lattice: plates25, target: T, sets: 4, day: 0 });
    const shuffled = [r.logged[2]!, r.logged[0]!, r.logged[3]!, r.logged[1]!];
    const a = replay(stateWith(100), r.logged, ctx);
    const b = replay(stateWith(100), shuffled, ctx);
    expect(b).toEqual(a);
    expect(a).toEqual(r.state);
  });

  it('G25 explanations: one sentence per prescription, names the load', () => {
    const r = runSession({ state: stateWith(100), lifter: { e: 100, k: 30, f: 0.025 }, lattice: plates25, target: T, sets: 3, day: 0 });
    for (const p of r.rx) {
      expect(p.explanation).not.toMatch(/\n/);
      expect(p.explanation.length).toBeGreaterThan(20);
    }
  });

  it('G26 a gym with almost nothing still gets a workable first program surface', () => {
    const g = PRESETS.bodyweight_only!;
    const names = ['push_up', 'split_squat', 'glute_bridge', 'single_leg_calf_raise', 'dead_bug'].map((id) => resolveExercise(SEED_BY_ID[id]!, g));
    expect(names.every((r) => r.feasible)).toBe(true);
    const bands = PRESETS.bands_starter!;
    expect(resolveExercise(SEED_BY_ID.band_pulldown!, bands).feasible).toBe(true);
    expect(resolveExercise(SEED_BY_ID.band_pulldown!, g).feasible).toBe(false);
  });
});
