/** Strength–endurance model: %1RM(r) = 1 / (1 + r/k), r = reps to failure. */

const EPS = 1e-9;

/** Round to the nearest integer, halves go down (5.5 -> 5): conservative. */
export function roundHalfDown(x: number): number {
  return Math.ceil(x - 0.5 - EPS);
}

export const r2 = (x: number): number => Math.round(x * 100) / 100;

export function repsToFailure(e: number, total: number, k: number): number {
  return k * (e / total - 1);
}

/** Reps achievable at a given load while leaving `rir` in reserve. */
export function predictedReps(e: number, total: number, k: number, rir: number): number {
  return repsToFailure(e, total, k) - rir;
}

/** Implied e1RM from a logged set. `bias` is added to reps + RIR. */
export function impliedE(total: number, reps: number, rir: number, k: number, bias = 0): number {
  return total * (1 + (reps + rir + bias) / k);
}

/** Load that gives exactly `reps` at `rir` for strength estimate `e`. */
export function loadForReps(e: number, reps: number, rir: number, k: number): number {
  return e / (1 + (reps + rir) / k);
}

/** Effective strength available to working set j (1-based). */
export function fatigued(e: number, f: number, j: number): number {
  return e * Math.pow(1 - f, j - 1);
}

/** Rep-max estimate (e.g. 3RM, 10RM) derived from e and k. */
export function repMaxEstimate(e: number, k: number, r: number): number {
  return e / (1 + r / k);
}
