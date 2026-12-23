import type { Exercise } from './catalog';
import type { Experience } from './baseline';

/** YOUR DESIGN. How hard an exercise is to do with good form: 1 anyone, 2 some training, 3 well trained. */
export type Level = 1 | 2 | 3;

const LEVEL: Record<string, Level> = {
  push_up: 2, diamond_push_up: 2, close_grip_push_up: 2, pike_push_up: 2, feet_elevated_push_up: 3, archer_push_up: 3,
  elevated_pike_push_up: 3, negative_pull_up: 2, chin_up: 2, pull_up: 2, inverted_row: 2,
  cossack_squat: 2, rear_foot_split_squat: 2, skater_squat: 3, single_leg_rdl_bw: 2, db_single_leg_rdl: 2,
  sliding_leg_curl: 2, hanging_knee_raise: 2, hollow_body_hold: 2, rkc_plank: 2, back_squat: 2, deadlift: 2,
};
export const levelOf = (e: Pick<Exercise, 'id'>): Level => LEVEL[e.id] ?? 1;

/** Most reps in a row from setup; null or missing = not tested. */
export interface MaxReps { pushup?: number | null; squat?: number | null; pullup?: number | null }

const BY_EXPERIENCE: Record<Experience, Level> = { new: 1, under_1y: 2, '1_3y': 3, over_3y: 3 };
const PRESS = ['h_push', 'v_push', 'triceps'];

/**
 * The hardest level to program for this movement. A tested rep count beats the training history: someone who says
 * "under a year" but manages 3 push-ups should not be handed harder push-ups.
 */
export function levelCap(e: Pick<Exercise, 'pattern' | 'loadSource'>, experience: Experience, reps: MaxReps = {}): Level {
  const fallback = BY_EXPERIENCE[experience];
  if (e.loadSource !== 'bodyweight') return fallback;
  const by = (n: number | null | undefined, some: number, lots: number): Level => (n === null || n === undefined ? fallback : n >= lots ? 3 : n >= some ? 2 : 1);
  if (PRESS.includes(e.pattern)) return by(reps.pushup, 8, 25);
  if (e.pattern === 'v_pull') return by(reps.pullup, 2, 8);
  if (e.pattern === 'squat') return by(reps.squat, 20, 40);
  return fallback;
}
