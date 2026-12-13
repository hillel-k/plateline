import type { DemoExercise } from './demo';
import type { ExerciseDetail } from './plan';

/** What the exercise sheet needs to show details and swap an exercise. */
export interface SwapApi {
  detail: (id: string) => ExerciseDetail | null;
  alternatives: (id: string) => { id: string; name: string; note: string; detail: string }[];
  original: (id: string) => { id: string; name: string } | null;
  make: (old: DemoExercise, newId: string) => DemoExercise | null;
  /** replace for good, in every workout */
  always: (oldId: string, newId: string) => void;
  /** undo a permanent swap */
  restore: (originalId: string) => void;
  /** next harder feasible exercise in the same progressionGroup, if any */
  nextOf?: (id: string) => { id: string; name: string } | null;
}
