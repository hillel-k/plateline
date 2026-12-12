import { describe, it } from 'vitest';
import type { EngineConfig } from '../src';
import { population, platesLattice, simulate, summarize, type Summary, type TrueLifter } from './sim';

const fmt = (x: number, d = 2): string => x.toFixed(d).padStart(6);
const OLD: Partial<EngineConfig> = { g0Var: 1e-12, qG: 0, dayVar: 1e-12 };

describe('report', () => {
  it('prints population comparison', () => {
    const lat = platesLattice(2.5);
    const target = { repMin: 6, repMax: 10, rir: 2 };
    const pop = population();
    const run = (label: string, cfg: Partial<EngineConfig> | undefined, oracle: boolean, filter: (l: TrueLifter) => boolean = () => true): Summary[] =>
      pop.filter(filter).map((l, i) => summarize(simulate(l, { lattice: lat, target, sets: 3, sessions: 30, seed: 500 + i, prefs: { expandRepRange: true }, cfg, oracle })));
    const m = (ss: Summary[], f: (s: Summary) => number): number => ss.reduce((a, s) => a + f(s), 0) / ss.length;
    const line = (name: string, ss: Summary[]): void =>
      console.log(`${name.padEnd(30)} ${fmt(m(ss, (s) => s.loggedBias))} ${fmt(m(ss, (s) => s.loggedWithin1))} ${fmt(m(ss, (s) => s.bias))} ${fmt(m(ss, (s) => s.within1))} ${fmt(m(ss, (s) => s.tooEasy2))} ${fmt(m(ss, (s) => s.tooHard2))} ${fmt(m(ss, (s) => s.efficiency))} ${fmt(m(ss, (s) => s.underloaded))} ${fmt(m(ss, (s) => s.estErr), 3)}`);
    console.log('model                           lgBias lgW1   bias   w1   easy2  hard2   eff  under estErr');
    for (const [name, filter] of [
      ['ALL lifters', () => true],
      ['honest RIR (bias 0)', (l: TrueLifter) => l.rirBias === 0],
      ['growing 2%/session', (l: TrueLifter) => l.growth === 0.02],
      ['no growth', (l: TrueLifter) => l.growth === 0],
      ['curve not epley', (l: TrueLifter) => l.kind !== 'epley'],
    ] as [string, (l: TrueLifter) => boolean][]) {
      console.log(`-- ${name}`);
      line('  old model (no trend/session)', run('old', OLD, false, filter));
      line('  NEW model', run('new', undefined, false, filter));
      { const o = run('o', undefined, true, (l) => filter(l) && l.kind === 'epley'); if (o.length) line('  oracle (epley only)', o); }
    }
  });
});
