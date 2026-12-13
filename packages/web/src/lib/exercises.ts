import { gymFromSelection, resolveExercise, SEED_EXERCISES, type Exercise } from '@plateline/engine';
import type { Profile } from './profile';

export const TYPES = ['Push', 'Pull', 'Legs', 'Core', 'Posture'] as const;
const TYPE_OF: Record<string, (typeof TYPES)[number]> = {
  h_push: 'Push', v_push: 'Push', side_delt: 'Push', triceps: 'Push', chest_iso: 'Push',
  h_pull: 'Pull', v_pull: 'Pull', rear_delt: 'Pull', biceps: 'Pull', lat_iso: 'Pull',
  squat: 'Legs', hinge: 'Legs', hamstring_curl: 'Legs', hip_extension: 'Legs', calf: 'Legs',
  core: 'Core', back_ext: 'Core',
  scap: 'Posture', cuff: 'Posture',
};

const SOURCE: Record<string, string> = {
  bodyweight: 'Bodyweight', loop_band: 'Bands', assist_band: 'Bands', dumbbells: 'Dumbbells', adjustable_dumbbells: 'Dumbbells',
  kettlebells: 'Kettlebell', barbell: 'Barbell', machine_stack: 'Machine', cable_stack: 'Cable',
};
const ACCESSORY: Record<string, string> = {
  bench: 'Bench', rack: 'Rack', door_anchor: 'Door anchor', pullup_bar: 'Pull-up bar', step_or_box: 'Step or box', sturdy_table: 'Sturdy table', suspension_trainer: 'Suspension trainer',
};
const GROUP: Record<string, string> = {
  lats: 'Back', upper_back: 'Back', lower_back: 'Back', lower_traps: 'Back', serratus: 'Back',
  front_delts: 'Shoulders', side_delts: 'Shoulders', rear_delts: 'Shoulders', rotator_cuff: 'Rotator cuff',
  abs: 'Core', obliques: 'Core',
};
export const groupOf = (m: string) => { const g = GROUP[m] ?? m.replace(/_/g, ' '); return g.charAt(0).toUpperCase() + g.slice(1); };
const label = (id: string) => SOURCE[id] ?? ACCESSORY[id] ?? id.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

export interface ExerciseItem {
  id: string;
  name: string;
  type: (typeof TYPES)[number];
  mechanic: 'compound' | 'isolation';
  /** equipment tags: the load source first, then anything it needs */
  equipment: string[];
  /** main muscle groups, then helpers */
  primary: string[];
  secondary: string[];
  muscles: { muscle: string; role: 'primary' | 'secondary' }[];
  reps: string;
  cue?: string;
  unilateral: boolean;
  /** can be done with the user's saved equipment */
  fits: boolean;
  /** what the user would still need */
  missing: string[];
}

const uniq = <T,>(a: T[]) => [...new Set(a)];

export function buildExerciseList(profile: Pick<Profile, 'sel'>): ExerciseItem[] {
  const gym = gymFromSelection('home', 'Home', profile.sel);
  return SEED_EXERCISES.map((ex: Exercise) => {
    const r = resolveExercise(ex, gym);
    const [lo, hi] = ex.repRange ?? [8, 15];
    return {
      id: ex.id,
      name: ex.name,
      type: TYPE_OF[ex.pattern] ?? 'Core',
      mechanic: ex.mechanic,
      equipment: uniq([label(ex.loadSource), ...(ex.requires ?? []).map(label)]),
      primary: uniq(ex.muscles.filter((m) => m.role === 'primary').map((m) => groupOf(m.muscle))),
      secondary: uniq(ex.muscles.filter((m) => m.role === 'secondary').map((m) => groupOf(m.muscle))).filter((g) => !ex.muscles.some((m) => m.role === 'primary' && groupOf(m.muscle) === g)),
      muscles: ex.muscles.map((m) => ({ muscle: m.muscle, role: m.role as 'primary' | 'secondary' })),
      reps: `${lo} to ${hi} reps`,
      cue: ex.cue,
      unilateral: !!ex.unilateral,
      fits: r.feasible,
      missing: r.missing.map(label),
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
}
