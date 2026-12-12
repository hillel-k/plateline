import { describe, expect, it } from 'vitest';
import { bandLattice, listLattice, observe, prescribe, PLAIN_LOAD, type LatticeEntry, type Prescription } from '../src';
import { platesLattice, stateWith } from './helpers';

const plates25 = platesLattice(2.5);
const base = { model: PLAIN_LOAD, bodyweight: 0, workingIndex: 1 };
const ok = (p: Prescription) => {
  if (p.status === 'calibrate' || p.status === 'fix') throw new Error(`expected a prescription, got ${p.status}`);
  return p;
};

describe('solver: worked examples from the plan', () => {
  it('A: heaviest feasible load, 2.5 kg plates', () => {
    const p = ok(prescribe({ ...base, state: stateWith(100), lattice: plates25, target: { repMin: 6, repMax: 10, rir: 2 } }));
    expect([p.entry.ext, p.reps]).toEqual([77.5, 7]);
    expect(p.status).toBe('ok');
    expect(p.explanation).toMatch(/77.5 kg should leave about 2 reps in reserve at 7 reps/);
  });
  it('B: coarse 5 kg dumbbell steps', () => {
    const lat = listLattice([60, 65, 70, 75, 80, 85]);
    const p = ok(prescribe({ ...base, state: stateWith(100), lattice: lat, target: { repMin: 6, repMax: 10, rir: 2 } }));
    expect([p.entry.ext, p.reps]).toEqual([75, 8]);
    const up = ok(prescribe({ ...base, state: stateWith(104), lattice: lat, target: { repMin: 6, repMax: 10, rir: 2 } }));
    expect([up.entry.ext, up.reps]).toEqual([80, 7]);
  });
  it('C: lateral raise has no feasible load -> fix state with working options', () => {
    const lat = listLattice([2.5, 5, 7.5, 10, 12.5, 15, 17.5, 20]);
    const input = { ...base, state: stateWith(20), lattice: lat, target: { repMin: 12, repMax: 15, rir: 1 } };
    const p = prescribe(input);
    expect(p.status).toBe('fix');
    if (p.status !== 'fix') return;
    expect(p.reason).toBe('no_load_in_range');
    const kinds = p.options.map((o) => o.kind);
    expect(kinds).toEqual(expect.arrayContaining(['widen_range', 'change_rir', 'add_increment', 'accept_out_of_range']));
    // every option really resolves the problem
    for (const o of p.options) {
      if (o.kind === 'widen_range') {
        const r = prescribe({ ...input, target: { repMin: o.range[0], repMax: o.range[1], rir: 1 } });
        expect(r.status).toBe('ok');
      }
      if (o.kind === 'change_rir') {
        expect(o.rir).toBe(3);
        expect(prescribe({ ...input, target: { ...input.target, rir: o.rir } }).status).toBe('ok');
      }
      if (o.kind === 'add_increment') {
        const r = prescribe({ ...input, lattice: [...lat, { ext: o.ext, label: 'new' }] });
        expect(r.status).toBe('ok');
      }
    }
    expect(p.explanation).toMatch(/No available load/);
  });
  it('D: beating the target raises the next set', () => {
    let st = stateWith(100, { P: 0.0016 });
    st = observe(st, { seq: 1, day: 0, ext: 77.5, reps: 9, rir: 1, type: 'standard', workingIndex: 1 }, { model: PLAIN_LOAD, bodyweight: 0 }).state;
    // the surprise is split between the lasting level and today's readiness
    expect(st.e).toBeGreaterThan(100.5);
    expect(st.e).toBeLessThan(102);
    expect(st.u).toBeGreaterThan(0);
    const p = ok(prescribe({ ...base, state: st, workingIndex: 2, lattice: plates25, target: { repMin: 6, repMax: 10, rir: 2 }, prevExt: 77.5, last: { reps: 9, rir: 1, prescribedReps: 7, targetRir: 2 } }));
    expect([p.entry.ext, p.reps]).toEqual([77.5, 7]) // beat the target: same load, one more rep than the miss-free baseline of 6;
    expect(p.explanation).toMatch(/beat the last target/);
  });
  it('E: a miss lowers the next set, damped', () => {
    let st = stateWith(100, { P: 0.0016 });
    st = observe(st, { seq: 1, day: 0, ext: 77.5, reps: 5, rir: 0, type: 'standard', workingIndex: 1 }, { model: PLAIN_LOAD, bodyweight: 0 }).state;
    expect(st.e).toBeLessThan(99);
    expect(st.e).toBeGreaterThan(95);
    expect(st.u).toBeLessThan(0);
    const p = ok(prescribe({ ...base, state: st, workingIndex: 2, lattice: plates25, target: { repMin: 6, repMax: 10, rir: 2 }, prevExt: 77.5, last: { reps: 5, rir: 0, prescribedReps: 7, targetRir: 2 } }));
    expect([p.entry.ext, p.reps]).toEqual([72.5, 6]);
    expect(p.explanation).toMatch(/You got 5 reps at 0 RIR/);
  });
  it('band row from the plan: x-heavy x 12, then 17 reps, then a stack', () => {
    const bands = [
      { id: 'l', label: 'Light', kg: 5 },
      { id: 'm', label: 'Medium', kg: 10 },
      { id: 'h', label: 'Heavy', kg: 17 },
      { id: 'x', label: 'X-Heavy', kg: 27 },
    ];
    const lat = bandLattice(bands, 2);
    const t = { repMin: 12, repMax: 20, rir: 2 };
    const a = ok(prescribe({ ...base, state: stateWith(40), lattice: lat, target: t }));
    expect([a.entry.label, a.reps]).toEqual(['X-Heavy', 12]);
    const b = ok(prescribe({ ...base, state: stateWith(44), lattice: lat, target: t }));
    expect([b.entry.ext, b.reps]).toEqual([27, 17]);
    const c = ok(prescribe({ ...base, state: stateWith(50), lattice: lat, target: t }));
    expect([c.entry.ext, c.reps]).toEqual([32, 15]);
    expect(c.entry.label).toBe('Light + X-Heavy');
  });
});

