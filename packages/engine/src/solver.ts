import type { ExerciseState, LatticeEntry, LoadModel, Target } from './types';
import { totalLoad } from './types';
import { cfgOf, type EngineConfig } from './config';
import { fatigued, loadForReps, predictedReps, r2, roundHalfDown } from './curve';
import { advanceTime, hasHistory } from './estimator';
import { explainPrescription, type ExplainContext } from './explain';

export interface PrescribeInput {
  state: ExerciseState;
  /** Today (same day counter as logged sets). When given, the strength estimate is projected to it. */
  day?: number;
  lattice: LatticeEntry[];
  model: LoadModel;
  bodyweight: number;
  target: Target;
  /** 1-based index among working sets of this exercise this session. */
  workingIndex: number;
  /** Load (ext) used on the previous set, for Weight Match. */
  prevExt?: number | null;
  /** Previous logged set in this session, for explanations. */
  last?: { reps: number; rir: number | null; prescribedReps: number; targetRir: number } | null;
  /** Load of the same slot last session, for "step up" explanations. */
  lastSessionExt?: number | null;
  prefs?: { weightMatch?: boolean; expandRepRange?: boolean };
  /** Optional per-exercise override of the rep cap (default cfg.maxReps). */
  maxReps?: number;
  /** Widening used by Expand Rep Range (default cfg.expandDown / cfg.expandUp). */
  expand?: { down: number; up: number };
  cfg?: Partial<EngineConfig>;
}

export type FixOption =
  | { kind: 'widen_range'; range: [number, number]; entry: LatticeEntry; reps: number }
  | { kind: 'change_rir'; rir: number; entry: LatticeEntry; reps: number }
  | { kind: 'add_increment'; ext: number; reps: number }
  | { kind: 'accept_out_of_range'; entry: LatticeEntry; reps: number }
  | { kind: 'recompute_today'; entry: LatticeEntry; reps: number };

export type FixReason = 'no_load_in_range' | 'outgrown' | 'too_heavy' | 'no_loadable';

export type Prescription =
  | { status: 'calibrate'; explanation: string }
  | {
      status: 'ok' | 'matched' | 'expanded';
      entry: LatticeEntry;
      total: number;
      reps: number;
      rir: number;
      range: [number, number];
      /** the range actually searched (differs from `range` only when expanded) */
      searchedRange: [number, number];
      /** strength available to this set after fatigue */
      eSet: number;
      explanation: string;
    }
  | { status: 'fix'; reason: FixReason; options: FixOption[]; explanation: string };

interface Cand {
  entry: LatticeEntry;
  total: number;
  reps: number;
}

function candidates(inp: PrescribeInput, rir: number, eSet: number, maxReps: number): Cand[] {
  const out: Cand[] = [];
  for (const entry of inp.lattice) {
    const total = totalLoad(inp.model, entry.ext, inp.bodyweight);
    if (total <= 0) continue;
    const reps = roundHalfDown(predictedReps(eSet, total, inp.state.k, rir));
    if (reps >= 1 && reps <= maxReps) out.push({ entry, total, reps });
  }
  return out;
}

const inRange = (c: Cand, lo: number, hi: number): boolean => c.reps >= lo && c.reps <= hi;
const dist = (c: Cand, lo: number, hi: number): number => (c.reps < lo ? lo - c.reps : c.reps > hi ? c.reps - hi : 0);

function heaviest(cs: Cand[]): Cand | undefined {
  return cs.reduce<Cand | undefined>((b, c) => (!b || c.total > b.total ? c : b), undefined);
}

