import { it } from 'vitest';
import type { EngineConfig } from '../src';
import { platesLattice, simulate, summarize, type TrueLifter } from './sim';

const lat = platesLattice(2.5);
const target = { repMin: 6, repMax: 10, rir: 2 };
function train(): TrueLifter[] {
  const o: TrueLifter[] = [];
  for (const [kind, k] of [['epley', 26], ['epley', 34], ['brzycki', 10], ['endurance', 24]] as const)
    for (const f of [0.015, 0.045]) for (const growth of [0, 0.005, 0.01, 0.02]) for (const dayNoise of [0.015, 0.03]) for (const rirBias of [0, 1])
      o.push({ e0: 100, growth, kind, k, f, convexFatigue: false, dayNoise, rirBias, rirNoise: 0.7 });
  return o;
}
function validate(): TrueLifter[] {
  const o: TrueLifter[] = [];
  for (const [kind, k] of [['epley', 22], ['epley', 40], ['brzycki', 9], ['endurance', 30]] as const)
    for (const f of [0.01, 0.06]) for (const growth of [0, 0.003, 0.015, 0.03]) for (const dayNoise of [0.01, 0.04]) for (const rirBias of [-1, 0])
      o.push({ e0: 100, growth, kind, k, f, convexFatigue: true, dayNoise, rirBias, rirNoise: 0.9 });
  return o;
}
function score(pop: TrueLifter[], cfg: Partial<EngineConfig>, seed0: number) {
  let lw = 0, w = 0, bias = 0, under = 0, easy = 0, hard = 0;
  pop.forEach((l, i) => {
    const s = summarize(simulate(l, { lattice: lat, target, sets: 3, sessions: 30, seed: seed0 + i, prefs: { expandRepRange: true }, cfg }));
    lw += s.loggedWithin1; w += s.within1; bias += Math.abs(s.loggedBias); under += s.underloaded; easy += s.tooEasy2; hard += s.tooHard2;
  });
  const n = pop.length;
  return { lw: lw / n, w: w / n, bias: bias / n, under: under / n, easy: easy / n, hard: hard / n };
}
it('sweep', () => {
  const tr = train(), va = validate();
  const rows: { name: string; cfg: Partial<EngineConfig> }[] = [{ name: 'current', cfg: {} }];
  for (const g0 of [0.004, 0.008]) for (const qg of [0.0008, 0.0015, 0.003]) for (const r0 of [0.0016, 0.001]) for (const dv of [0.0006, 0.001])
    rows.push({ name: `g0=${g0} qG=${qg} R0=${r0} day=${dv}`, cfg: { g0Var: g0 * g0, qG: qg * qg, R0First: r0, dayVar: dv } });
  const res = rows.map((r) => ({ ...r, tr: score(tr, r.cfg, 100), va: score(va, r.cfg, 900) }));
  res.sort((a, b) => b.tr.lw - a.tr.lw);
  for (const r of res.slice(0, 8).concat(res.filter((x) => x.name === 'current')))
    console.log(r.name.padEnd(42), 'TRAIN lgW1', r.tr.lw.toFixed(3), 'under', r.tr.under.toFixed(2), 'hard2', r.tr.hard.toFixed(3), '| VALID lgW1', r.va.lw.toFixed(3), 'under', r.va.under.toFixed(2), 'hard2', r.va.hard.toFixed(3), 'easy2', r.va.easy.toFixed(2));
});