describe('solver: behaviours', () => {
  it('no recommendation without history', () => {
    const p = prescribe({ ...base, state: { ...stateWith(100), nObs: 0 }, lattice: plates25, target: { repMin: 6, repMax: 10, rir: 2 } });
    expect(p.status).toBe('calibrate');
  });
  it('Weight Match holds the previous load when it still fits', () => {
    const t = { repMin: 6, repMax: 10, rir: 2 };
    const off = ok(prescribe({ ...base, state: stateWith(100), lattice: plates25, target: t, prevExt: 75 }));
    const on = ok(prescribe({ ...base, state: stateWith(100), lattice: plates25, target: t, prevExt: 75, prefs: { weightMatch: true } }));
    expect(off.entry.ext).toBe(77.5);
    expect([on.entry.ext, on.status, on.reps]).toEqual([75, 'matched', 8]);
    expect(on.explanation).toMatch(/Holding 75 kg/);
  });
  it('Expand Rep Range off -> fix; on -> widened range, flagged', () => {
    const lat = listLattice([70, 80]);
    const t = { repMin: 8, repMax: 10, rir: 2 };
    expect(prescribe({ ...base, state: stateWith(100), lattice: lat, target: t }).status).toBe('fix');
    const p = ok(prescribe({ ...base, state: stateWith(100), lattice: lat, target: t, prefs: { expandRepRange: true } }));
    expect([p.status, p.entry.ext, p.reps]).toEqual(['expanded', 70, 11]);
    expect(p.searchedRange).toEqual([6, 14]);
    expect(p.explanation).toMatch(/Range widened to 6–14/);
  });
  it('fatigue lowers later sets', () => {
    const t = { repMin: 6, repMax: 10, rir: 2 };
    const s1 = ok(prescribe({ ...base, state: stateWith(100), lattice: plates25, target: t }));
    const s3 = ok(prescribe({ ...base, state: stateWith(100), workingIndex: 3, lattice: plates25, target: t }));
    expect(s3.eSet).toBeCloseTo(100 * 0.975 ** 2, 6);
    expect(s3.entry.ext).toBeLessThanOrEqual(s1.entry.ext);
  });
  it('outgrown: even the lightest band would exceed the rep cap', () => {
    const p = prescribe({ ...base, state: stateWith(100), lattice: listLattice([5]), target: { repMin: 12, repMax: 20, rir: 2 } });
    expect(p.status).toBe('fix');
    if (p.status === 'fix') {
      expect(p.reason).toBe('outgrown');
      expect(p.explanation).toMatch(/outgrown/);
    }
  });
  it('bodyweight: reps-only until the range tops out, then suggests how much to add', () => {
    const model = { base: 0, bwCoef: 0.64, sign: 1 as const }; // push-up
    const t = { repMin: 8, repMax: 12, rir: 2 };
    const lat: LatticeEntry[] = [{ ext: 0, label: 'Bodyweight' }];
    const a = ok(prescribe({ state: stateWith(62.72), lattice: lat, model, bodyweight: 70, target: t, workingIndex: 1 }));
    expect([a.entry.label, a.reps]).toEqual(['Bodyweight', 10]);
    const b = prescribe({ state: stateWith(70), lattice: lat, model, bodyweight: 70, target: t, workingIndex: 1 });
    expect(b.status).toBe('fix');
    if (b.status !== 'fix') return;
    const add = b.options.find((o) => o.kind === 'add_increment');
    expect(add && add.kind === 'add_increment' && add.ext).toBeCloseTo(5.2, 1);
    const c = ok(prescribe({ state: stateWith(70), lattice: [...lat, { ext: 5, label: '+5 kg' }], model, bodyweight: 70, target: t, workingIndex: 1 }));
    expect([c.entry.ext, c.reps]).toEqual([5, 10]);
  });
  it('assisted pull-up: assistance falls as strength rises', () => {
    const model = { base: 0, bwCoef: 1, sign: -1 as const };
    const lat = listLattice([10, 20, 30, 40]);
    const t = { repMin: 5, repMax: 8, rir: 2 };
    const run = (e: number) => ok(prescribe({ state: stateWith(e), lattice: lat, model, bodyweight: 80, target: t, workingIndex: 1, prefs: { expandRepRange: true } }));
    expect(run(75).entry.ext).toBe(20);
    expect(run(90).entry.ext).toBe(10);
  });
  it('machine base resistance is part of the total load', () => {
    const model = { base: 10, bwCoef: 0, sign: 1 as const };
    const lat = listLattice([30, 35, 40]);
    const p = ok(prescribe({ state: stateWith(60), lattice: lat, model, bodyweight: 0, target: { repMin: 8, repMax: 12, rir: 2 }, workingIndex: 1 }));
    expect([p.entry.ext, p.total, p.reps]).toEqual([35, 45, 8]);
  });
});
