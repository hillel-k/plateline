import { expandBlock, weeklyVolume, type CycleTarget, type VolumeSet } from '@plateline/engine';

/** Demo data. The cycle targets and weekly volume come from the real engine; the history is generated. */

export const BLOCK: CycleTarget[] = expandBlock({ loadingCycles: 3, deload: 'last', sets: 3, repMin: 12, repMax: 20, rir: 3, rirMode: 'wave' });
export const CURRENT_CYCLE = 2; // 1-based: week 2 of 4
export const effortOf = (rir: number) => 10 - rir;

type Role = 'primary' | 'secondary';
export interface PlanExercise { id: string; name: string; kind: 'band' | 'bodyweight'; sets: number; muscles: { muscle: string; role: Role }[] }
export interface PlanWorkout { id: string; day: string; name: string; status: 'done' | 'next' | 'upcoming'; minutes: number; exercises: PlanExercise[] }

const ex = (id: string, name: string, kind: 'band' | 'bodyweight', muscles: [string, Role][]): PlanExercise => ({
  id, name, kind, sets: 3, muscles: muscles.map(([muscle, role]) => ({ muscle, role })),
});

export const WEEK: PlanWorkout[] = [
  { id: 'legs', day: 'Mon', name: 'Legs', status: 'done', minutes: 42, exercises: [
    ex('squat', 'Squat', 'bodyweight', [['Quads', 'primary'], ['Glutes', 'primary'], ['Core', 'secondary']]),
    ex('split', 'Split squat', 'bodyweight', [['Quads', 'primary'], ['Glutes', 'primary']]),
    ex('rdl', 'Romanian deadlift', 'band', [['Hamstrings', 'primary'], ['Glutes', 'primary'], ['Back', 'secondary']]),
    ex('calf', 'Calf raise', 'bodyweight', [['Calves', 'primary']]),
  ] },
  { id: 'pull', day: 'Wed', name: 'Pull', status: 'done', minutes: 38, exercises: [
    ex('pulldown', 'Pulldown', 'band', [['Back', 'primary'], ['Biceps', 'secondary']]),
    ex('row', 'Row', 'band', [['Back', 'primary'], ['Biceps', 'secondary']]),
    ex('facepull', 'Face pull', 'band', [['Shoulders', 'primary'], ['Back', 'secondary']]),
    ex('curl', 'Biceps curl', 'band', [['Biceps', 'primary']]),
  ] },
  { id: 'push', day: 'Fri', name: 'Push', status: 'next', minutes: 40, exercises: [
    ex('chest', 'Chest press', 'band', [['Chest', 'primary'], ['Triceps', 'secondary'], ['Shoulders', 'secondary']]),
    ex('pushup', 'Push-up', 'bodyweight', [['Chest', 'primary'], ['Triceps', 'secondary'], ['Core', 'secondary']]),
    ex('lateral', 'Lateral raise', 'band', [['Shoulders', 'primary']]),
    ex('triceps', 'Triceps extension', 'band', [['Triceps', 'primary']]),
  ] },
  { id: 'full', day: 'Sun', name: 'Full body', status: 'upcoming', minutes: 45, exercises: [
    ex('squat2', 'Squat', 'bodyweight', [['Quads', 'primary'], ['Glutes', 'primary']]),
    ex('chest2', 'Chest press', 'band', [['Chest', 'primary'], ['Triceps', 'secondary']]),
    ex('row2', 'Row', 'band', [['Back', 'primary'], ['Biceps', 'secondary']]),
    ex('plank', 'Plank', 'bodyweight', [['Core', 'primary']]),
  ] },
];

/** Hard sets per muscle: done so far this week, and still planned. Uses the engine's counting rules. */
export function weekVolume() {
  const sets = (w: PlanWorkout): VolumeSet[] => w.exercises.flatMap((e) => Array.from({ length: e.sets }, () => ({ exerciseId: e.id, type: 'standard' as const })));
  const all = WEEK.flatMap((w) => w.exercises.map((e) => [e.id, e.muscles] as const));
  const musclesOf = (id: string) => all.find(([i]) => i === id)![1];
  const done = weeklyVolume(WEEK.filter((w) => w.status === 'done').flatMap(sets), musclesOf);
  const left = weeklyVolume(WEEK.filter((w) => w.status !== 'done').flatMap(sets), musclesOf);
  const muscles = [...new Set([...Object.keys(done), ...Object.keys(left)])];
  return muscles
    .map((m) => ({ muscle: m, done: done[m] ?? 0, planned: left[m] ?? 0 }))
    .sort((a, b) => b.done + b.planned - (a.done + a.planned));
}

// ---- generated strength history (demo) ---------------------------------------------------

const rnd = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
function series(weeks: number, weeklyGrowth: number, seed: number): number[] {
  const r = rnd(seed);
  return Array.from({ length: weeks }, (_, i) => {
    const deload = (i + 1) % 4 === 0 ? -0.025 : 0;
    return 100 * Math.pow(1 + weeklyGrowth, i) * (1 + deload + (r() - 0.5) * 0.02);
  });
}
export interface Lift { id: string; name: string; now: string; values: number[] | null; note?: string }
export const LIFTS: Lift[] = [
  { id: 'chest', name: 'Chest press', now: 'X-Heavy band × 12', values: series(12, 0.013, 3) },
  { id: 'pushup', name: 'Push-up', now: 'Bodyweight + 5 kg × 13', values: series(12, 0.009, 7) },
  { id: 'lateral', name: 'Lateral raise', now: 'Light band × 20', values: series(12, 0.004, 11) },
  { id: 'row', name: 'Row', now: 'Heavy band × 14', values: series(8, 0.011, 5) },
  { id: 'pulldown', name: 'Pulldown', now: 'First session today', values: null, note: 'Needs 3 sessions before a trend shows' },
];

export const RECENT = [
  { day: 'Wed', name: 'Pull', detail: '12 sets · 38 min' },
  { day: 'Mon', name: 'Legs', detail: '12 sets · 42 min' },
  { day: 'Sun', name: 'Full body', detail: '12 sets · 47 min' },
  { day: 'Fri', name: 'Push', detail: '12 sets · 40 min' },
];
