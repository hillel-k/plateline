/**
 * Robustness simulator: lifters whose TRUE physiology differs from the engine's model.
 * Unlike test/helpers.ts (which uses the engine's own curve), nothing here shares the
 * engine's assumptions: other curve shapes, day-to-day readiness noise, noisy and biased RIR.
 */
import { newState, observe, prescribe, PLAIN_LOAD, roundHalfDown, type EngineConfig, type ExerciseState, type LatticeEntry, type LoggedSet, type Target } from '../src';

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r: () => number): number => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

export type CurveKind = 'epley' | 'brzycki' | 'endurance';

export interface TrueLifter {
  e0: number;
  /** relative strength gain per session */
  growth: number;
  kind: CurveKind;
  /** curvature (epley/endurance) or rep scale (brzycki) */
  k: number;
  /** per-set fatigue fraction */
  f: number;
  convexFatigue: boolean;
  /** sd of day-to-day readiness (log) */
  dayNoise: number;
  /** logged RIR = true RIR + rirBias (+ noise). positive = over-reports reps in reserve */
  rirBias: number;
  rirNoise: number;
}

/** true reps to failure at total load w with strength eSet */
export function trueRepsToFailure(l: TrueLifter, eSet: number, w: number): number {
  const p = w / eSet;
  if (p >= 1) return 0;
  switch (l.kind) {
    case 'epley':
      return l.k * (1 / p - 1);
    case 'brzycki':
      return Math.max(0, l.k * (37 - 36 * p) / 10); // k ~ 10 => classic Brzycki
    case 'endurance':
      return l.k * (1 / p - 1) * (1 + 1.2 * (1 - p));
  }
}

function fatigueMult(l: TrueLifter, j: number): number {
  if (!l.convexFatigue) return Math.pow(1 - l.f, j - 1);
  let m = 1;
  for (let i = 1; i < j; i++) m *= 1 - l.f * (0.6 + 0.4 * i);
  return m;
}

export interface SetRecord {
  session: number;
  j: number;
  status: string;
  ext: number;
  prescribedReps: number;
  doneReps: number;
  trueRir: number;
  loggedRir: number | null;
  targetRir: number;
  oracleExt: number;
  eEst: number;
  eTrue: number;
}

export interface SimOpts {
  lattice: LatticeEntry[];
  target: Target;
  sets: number;
  sessions: number;
  seed: number;
  prefs?: { weightMatch?: boolean; expandRepRange?: boolean };
  cfg?: Partial<EngineConfig>;
  /** hook: lets experiments wrap or replace the estimator update */
  daysPerSession?: number;
  /** Benchmark: prescribe from the TRUE underlying strength, fatigue and curve (epley only). */
  oracle?: boolean;
}

export function simulate(l: TrueLifter, o: SimOpts): SetRecord[] {
  const rand = rng(o.seed);
  const out: SetRecord[] = [];
  const ctx = { model: PLAIN_LOAD, bodyweight: 0 };
  let st: ExerciseState = newState(o.cfg);
  let seq = 0;
  const days = o.daysPerSession ?? 2;

  const doSet = (sess: number, j: number, ext: number, wantReps: number | null, eSess: number, eBase: number, status: string, prescribedReps: number, targetRir: number, oracle: number): void => {
    const eSet = eSess * fatigueMult(l, j);
    const cap = trueRepsToFailure(l, eSet, ext);
    const maxReps = Math.floor(cap + 1e-9);
    const reps = Math.max(0, wantReps === null ? Math.floor(cap - 3) : Math.min(wantReps, maxReps));
    const trueRir = cap - reps;
    const noisy = trueRir + l.rirBias + l.rirNoise * gauss(rand);
    const logged = reps < (wantReps ?? 0) ? 0 : Math.max(0, Math.min(6, Math.round(noisy)));
    const set: LoggedSet = { seq: ++seq, day: sess * days, ext, reps, rir: logged, type: 'standard', workingIndex: j };
    st = observe(st, set, ctx, o.cfg).state;
    out.push({ session: sess, j, status, ext, prescribedReps, doneReps: reps, trueRir, loggedRir: logged, targetRir, oracleExt: oracle, eEst: st.e, eTrue: eBase });
  };

  // session 0: the user picks ~60% of strength, one set to RIR ~3
  const e0 = l.e0;
  const pick = [...o.lattice].reverse().find((x) => x.ext <= 0.6 * e0) ?? o.lattice[0]!;
  doSet(0, 1, pick.ext, null, e0, e0, 'calibrate', 0, 3, pick.ext);

  for (let s = 1; s <= o.sessions; s++) {
    const eBase = l.e0 * Math.pow(1 + l.growth, s);
    const eSess = eBase * Math.exp(l.dayNoise * gauss(rand));
    let prevExt: number | null = null;
    let last: { reps: number; rir: number | null; prescribedReps: number; targetRir: number } | null = null;
    for (let j = 1; j <= o.sets; j++) {
      if (o.oracle) st = { ...st, e: eBase, f: l.f, k: l.k, nObs: 99 };
      const p = prescribe({ state: st, day: s * days, lattice: o.lattice, model: PLAIN_LOAD, bodyweight: 0, target: o.target, workingIndex: j, prevExt, last, prefs: o.prefs, cfg: o.cfg });
      let ext: number;
      let reps: number;
      if (p.status === 'fix') {
        const acc = p.options.find((x) => x.kind === 'accept_out_of_range');
        if (!acc || acc.kind !== 'accept_out_of_range') break;
        ext = acc.entry.ext;
        reps = acc.reps;
      } else if (p.status === 'calibrate') break;
      else {
        ext = p.entry.ext;
        reps = p.reps;
      }
      // oracle: heaviest lattice load that truly allows target reps in range at target RIR (set j)
      const eSetTrue = eSess * fatigueMult(l, j);
      let oracle = o.lattice[0]!.ext;
      let bestD = Infinity;
      for (const x of o.lattice) {
        const r = roundHalfDown(trueRepsToFailure(l, eSetTrue, x.ext) - o.target.rir);
        const d = r < o.target.repMin ? o.target.repMin - r : r > o.target.repMax ? r - o.target.repMax : 0;
        if (r >= 1 && (d < bestD || (d === bestD && x.ext > oracle))) {
          bestD = d;
          oracle = x.ext;
        }
      }
      doSet(s, j, ext, reps, eSess, eBase, p.status, reps, o.target.rir, oracle);
      const rec = out[out.length - 1]!;
      prevExt = ext;
      last = { reps: rec.doneReps, rir: rec.loggedRir, prescribedReps: reps, targetRir: o.target.rir };
    }
  }
  return out;
}

