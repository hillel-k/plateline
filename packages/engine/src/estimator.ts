import type { ExerciseState, LoadModel, LoggedSet } from './types';
import { totalLoad } from './types';
import { cfgOf, type EngineConfig } from './config';
import { impliedE } from './curve';

export function newState(over?: Partial<EngineConfig>): ExerciseState {
  const c = cfgOf(over);
  return { e: 0, P: c.P0, k: c.k, f: c.f, rirBias: 0, nObs: 0, lastDay: null };
}

export function hasHistory(s: ExerciseState): boolean {
  return s.nObs > 0;
}

/** Measurement noise (variance) for one set. */
export function measurementNoise(
  set: LoggedSet,
  predictedRepsToFailure: number,
  cfg: EngineConfig,
): number {
  let R = set.workingIndex <= 1 ? cfg.R0First : cfg.R0Later;
  if (set.rir === null) R *= cfg.rirMissingNoiseMult;
  else if (set.rir >= 6) R *= cfg.rirVeryHighNoiseMult;
  else if (set.rir >= 4) R *= cfg.rirHighNoiseMult;
  if (predictedRepsToFailure > 20) R *= cfg.highRep20NoiseMult;
  else if (predictedRepsToFailure > 15) R *= cfg.highRep15NoiseMult;
  if (set.isDeload) R *= cfg.deloadNoiseMult;
  if (set.setupChanged) R *= cfg.setupChangedNoiseMult;
  return R;
}

/** Variance growth over time and a capped detraining allowance after long absences. */
export function advanceTime(state: ExerciseState, day: number, over?: Partial<EngineConfig>): ExerciseState {
  const c = cfgOf(over);
  if (state.lastDay === null || day <= state.lastDay) return state;
  const days = day - state.lastDay;
  let e = state.e;
  const beyond = days - c.absenceGraceDays;
  if (beyond > 0) {
    const decay = Math.min(c.absenceMaxDecay, c.absenceDecayPer28Days * (beyond / 28));
    e = e * (1 - decay);
  }
  return { ...state, e, P: state.P + (c.Q * days) / 7 };
}

export interface ObserveResult {
  state: ExerciseState;
  /** Implied e1RM normalised to a fresh set 1, if the set was used. */
  obs?: number;
  skipped?: 'warmup' | 'partial' | 'cluster' | 'no_load';
  gain?: number;
}

/**
 * Bayesian (scalar Kalman) update from one logged set.
 * Warm-ups, partials and non-leading drop/myo cluster entries never touch the estimate.
 */
export function observe(
  prior: ExerciseState,
  set: LoggedSet,
  ctx: { model: LoadModel; bodyweight: number },
  over?: Partial<EngineConfig>,
): ObserveResult {
  const c = cfgOf(over);
  if (set.type === 'warmup') return { state: prior, skipped: 'warmup' };
  if (set.partial) return { state: prior, skipped: 'partial' };
  if ((set.type === 'drop' || set.type === 'myo') && (set.clusterIndex ?? 0) > 0) {
    return { state: prior, skipped: 'cluster' };
  }
  const total = totalLoad(ctx.model, set.ext, ctx.bodyweight);
  if (total <= 0) return { state: prior, skipped: 'no_load' };

  const state = advanceTime(prior, set.day, over);
  const rirEff =
    set.rir === null ? (set.type === 'failure' ? 0 : c.rirAssumedWhenMissing) : Math.max(set.rir, 0);
  const obs = impliedE(total, set.reps, rirEff, state.k, state.rirBias) / Math.pow(1 - state.f, set.workingIndex - 1);

  if (state.nObs === 0) {
    return {
      state: { ...state, e: obs, P: c.P0, nObs: 1, lastDay: set.day },
      obs,
    };
  }
  const R = measurementNoise(set, (obs / total - 1) * state.k, c);
  const G = state.P / (state.P + R);
  const cap = state.P < c.matureP ? c.dropCapMature : c.dropCapImmature;
  const delta = Math.max(-cap * state.e, Math.min(c.riseCap * state.e, G * (obs - state.e)));
  return {
    state: { ...state, e: state.e + delta, P: (1 - G) * state.P, nObs: state.nObs + 1, lastDay: set.day },
    obs,
    gain: G,
  };
}

/** Deterministic rebuild of the state from a set log (the state is a disposable cache). */
export function replay(
  initial: ExerciseState,
  sets: LoggedSet[],
  ctx: { model: LoadModel; bodyweight: number },
  over?: Partial<EngineConfig>,
): ExerciseState {
  return [...sets]
    .sort((a, b) => a.seq - b.seq)
    .reduce((st, s) => observe(st, s, ctx, over).state, initial);
}

// ------------------------------------------------------------ learning f

export interface FatiguePair {
  /** implied e1RM of working set j and of j+1, same session, same load basis */
  prevObs: number;
  nextObs: number;
}

/**
 * Per-set fatigue fraction from consecutive working sets, shrunk toward the prior.
 * `obs` values must be raw implied e1RMs (not normalised for fatigue).
 */
export function learnFatigue(pairs: FatiguePair[], prior: number, over?: Partial<EngineConfig>): number {
  const c = cfgOf(over);
  if (pairs.length < c.fitMinPairs) return prior;
  const drops = pairs.map((p) => 1 - p.nextObs / p.prevObs).sort((a, b) => a - b);
  const mid = Math.floor(drops.length / 2);
  const median = drops.length % 2 ? drops[mid]! : (drops[mid - 1]! + drops[mid]!) / 2;
  const n = pairs.length;
  const shrunk = (n * median + c.fatiguePriorWeight * prior) / (n + c.fatiguePriorWeight);
  return Math.min(c.fMax, Math.max(c.fMin, shrunk));
}

// ------------------------------------------------------ RIR honesty drift

export interface HighRirSample {
  total: number;
  reps: number;
  rir: number;
}

/**
 * Sets logged at RIR >= 3 should agree with an anchor built from near-failure sets.
 * If they consistently imply a higher strength, the user probably over-reports reps in reserve.
 * Returns a bias in reps (negative = over-reports RIR), or 0 when evidence is thin.
 */
export function estimateRirBias(
  samples: HighRirSample[],
  anchorE: number,
  k: number,
  opts: { minSamples?: number; minRepsDiff?: number; cap?: number } = {},
): number {
  const minSamples = opts.minSamples ?? 6;
  const minReps = opts.minRepsDiff ?? 1;
  const cap = opts.cap ?? 2;
  if (samples.length < minSamples) return 0;
  // how many more reps in the tank the log implies than the anchor says (a rep threshold,
  // because the same RIR error is a different % of e1RM at different rep ranges)
  const reps = samples
    .map((s) => (k * (impliedE(s.total, s.reps, s.rir, k) - anchorE)) / s.total)
    .sort((a, b) => a - b);
  const medReps = reps[Math.floor(reps.length / 2)]!;
  if (Math.abs(medReps) < minReps) return 0;
  return Math.max(-cap, Math.min(cap, -medReps));
}
