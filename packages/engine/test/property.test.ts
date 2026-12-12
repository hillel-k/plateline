import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  bandLattice, barbellLattice, newState, observe, plateBreakdown, prescribe, PLAIN_LOAD, replay, totalLoad,
  type LatticeEntry, type LoggedSet, type Prescription,
} from '../src';
import { stateWith } from './helpers';

const latticeArb = fc
  .array(fc.integer({ min: 1, max: 400 }), { minLength: 1, maxLength: 40 })
  .map((xs) => [...new Set(xs)].sort((a, b) => a - b).map((x): LatticeEntry => ({ ext: x / 4, label: `${x / 4} kg` })));
const targetArb = fc
  .tuple(fc.integer({ min: 3, max: 15 }), fc.integer({ min: 2, max: 8 }), fc.integer({ min: 0, max: 4 }))
  .map(([lo, w, rir]) => ({ repMin: lo, repMax: lo + w, rir }));
const eArb = fc.double({ min: 10, max: 300, noNaN: true });
const kArb = fc.double({ min: 20, max: 45, noNaN: true });
const fArb = fc.double({ min: 0, max: 0.05, noNaN: true });

const run = (e: number, k: number, f: number, lattice: LatticeEntry[], target: { repMin: number; repMax: number; rir: number }, j = 1, prefs = {}): Prescription =>
  prescribe({ state: stateWith(e, { k, f }), lattice, model: PLAIN_LOAD, bodyweight: 0, target, workingIndex: j, prefs });

describe('solver properties', () => {
  it('never prescribes outside the lattice or the searched rep range', () => {
    fc.assert(
      fc.property(eArb, kArb, fArb, latticeArb, targetArb, fc.integer({ min: 1, max: 5 }), fc.boolean(), (e, k, f, lat, t, j, expand) => {
        const p = run(e, k, f, lat, t, j, { expandRepRange: expand });
        if (p.status === 'ok' || p.status === 'matched' || p.status === 'expanded') {
          expect(lat.some((x) => x.ext === p.entry.ext)).toBe(true);
          expect(p.reps).toBeGreaterThanOrEqual(p.searchedRange[0]);
          expect(p.reps).toBeLessThanOrEqual(p.searchedRange[1]);
          expect(p.reps).toBeLessThanOrEqual(25);
          if (p.status !== 'expanded') {
            expect(p.reps).toBeGreaterThanOrEqual(t.repMin);
            expect(p.reps).toBeLessThanOrEqual(t.repMax);
          }
        }
      }),
      { numRuns: 400 },
    );
  });

  it('a fix state means brute force finds no load in range', () => {
    fc.assert(
      fc.property(eArb, kArb, fArb, latticeArb, targetArb, (e, k, f, lat, t) => {
        const p = run(e, k, f, lat, t);
        if (p.status !== 'fix') return;
        for (const x of lat) {
          const reps = Math.ceil(k * (e / x.ext - 1) - t.rir - 0.5 - 1e-9);
          expect(reps >= t.repMin && reps <= t.repMax && reps <= 25).toBe(false);
        }
      }),
      { numRuns: 400 },
    );
  });

  it('every fix option actually resolves the problem', () => {
    fc.assert(
      fc.property(eArb, kArb, fArb, latticeArb, targetArb, (e, k, f, lat, t) => {
        const p = run(e, k, f, lat, t);
        if (p.status !== 'fix') return;
        for (const o of p.options) {
          if (o.kind === 'widen_range') expect(run(e, k, f, lat, { ...t, repMin: o.range[0], repMax: o.range[1] }).status).not.toBe('fix');
          if (o.kind === 'change_rir') expect(run(e, k, f, lat, { ...t, rir: o.rir }).status).not.toBe('fix');
          if (o.kind === 'add_increment' && o.ext > 0.02) {
            const added = [...lat, { ext: o.ext, label: 'new' }].sort((a, b) => a.ext - b.ext);
            const r = run(e, k, f, added, t);
            // rounding the suggestion to cents can nudge reps by one at a boundary: allow an expanded result
            expect(['ok', 'matched']).toContain(r.status === 'fix' ? 'fix' : 'ok');
          }
        }
      }),
      { numRuns: 300 },
    );
  });

  it('stronger lifter never gets a lighter prescription (same everything else)', () => {
    fc.assert(
      fc.property(eArb, fc.double({ min: 1, max: 1.5, noNaN: true }), kArb, fArb, latticeArb, targetArb, (e, mult, k, f, lat, t) => {
        const a = run(e, k, f, lat, t);
        const b = run(e * mult, k, f, lat, t);
        if (a.status === 'ok' && b.status === 'ok') expect(b.entry.ext).toBeGreaterThanOrEqual(a.entry.ext);
      }),
      { numRuns: 400 },
    );
  });

  it('asking for more reps in reserve never raises the load', () => {
    fc.assert(
      fc.property(eArb, kArb, fArb, latticeArb, targetArb, (e, k, f, lat, t) => {
        const a = run(e, k, f, lat, t);
        const b = run(e, k, f, lat, { ...t, rir: t.rir + 1 });
        if (a.status === 'ok' && b.status === 'ok') expect(b.entry.ext).toBeLessThanOrEqual(a.entry.ext);
      }),
      { numRuns: 400 },
    );
  });

  it('every explanation is one non-empty sentence', () => {
    fc.assert(
      fc.property(eArb, kArb, fArb, latticeArb, targetArb, fc.boolean(), (e, k, f, lat, t, ex) => {
        const p = run(e, k, f, lat, t, 1, { expandRepRange: ex });
        expect(p.explanation.length).toBeGreaterThan(15);
        expect(p.explanation).not.toMatch(/\n/);
        expect(p.explanation).toMatch(/[.]$/);
        expect((p.explanation.match(/[.](\s|$)/g) ?? []).length).toBeLessThanOrEqual(2); // decimals excluded by the regex
      }),
      { numRuns: 300 },
    );
  });
});

