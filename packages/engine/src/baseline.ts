import { newState, observe } from './estimator';
import { PLAIN_LOAD, type ExerciseState } from './types';

/** How long the user has trained consistently. YOUR DESIGN; the priors below are tunable guesses, not published numbers. */
export type Experience = 'new' | 'under_1y' | '1_3y' | 'over_3y';

/**
 * Prior for the daily log-growth of strength, per experience level. Beginners are expected to gain faster.
 * Roughly 1.2% / 0.5% / 0.2% / 0.05% per training session at three sessions a week. The estimator learns the
 * real trend from logged sets, so these only shape the first weeks.
 */
export const EXPERIENCE_TREND: Record<Experience, number> = {
  new: 0.0028,
  under_1y: 0.0012,
  '1_3y': 0.0005,
  over_3y: 0.0001,
};

/** An empty exercise state whose trend prior reflects how experienced the user is. */
export function startingState(experience: Experience): ExerciseState {
  return { ...newState(), g: EXPERIENCE_TREND[experience] };
}

/**
 * Seed a state from "most reps I can do in a row". People stop short of true failure, so the set is
 * treated as one rep in reserve. `total` is the load actually moved (for push-ups, about 0.64 x body weight).
 */
export function baselineFromMaxReps(total: number, maxReps: number, experience: Experience = 'under_1y'): ExerciseState {
  const reps = Math.max(1, Math.round(maxReps));
  const s = observe(
    startingState(experience),
    { seq: 0, day: 0, ext: total, reps, rir: 1, type: 'standard', workingIndex: 1 },
    { model: PLAIN_LOAD, bodyweight: 0 },
  );
  return s.state;
}