export interface Summary {
  n: number;
  /** mean (true RIR − target): positive = too easy, negative = too hard */
  bias: number;
  within1: number;
  tooEasy2: number;
  tooHard2: number;
  /** mean load / oracle load on set 1 (1 = optimal, <1 = leaving progress on the table) */
  efficiency: number;
  /** share of sessions whose set-1 load is more than one lattice step below the oracle */
  underloaded: number;
  fixRate: number;
  estErr: number;
  /** bias and hit-rate on the lifter's OWN logged RIR scale (what a consistent over/under-reporter experiences) */
  loggedBias: number;
  loggedWithin1: number;
}

export function summarize(recs: SetRecord[], burnIn = 3): Summary {
  const r = recs.filter((x) => x.session >= burnIn);
  const n = r.length || 1;
  const first = r.filter((x) => x.j === 1);
  const mean = (a: number[]): number => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
  return {
    n: r.length,
    bias: mean(r.map((x) => x.trueRir - x.targetRir)),
    within1: r.filter((x) => Math.abs(x.trueRir - x.targetRir) <= 1).length / n,
    tooEasy2: r.filter((x) => x.trueRir - x.targetRir >= 2).length / n,
    tooHard2: r.filter((x) => x.trueRir - x.targetRir <= -2).length / n,
    efficiency: mean(first.map((x) => x.ext / x.oracleExt)),
    underloaded: first.filter((x) => x.ext < x.oracleExt * 0.95).length / (first.length || 1),
    fixRate: r.filter((x) => x.status === 'fix').length / n,
    estErr: mean(r.map((x) => Math.abs(Math.log(x.eEst / x.eTrue)))),
    loggedBias: mean(r.filter((x) => x.loggedRir !== null).map((x) => (x.loggedRir as number) - x.targetRir)),
    loggedWithin1: r.filter((x) => x.loggedRir !== null && Math.abs((x.loggedRir as number) - x.targetRir) <= 1).length / n,
  };
}

export function platesLattice(step: number, max = 200): LatticeEntry[] {
  const out: LatticeEntry[] = [];
  for (let v = step; v <= max + 1e-9; v += step) out.push({ ext: Math.round(v * 100) / 100, label: `${v} kg` });
  return out;
}

export function population(dayNoises: number[] = [0.02, 0.03]): TrueLifter[] {
  const out: TrueLifter[] = [];
  const kinds: [CurveKind, number][] = [['epley', 22], ['epley', 30], ['epley', 40], ['brzycki', 10], ['endurance', 24]];
  for (const [kind, k] of kinds)
    for (const f of [0.015, 0.05])
      for (const growth of [0, 0.01, 0.02])
        for (const rirBias of [-1, 0, 1])
          for (const convexFatigue of [false, true])
            for (const dayNoise of dayNoises)
              out.push({ e0: 100, growth, kind, k, f, convexFatigue, dayNoise, rirBias, rirNoise: 0.7 });
  return out;
}
