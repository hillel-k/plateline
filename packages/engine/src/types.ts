export type SetType = 'standard' | 'warmup' | 'drop' | 'myo' | 'failure';

/**
 * total resistance = base + bwCoef * bodyweight + sign * ext
 * - machines / pre-stretched bands: base > 0
 * - push-ups, dips, pull-ups: bwCoef > 0
 * - assisted movements: sign = -1 and ext is the (positive) assistance magnitude
 */
export interface LoadModel {
  base: number;
  bwCoef: number;
  sign: 1 | -1;
}
export const PLAIN_LOAD: LoadModel = { base: 0, bwCoef: 0, sign: 1 };

export function totalLoad(model: LoadModel, ext: number, bodyweight: number): number {
  return model.base + model.bwCoef * bodyweight + model.sign * ext;
}

/** One loadable option. `ext` is the external load the user logs, in kg. */
export interface LatticeEntry {
  ext: number;
  label: string;
}

export interface Target {
  repMin: number;
  repMax: number;
  rir: number;
}

export interface ExerciseState {
  /** Strength estimate on a fresh set 1, in total-resistance kg. */
  e: number;
  /** Estimate variance. */
  P: number;
  k: number;
  f: number;
  /** Reps added to (reps + RIR). Negative = user over-reports reps in reserve. */
  rirBias: number;
  nObs: number;
  lastDay: number | null;
  /** Strength trend: log growth per day, with its variance and covariance with the level. */
  g: number;
  Pg: number;
  Peg: number;
  /** Variance of the fatigue estimate `f` (online learning). */
  fP: number;
  /** Today's readiness offset (log), its variance, and covariances with level and trend. Reset each session. */
  u: number;
  Pu: number;
  Pxu: number;
  Pgu: number;
  uDay: number | null;
  /** Previous observed set of the same session, for pairwise fatigue learning. */
  prev: { day: number; j: number; raw: number } | null;
}

export interface LoggedSet {
  /** Global order, for deterministic replay. */
  seq: number;
  /** Days since epoch (or any monotone day counter). */
  day: number;
  ext: number;
  reps: number;
  /** null = not logged. Failure sets with null are treated as 0. */
  rir: number | null;
  type: SetType;
  /** 1-based index among working sets of this exercise in this session. */
  workingIndex: number;
  isDeload?: boolean;
  setupChanged?: boolean;
  partial?: boolean;
  /** Drop / myo clusters share a groupId; only the first entry feeds the estimator. */
  groupId?: string;
  clusterIndex?: number;
}
