/**
 * Every numeric default of the engine. All are YOUR DESIGN (see docs/PLAN.md) and tunable.
 * Pass a partial override to any function that takes `cfg`.
 */
export interface EngineConfig {
  /** Epley-style curvature: %1RM(r) = 1 / (1 + r/k). Prior for every exercise. */
  k: number;
  /** Fraction of e1RM lost per additional working set. ~1 rep per set at 8 reps. */
  f: number;
  /** Variance of log-ish e1RM after the first observation (10% sd). */
  P0: number;
  /** Process noise per week (variance, ~2% sd/week). */
  Q: number;
  R0First: number;
  R0Later: number;
  rirAssumedWhenMissing: number;
  rirMissingNoiseMult: number;
  rirHighNoiseMult: number; // logged RIR >= 4
  rirVeryHighNoiseMult: number; // logged RIR >= 6
  highRep15NoiseMult: number; // predicted reps-to-failure > 15
  highRep20NoiseMult: number; // > 20
  deloadNoiseMult: number;
  setupChangedNoiseMult: number;
  dropCapImmature: number;
  dropCapMature: number;
  matureP: number;
  riseCap: number;
  /** Hard rep ceiling for any prescription. */
  maxReps: number;
  /** Expand Rep Range widening below / above the range. */
  expandDown: number;
  expandUp: number;
  absenceGraceDays: number;
  absenceDecayPer28Days: number;
  absenceMaxDecay: number;
  fatiguePriorWeight: number;
  fMin: number;
  fMax: number;
  fitMinPairs: number;
  /** Trend (local linear) model: prior sd of daily log growth, and its random-walk variance per day. */
  g0Var: number;
  qG: number;
  gMin: number;
  gMax: number;
  /** Share of the learned trend used when projecting to today (1 = full). */
  trendWeight: number;
  /** Online per-set fatigue learning: prior variance and observation variance of a pairwise estimate. */
  fVar0: number;
  fObsVar: number;
  /** Variance of day-to-day readiness (a session effect that does not persist). */
  dayVar: number;
  uMax: number;
  /** Volume weights (configurable convention, not a measurement). */
  primaryWeight: number;
  secondaryWeight: number;
  partialWeight: number;
}

export const DEFAULTS: EngineConfig = {
  k: 30,
  f: 0.025,
  P0: 0.01,
  Q: 0.0004,
  R0First: 0.0012,
  R0Later: 0.0036,
  rirAssumedWhenMissing: 2,
  rirMissingNoiseMult: 4,
  rirHighNoiseMult: 2.5,
  rirVeryHighNoiseMult: 4,
  highRep15NoiseMult: 1.5,
  highRep20NoiseMult: 2,
  deloadNoiseMult: 3,
  setupChangedNoiseMult: 3,
  dropCapImmature: 0.05,
  dropCapMature: 0.03,
  matureP: 0.001,
  riseCap: 0.08,
  maxReps: 25,
  expandDown: 2,
  expandUp: 4,
  absenceGraceDays: 28,
  absenceDecayPer28Days: 0.03,
  absenceMaxDecay: 0.1,
  fatiguePriorWeight: 10,
  fMin: 0,
  fMax: 0.08,
  fitMinPairs: 8,
  g0Var: 0.008 * 0.008,
  qG: 0.0008 * 0.0008,
  gMin: -0.005,
  gMax: 0.012,
  trendWeight: 1,
  fVar0: 0.015 * 0.015,
  fObsVar: 0.0009,
  dayVar: 0.0008,
  uMax: 0.15,
  primaryWeight: 1,
  secondaryWeight: 0.5,
  partialWeight: 0.5,
};

export function cfgOf(over?: Partial<EngineConfig>): EngineConfig {
  return over ? { ...DEFAULTS, ...over } : DEFAULTS;
}
