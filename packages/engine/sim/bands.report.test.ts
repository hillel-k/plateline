import { it } from 'vitest';
import { bandLattice } from '../src';
import { simulate, summarize, type TrueLifter } from './sim';
it('band ladder', () => {
  const bands = [{ id: 'l', label: 'Light', kg: 5 }, { id: 'm', label: 'Medium', kg: 10 }, { id: 'h', label: 'Heavy', kg: 17 }, { id: 'x', label: 'X-Heavy', kg: 27 }];
  const lat = bandLattice(bands, 2);
  console.log('range    growth  noise  | fix%   inRange%  easy3+%  hard2%  eff   under   (first-set load vs oracle)');
  for (const [lo, hi] of [[12, 20], [15, 25]] as const) for (const growth of [0, 0.01]) for (const dayNoise of [0.02]) {
    const ss: ReturnType<typeof summarize>[] = [];
    const inR: number[] = []; const e3: number[] = [];
    for (const [kind, k] of [['epley', 26], ['epley', 34], ['endurance', 28]] as const) for (const rirBias of [0, 1]) {
      const l: TrueLifter = { e0: 38, growth, kind, k, f: 0.03, convexFatigue: false, dayNoise, rirBias, rirNoise: 0.7 };
      const rec = simulate(l, { lattice: lat, target: { repMin: lo, repMax: hi, rir: 2 }, sets: 3, sessions: 30, seed: 11 + ss.length, prefs: { expandRepRange: true } });
      ss.push(summarize(rec));
      const r = rec.filter((x) => x.session >= 3);
      inR.push(r.filter((x) => x.doneReps >= lo - 3 && x.doneReps <= hi + 4).length / r.length);
      e3.push(r.filter((x) => x.trueRir - 2 >= 3).length / r.length);
    }
    const m = (a: number[]) => (a.reduce((s, x) => s + x, 0) / a.length).toFixed(2).padStart(6);
    console.log(`${lo}-${hi}`.padEnd(8), String(growth).padEnd(7), String(dayNoise).padEnd(6), '|', m(ss.map((s) => s.fixRate)), m(inR), m(e3), m(ss.map((s) => s.tooHard2)), m(ss.map((s) => s.efficiency)), m(ss.map((s) => s.underloaded)));
  }
});
