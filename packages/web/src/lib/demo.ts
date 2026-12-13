import type { ExerciseState, LatticeEntry, LoadModel, Target } from '@plateline/engine';

/** One exercise as the logging screen needs it. Built from the generated program in lib/plan.ts. */
export interface DemoExercise {
  id: string;
  name: string;
  muscles: string;
  sets: number;
  target: Target;
  /** shown under the name */
  lastTime: string;
  /** one short form cue */
  cue?: string;
  weightMatch: boolean;
  expandRepRange: boolean;
  /** Existing history. `null` = never done: the app asks for a calibration set. */
  start: ExerciseState | null;
  /** Prior used when `start` is null. */
  prior?: ExerciseState;
  lattice: LatticeEntry[];
  /** what the load is made of: drives wording */
  kind: 'band' | 'bodyweight' | 'weights';
  model: LoadModel;
  bodyweight: number;
  /** seconds of rest after each set of this exercise */
  rest: number;
  /** true during the block deload week */
  isDeload?: boolean;
  /** false for light posture/core drills tracked by reps & effort rather than kg */
  trackLoad?: boolean;
}
