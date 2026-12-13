import { addedLoadLattice, bandLattice, newState, PLAIN_LOAD, PRESETS, type ExerciseState, type LatticeEntry, type LoadModel, type Target } from '@plateline/engine';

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
  /** what the load is made of: drives wording */
  kind: 'band' | 'bodyweight';
  model: LoadModel;
  bodyweight: number;
}

const seasoned = (e: number): ExerciseState => ({ ...newState(), e, nObs: 8, lastDay: -2, P: 0.0015 });

export const DEMO_WORKOUT = {
  name: 'Push A',
  gym: 'Home',
  exercises: [
    {
      id: 'band_chest_press',
      name: 'Chest press',
      muscles: 'Chest · front delts · triceps',
      sets: 3,
      target: { repMin: 12, repMax: 20, rir: 2 },
      lastTime: 'Last time: X-Heavy × 12, 12, 11',
      weightMatch: true,
      expandRepRange: true,
      start: seasoned(40),
      lattice: LADDER,
      kind: 'band' as const,
      model: PLAIN_LOAD,
      bodyweight: 0,
    },
    {
      id: 'pushup',
      name: 'Push-up',
      muscles: 'Chest · triceps · core',
      sets: 3,
      target: { repMin: 10, repMax: 20, rir: 2 },
      lastTime: 'Last time: Bodyweight + 5 kg × 13, 12, 11',
      weightMatch: true,
      expandRepRange: true,
      start: seasoned(80),
      lattice: addedLoadLattice([2.5, 5, 10]),
      kind: 'bodyweight' as const,
      model: { base: 0, bwCoef: 0.64, sign: 1 },
      bodyweight: 75,
    },
    {
      id: 'band_lateral_raise',
      name: 'Lateral raise',
      muscles: 'Side delts',
      sets: 3,
      target: { repMin: 15, repMax: 25, rir: 1 },
      lastTime: 'Last time: Light × 20, 17, 15',
      weightMatch: false,
      expandRepRange: false,
      start: seasoned(13),
      lattice: LADDER,
      kind: 'band' as const,
      model: PLAIN_LOAD,
      bodyweight: 0,
    },
    {
      id: 'band_pulldown',
      name: 'Pulldown',
      muscles: 'Lats · biceps · upper back',
      sets: 3,
      target: { repMin: 10, repMax: 20, rir: 2 },
      lastTime: 'First time doing this one',
      weightMatch: true,
      expandRepRange: true,
      start: null,
      lattice: LADDER,
      kind: 'band' as const,
      model: PLAIN_LOAD,
      bodyweight: 0,
    },
  ] satisfies DemoExercise[],
};