export function prescribe(raw: PrescribeInput): Prescription {
  const cfg = cfgOf(raw.cfg);
  const inp: PrescribeInput =
    raw.day !== undefined && raw.state.nObs > 0
      ? { ...raw, state: advanceTime(raw.state, raw.day, raw.cfg, cfg.trendWeight) }
      : raw;
  const { target } = inp;
  const maxReps = inp.maxReps ?? cfg.maxReps;
  if (!hasHistory(inp.state)) {
    return {
      status: 'calibrate',
      explanation: 'No history yet: pick a load, log reps and RIR for one set, and I will start recommending.',
    };
  }
  const sameDay = inp.state.uDay !== null && (inp.day === undefined || inp.day === inp.state.uDay);
  const eNow = inp.state.e * (sameDay ? Math.exp(inp.state.u) : 1);
  const eSet = fatigued(eNow, inp.state.f, inp.workingIndex);
  const cs = candidates(inp, target.rir, eSet, maxReps);
  const wm = inp.prefs?.weightMatch ?? false;
  const prev = inp.prevExt ?? null;

  const choose = (pool: Cand[], lo: number, hi: number): { c: Cand; matched: boolean } | undefined => {
    if (!pool.length) return undefined;
    const best = pool.reduce((b, c) => (dist(c, lo, hi) < dist(b, lo, hi) || (dist(c, lo, hi) === dist(b, lo, hi) && c.total > b.total) ? c : b));
    if (wm && prev !== null) {
      const held = pool.find((c) => Math.abs(c.entry.ext - prev) < 1e-9);
      if (held) return { c: held, matched: held !== best };
    }
    return { c: best, matched: false };
  };

  const ctxBase = (extra: Partial<ExplainContext>): ExplainContext => ({
    rule: 'heaviest',
    label: '',
    reps: 0,
    rir: target.rir,
    range: [target.repMin, target.repMax],
    e: inp.state.e,
    f: inp.state.f,
    workingIndex: inp.workingIndex,
    last: inp.last ?? null,
    ...extra,
  });

  const done = (
    status: 'ok' | 'matched' | 'expanded',
    c: Cand,
    searched: [number, number],
    rule: ExplainContext['rule'],
  ): Prescription => {
    let r = rule;
    if (r === 'heaviest' && inp.lastSessionExt != null && inp.workingIndex === 1) {
      const prevTotal = totalLoad(inp.model, inp.lastSessionExt, inp.bodyweight);
      if (c.total > prevTotal + 1e-9) r = 'step_up';
    }
    return {
      status,
      entry: c.entry,
      total: c.total,
      reps: c.reps,
      rir: target.rir,
      range: [target.repMin, target.repMax],
      searchedRange: searched,
      eSet,
      explanation: explainPrescription(
        ctxBase({ rule: r, label: c.entry.label, reps: c.reps, searchedRange: searched, e: inp.state.e }),
      ),
    };
  };

  // 1. strict range
  const strict = choose(
    cs.filter((c) => inRange(c, target.repMin, target.repMax)),
    target.repMin,
    target.repMax,
  );
  if (strict) return done(strict.matched ? 'matched' : 'ok', strict.c, [target.repMin, target.repMax], strict.matched ? 'hold' : 'heaviest');

  // 2. Expand Rep Range
  const down = inp.expand?.down ?? cfg.expandDown;
  const up = inp.expand?.up ?? cfg.expandUp;
  const wide: [number, number] = [Math.max(1, target.repMin - down), Math.min(maxReps, target.repMax + up)];
  if (inp.prefs?.expandRepRange) {
    const hit = choose(
      cs.filter((c) => inRange(c, wide[0], wide[1])),
      target.repMin,
      target.repMax,
    );
    if (hit) return done('expanded', hit.c, wide, 'expanded');
  }

  // 3. fix state
  return fix(inp, cfg, eSet, cs, maxReps);
}

function fix(inp: PrescribeInput, cfg: EngineConfig, eSet: number, cs: Cand[], maxReps: number): Prescription {
  const { target } = inp;
  const options: FixOption[] = [];
  const mid = Math.round((target.repMin + target.repMax) / 2);

  // widen the range symmetrically
  for (let d = 1; d <= 8; d++) {
    const lo = Math.max(1, target.repMin - d);
    const hi = Math.min(maxReps, target.repMax + d);
    const pool = cs.filter((c) => inRange(c, lo, hi));
    const c = heaviest(pool);
    if (c) {
      options.push({ kind: 'widen_range', range: [lo, hi], entry: c.entry, reps: c.reps });
      break;
    }
  }
  // change RIR target
  const rirs = [0, 1, 2, 3, 4, 5, 6].filter((t) => t !== target.rir).sort((a, b) => Math.abs(a - target.rir) - Math.abs(b - target.rir));
  for (const t of rirs) {
    const pool = candidates(inp, t, eSet, maxReps).filter((c) => inRange(c, target.repMin, target.repMax));
    const c = heaviest(pool);
    if (c) {
      options.push({ kind: 'change_rir', rir: t, entry: c.entry, reps: c.reps });
      break;
    }
  }
  // add an increment: the single missing step that would hit mid-range
  const wStar = loadForReps(eSet, mid, target.rir, inp.state.k);
  const extStar = inp.model.sign * (wStar - inp.model.base - inp.model.bwCoef * inp.bodyweight);
  if (extStar > 0 || (extStar > -1e-9 && inp.model.sign === 1)) {
    options.push({ kind: 'add_increment', ext: r2(Math.max(0, extStar)), reps: mid });
  }
  // accept out of range: closest to the range
  if (cs.length) {
    const best = cs.reduce((b, c) => {
      const db = dist(b, target.repMin, target.repMax);
      const dc = dist(c, target.repMin, target.repMax);
      return dc < db || (dc === db && c.total > b.total) ? c : b;
    });
    options.push({ kind: 'accept_out_of_range', entry: best.entry, reps: best.reps });
    const nearMid = cs.reduce((b, c) => (Math.abs(c.reps - mid) < Math.abs(b.reps - mid) ? c : b));
    if (nearMid.entry.ext !== best.entry.ext) {
      options.push({ kind: 'recompute_today', entry: nearMid.entry, reps: nearMid.reps });
    }
  }

  let reason: FixReason = 'no_load_in_range';
  if (!cs.length) {
    // nothing loadable within 1..maxReps at all
    const lightest = inp.lattice
      .map((e) => totalLoad(inp.model, e.ext, inp.bodyweight))
      .filter((t) => t > 0);
    if (!lightest.length) reason = 'no_loadable';
    else {
      const maxRepsAny = Math.max(...lightest.map((t) => predictedReps(eSet, t, inp.state.k, target.rir)));
      reason = maxRepsAny > maxReps ? 'outgrown' : 'too_heavy';
    }
  }
  return {
    status: 'fix',
    reason,
    options,
    explanation: explainPrescription({
      rule: reason === 'outgrown' ? 'outgrown' : 'fix',
      label: '',
      reps: 0,
      rir: target.rir,
      range: [target.repMin, target.repMax],
      e: inp.state.e,
      f: inp.state.f,
      workingIndex: inp.workingIndex,
      last: null,
      maxReps,
    }),
  };
}