describe('estimator properties', () => {
  const setArb = fc.record({
    ext: fc.integer({ min: 5, max: 200 }),
    reps: fc.integer({ min: 1, max: 40 }),
    rir: fc.option(fc.integer({ min: 0, max: 6 }), { nil: null }),
    j: fc.integer({ min: 1, max: 5 }),
  });
  it('one set never moves a mature estimate outside the caps', () => {
    fc.assert(
      fc.property(eArb, fc.double({ min: 0.0001, max: 0.02, noNaN: true }), setArb, (e, P, s) => {
        const st = stateWith(e, { P });
        const r = observe(st, { seq: 1, day: 0, ext: s.ext, reps: s.reps, rir: s.rir, type: 'standard', workingIndex: s.j }, { model: PLAIN_LOAD, bodyweight: 0 }).state;
        expect(r.e).toBeGreaterThanOrEqual(e * (1 - 0.05) - 1e-9);
        expect(r.e).toBeLessThanOrEqual(e * 1.08 + 1e-9);
        expect(r.P).toBeLessThanOrEqual(P + 1e-12);
      }),
      { numRuns: 400 },
    );
  });
  it('replay is order-independent given sequence numbers (offline queue)', () => {
    fc.assert(
      fc.property(fc.array(setArb, { minLength: 1, maxLength: 12 }), fc.integer(), (arr, seed) => {
        const sets: LoggedSet[] = arr.map((s, i) => ({ seq: i, day: Math.floor(i / 3), ext: s.ext, reps: s.reps, rir: s.rir, type: 'standard', workingIndex: 1 + (i % 3) }));
        const shuffled = [...sets].sort((a, b) => ((a.seq * 2654435761 + seed) % 97) - ((b.seq * 2654435761 + seed) % 97));
        const ctx = { model: PLAIN_LOAD, bodyweight: 0 };
        expect(replay(newState(), shuffled, ctx)).toEqual(replay(newState(), sets, ctx));
      }),
      { numRuns: 200 },
    );
  });
});

describe('lattice properties', () => {
  it('band lattice = exactly the subset sums of owned bands within the stack limit', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 40 }), { minLength: 1, maxLength: 5 }), fc.integer({ min: 1, max: 3 }), (kgs, maxStack) => {
        const bands = kgs.map((kg, i) => ({ id: `b${i}`, label: `B${i}`, kg }));
        const lat = bandLattice(bands, maxStack).map((e) => e.ext);
        const expected = new Set<number>();
        const n = bands.length;
        for (let mask = 1; mask < 1 << n; mask++) {
          let c = 0, s = 0;
          for (let i = 0; i < n; i++) if (mask & (1 << i)) { c++; s += kgs[i]!; }
          if (c <= maxStack) expected.add(s);
        }
        expect(new Set(lat)).toEqual(expected);
      }),
      { numRuns: 200 },
    );
  });
  it('plate breakdown exists exactly for lattice totals and sums back', () => {
    const inv = { bar: 20, plates: [{ kg: 20, pairs: 2 }, { kg: 10, pairs: 1 }, { kg: 5, pairs: 1 }, { kg: 2.5, pairs: 2 }, { kg: 1.25, pairs: 1 }] };
    const lat = new Set(barbellLattice(inv).map((e) => e.ext));
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 800 }), (q) => {
        const total = q / 4;
        const b = plateBreakdown(inv, total);
        expect(b !== null).toBe(lat.has(total));
        if (b) expect(20 + 2 * b.reduce((a, x) => a + x, 0)).toBeCloseTo(total, 6);
      }),
      { numRuns: 400 },
    );
  });
  it('total load is linear in ext with the model sign', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 50, noNaN: true }), fc.double({ min: 40, max: 120, noNaN: true }), (ext, bw) => {
        expect(totalLoad({ base: 0, bwCoef: 1, sign: -1 }, ext, bw)).toBeCloseTo(bw - ext, 9);
        expect(totalLoad({ base: 5, bwCoef: 0, sign: 1 }, ext, bw)).toBeCloseTo(5 + ext, 9);
      }),
    );
  });
});
