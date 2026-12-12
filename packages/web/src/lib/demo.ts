import { bandLattice, newState, PRESETS, type ExerciseState, type LatticeEntry, type Target } from '@plateline/engine';

/** Example band set from the "Bands + bodyweight" preset (nominal kg-equivalents, editable in the real app). */
const bandParams = PRESETS.bands_starter!.items.find((i) => i.kind === 'loop_band')!.params as { bands: { id: string; label: string; kg: number }[] };
export const BANDS = bandParams.bands;
export const LADDER: LatticeEntry[] = bandLattice(BANDS, 2);

export interface DemoExercise {
  id: string;
  name: string;
  muscles: string;
  sets: number;
  target: Target;
  /** shown above the set list */
  lastTime: string;
  weightMatch: boolean;
  expandRepRange: boolean;
  /** Existing history. `null` = never done: the app asks for a calibration set. */
  start: ExerciseState | null;
  lattice: LatticeEntry[];
}

const seasoned = (e: number): ExerciseState => ({ ...newState(), e, nObs: 8, lastDay: -2, P: 0.0015 });

export const DEMO_WORKOUT = {
  name: 'Push A',
  gym: 'Home · bands',
  exercises: [
    {
      id: 'band_chest_press',
      name: 'Band chest press',
      muscles: 'Chest · front delts · triceps',
      sets: 3,
      target: { repMin: 12, repMax: 20, rir: 2 },
      lastTime: 'Last time: X-Heavy × 12, 12, 11',
      weightMatch: true,
      expandRepRange: true,
      start: seasoned(40),
      lattice: LADDER,
    },
    {
      id: 'band_lateral_raise',
      name: 'Band lateral raise',
      muscles: 'Side delts',
      sets: 3,
      target: { repMin: 15, repMax: 25, rir: 1 },
      lastTime: 'Last time: Light × 20, 17, 15',
      weightMatch: false,
      expandRepRange: false,
      start: seasoned(13),
      lattice: LADDER,
    },
    {
      id: 'band_pulldown',
      name: 'Band pulldown',
      muscles: 'Lats · biceps · upper back',
      sets: 3,
      target: { repMin: 10, repMax: 20, rir: 2 },
      lastTime: 'First time doing this one',
      weightMatch: true,
      expandRepRange: true,
      start: null,
      lattice: LADDER,
    },
  ] satisfies DemoExercise[],
};
