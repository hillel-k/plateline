import {
  baselineFromMaxReps, expandBlock, generateProgram, gymFromSelection, resolveExercise, SEED_BY_ID, startingState, weeklyVolume,
  type CycleTarget, type Exercise, type GeneratedProgram, type VolumeSet,
} from '@plateline/engine';
import type { DemoExercise } from './demo';
import type { Profile } from './profile';

export const effortOf = (rir: number) => 10 - rir;
const DAYS = ['Mon', 'Wed', 'Fri', 'Sat', 'Sun', 'Tue'];

/** Group fine-grained muscles into the handful people think in. */
const GROUP: Record<string, string> = {
  lats: 'Back', upper_back: 'Back', lower_back: 'Back', front_delts: 'Shoulders', side_delts: 'Shoulders', rear_delts: 'Shoulders', abs: 'Core', obliques: 'Core', lower_traps: 'Back', serratus: 'Back',
};
const pretty = (m: string) => { const g = GROUP[m] ?? m.replace(/_/g, ' '); return g.charAt(0).toUpperCase() + g.slice(1); };

export interface PlanExercise { id: string; name: string; sets: number; repMin: number; repMax: number; kind: DemoExercise['kind']; }
export interface PlanWorkout { id: string; day: string; name: string; status: 'done' | 'next' | 'upcoming'; minutes: number; exercises: PlanExercise[] }
export interface Plan {
  posture: boolean;
  program: GeneratedProgram;
  workouts: PlanWorkout[];
  block: CycleTarget[];
  cycle: number;
  next: PlanWorkout | null;
  volume: { muscle: string; done: number; planned: number }[];
  exercisesFor: (workoutId: string) => DemoExercise[];
}

const kindOf = (ex: Exercise): DemoExercise['kind'] => (ex.loadSource === 'bodyweight' ? 'bodyweight' : ex.loadSource === 'loop_band' || ex.loadSource === 'assist_band' ? 'band' : 'weights');

const BASELINE_FOR: Record<string, string> = { push_up: 'pushup', bodyweight_squat: 'squat', pull_up: 'pullup' };

export function buildPlan(p: Profile): Plan {
  const gym = gymFromSelection('home', 'Home', p.sel);
  const exp = p.exp ?? 'under_1y';
  const program = generateProgram({ gym, days: p.days, experience: exp, posture: p.posture });
  const baseRir = exp === 'new' ? 3 : 2;
  const block = expandBlock({ loadingCycles: 3, deload: 'last', sets: 3, repMin: 8, repMax: 15, rir: baseRir + 1, rirMode: 'wave' });
  const cycle = (p.week % block.length) + 1;

  const firstUndone = program.workouts.find((w) => !p.completed.includes(w.id));
  const workouts: PlanWorkout[] = program.workouts.map((w, i) => ({
    id: w.id,
    day: DAYS[i] ?? '',
    name: w.name,
    status: p.completed.includes(w.id) ? 'done' : w.id === firstUndone?.id ? 'next' : 'upcoming',
    minutes: Math.round(w.exercises.length * 8 + 6),
    exercises: w.exercises.map((e) => ({ id: e.exerciseId, name: e.name, sets: e.sets, repMin: e.repMin, repMax: e.repMax, kind: kindOf(SEED_BY_ID[e.exerciseId]!) })),
  }));

  const musclesOf = (id: string) => {
    const by = new Map<string, 'primary' | 'secondary'>();
    for (const m of SEED_BY_ID[id]!.muscles) {
      const g = pretty(m.muscle);
      if (by.get(g) !== 'primary') by.set(g, m.role);
    }
    return [...by.entries()].map(([muscle, role]) => ({ muscle, role }));
  };
  const sets = (w: (typeof program.workouts)[number]): VolumeSet[] => w.exercises.flatMap((e) => Array.from({ length: e.sets }, () => ({ exerciseId: e.exerciseId, type: 'standard' as const })));
  const doneV = weeklyVolume(program.workouts.filter((w) => p.completed.includes(w.id)).flatMap(sets), musclesOf);
  const leftV = weeklyVolume(program.workouts.filter((w) => !p.completed.includes(w.id)).flatMap(sets), musclesOf);
  const volume = [...new Set([...Object.keys(doneV), ...Object.keys(leftV)])]
    .map((muscle) => ({ muscle, done: doneV[muscle] ?? 0, planned: leftV[muscle] ?? 0 }))
    .sort((a, b) => b.done + b.planned - (a.done + a.planned));

  const exercisesFor = (workoutId: string): DemoExercise[] => {
    const w = program.workouts.find((x) => x.id === workoutId);
    if (!w) return [];
    return w.exercises.map((g) => {
      const ex = SEED_BY_ID[g.exerciseId]!;
      const r = resolveExercise(ex, gym);
      const bw = ex.loadSource === 'bodyweight' ? p.bodyweight : p.bodyweight; // body weight feeds any bwCoef exercise
      const total = r.model.bwCoef * bw + r.model.base;
      const baselineKey = BASELINE_FOR[ex.id];
      const reps = baselineKey ? p.maxReps[baselineKey] : null;
      const saved = p.states[ex.id];
      const start = saved ?? (reps && total > 0 ? baselineFromMaxReps(total, reps, exp) : null);
      return {
        id: ex.id,
        name: ex.name,
        muscles: ex.muscles.filter((m) => m.role === 'primary').map((m) => pretty(m.muscle)).join(' · '),
        sets: g.sets,
        target: { repMin: g.repMin, repMax: g.repMax, rir: block[cycle - 1]!.rirBySet[0]! },
        cue: p.cues ? ex.cue : undefined,
        lastTime: saved ? 'Targets follow your last session' : reps && start ? `From your baseline of ${reps} reps` : 'First time doing this one',
        weightMatch: true,
        expandRepRange: true,
        start,
        prior: startingState(exp),
        lattice: r.lattice,
        kind: kindOf(ex),
        model: r.model,
        bodyweight: bw,
      };
    });
  };

  return { posture: p.posture, program, workouts, block, cycle, next: workouts.find((w) => w.status === 'next') ?? null, volume, exercisesFor };
}
