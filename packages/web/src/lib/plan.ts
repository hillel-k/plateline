import {
  alternatives, baselineFromMaxReps, estimateMinutes, nextProgression, restFor, expandBlock, generateProgram, gymFromSelection, resolveExercise, schedule, weekStartOf, SEED_BY_ID, startingState, weeklyVolume,
  type CycleTarget, type Exercise, type GeneratedProgram, type VolumeSet,
} from '@plateline/engine';
import { loggedSets } from './logged';
import type { DemoExercise } from './demo';
import type { Profile } from './profile';
import { addDays, dateLabel, isoDate } from './dates';
import { currentRound, trainingDays } from './round';

export const effortOf = (rir: number) => 10 - rir;

/** Group fine-grained muscles into the handful people think in. */
const GROUP: Record<string, string> = {
  lats: 'Back', upper_back: 'Back', lower_back: 'Back', front_delts: 'Shoulders', side_delts: 'Shoulders', rear_delts: 'Shoulders', abs: 'Core', obliques: 'Core', lower_traps: 'Back', serratus: 'Back',
};
const pretty = (m: string) => { const g = GROUP[m] ?? m.replace(/_/g, ' '); return g.charAt(0).toUpperCase() + g.slice(1); };

export interface PlanExercise { id: string; name: string; sets: number; repMin: number; repMax: number; kind: DemoExercise['kind']; muscles: { muscle: string; role: 'primary' | 'secondary' }[]; }
/** The compressed version of a workout for days with little time. */
export const SHORT_MINUTES = 15;
export interface PlanWorkout { id: string; /** yyyy-mm-dd */ date: string; day: string; today: boolean; name: string; status: 'done' | 'next' | 'upcoming'; /** the day it was due, when a missed day has moved it */ dueDate?: string; minutes: number; exercises: PlanExercise[]; short: { minutes: number; exercises: PlanExercise[] } }
/** A finished workout, for the calendar. */
export interface Session { date: string; name: string; sets?: number; minutes?: number }
/** How many weeks the calendar shows after the current one. */
export const WEEKS_AHEAD = 3;
export interface Plan {
  today: string;
  doneToday: boolean;
  /** finished workouts, newest first */
  sessions: Session[];
  /** every workout still to do, including later rounds, oldest first */
  scheduled: PlanWorkout[];
  posture: boolean;
  program: GeneratedProgram;
  workouts: PlanWorkout[];
  block: CycleTarget[];
  cycle: number;
  next: PlanWorkout | null;
  volume: { muscle: string; done: number; planned: number }[];
  exercisesFor: (workoutId: string, short?: boolean) => DemoExercise[];
  /** exercises that can replace this one with your equipment */
  alternativesFor: (exerciseId: string) => { id: string; name: string; note: string; detail: string }[];
  detailOf: (exerciseId: string) => ExerciseDetail | null;
  /** a ready-to-log exercise for `newId`, in the slot of `old` */
  swapDef: (old: DemoExercise, newId: string) => DemoExercise | null;
  /** the exercise this one replaced, if the user swapped it for good */
  originalOf: (exerciseId: string) => { id: string; name: string } | null;
  /** next harder feasible exercise in the same progressionGroup */
  nextOf: (exerciseId: string) => { id: string; name: string } | null;
}
export interface ExerciseDetail { id: string; name: string; primary: string[]; secondary: string[]; equipment: string; cue?: string; reps: string }

const kindOf = (ex: Exercise): DemoExercise['kind'] => (ex.loadSource === 'bodyweight' ? 'bodyweight' : ex.loadSource === 'loop_band' || ex.loadSource === 'assist_band' ? 'band' : 'weights');

const BASELINE_FOR: Record<string, string> = { push_up: 'pushup', bodyweight_squat: 'squat', pull_up: 'pullup' };

export function buildPlan(saved: Profile, today = isoDate()): Plan {
  let p = saved;
  const gym = gymFromSelection('home', 'Home', p.sel);
  const exp = p.exp ?? 'under_1y';
  const generated = generateProgram({ gym, days: p.days, experience: exp, maxReps: p.maxReps, known: Object.keys(p.states), posture: p.posture, maxMinutes: 40, restSeconds: p.settings.restSeconds });
  const feasible = (id: string) => { const e = SEED_BY_ID[id]; return !!e && resolveExercise(e, gym).feasible; };
  const program: GeneratedProgram = {
    ...generated,
    workouts: generated.workouts.map((w) => {
      const ids = new Set(w.exercises.map((x) => x.exerciseId));
      return {
        ...w,
        exercises: w.exercises.map((x) => {
          const to = p.swaps[x.exerciseId];
          if (!to || !feasible(to) || ids.has(to)) return x;
          const e = SEED_BY_ID[to]!;
          const [lo, hi] = e.repRange ?? [x.repMin, x.repMax];
          ids.add(to);
          return { ...x, exerciseId: to, name: e.name, repMin: lo, repMax: hi };
        }),
      };
    }),
  };
  const ids = program.workouts.map((w) => w.id);
  p = currentRound(p, ids, today);
  const baseRir = exp === 'new' ? 3 : 2;
  const block = expandBlock({ loadingCycles: 3, deload: 'last', sets: 3, repMin: 8, repMax: 15, rir: baseRir, rirMode: 'wave' });
  const cycle = (p.week % block.length) + 1;

  const days = trainingDays(p);
  const lastSession = days.at(-1) ?? null;
  const slots = schedule({ ids, completed: p.completed, lastSession, today, until: addDays(weekStartOf(today), 7 * (WEEKS_AHEAD + 1) - 1) });
  const firstUndone = program.workouts.find((w) => !p.completed.includes(w.id));
  const restOf = (id: string) => restFor(SEED_BY_ID[id]!, p.settings.restSeconds);
  const planEx = (e: { exerciseId: string; name: string; sets: number; repMin: number; repMax: number }): PlanExercise => ({
    id: e.exerciseId, name: e.name, sets: e.sets, repMin: e.repMin, repMax: e.repMax, kind: kindOf(SEED_BY_ID[e.exerciseId]!),
    muscles: SEED_BY_ID[e.exerciseId]!.muscles.map((m) => ({ muscle: m.muscle, role: m.role as 'primary' | 'secondary' })),
  });
  /** Two sets each; big lifts first, then whatever still fits in SHORT_MINUTES. Original order is kept. */
  const shortOf = (w: (typeof program.workouts)[number]) => {
    const ranked = w.exercises.map((x, i) => ({ x: { ...x, sets: Math.min(2, x.sets) }, i, c: SEED_BY_ID[x.exerciseId]!.mechanic === 'compound' ? 0 : 1 })).sort((a, b) => a.c - b.c || a.i - b.i);
    const chosen: typeof ranked = [];
    for (const r of ranked) {
      const t = [...chosen, r];
      if (chosen.length < 2 || estimateMinutes(t.map((q) => q.x.sets), t.map((q) => restOf(q.x.exerciseId))) <= SHORT_MINUTES) chosen.push(r);
    }
    return chosen.sort((a, b) => a.i - b.i).map((r) => r.x);
  };
  const planWorkout = (w: (typeof program.workouts)[number], date: string, status: PlanWorkout['status'], dueDate?: string): PlanWorkout => {
    const sx = shortOf(w);
    return {
      id: w.id,
      date,
      day: dateLabel(date),
      today: date === today,
      name: w.name,
      status,
      ...(dueDate ? { dueDate } : {}),
      minutes: estimateMinutes(w.exercises.map((e) => e.sets), w.exercises.map((e) => restOf(e.exerciseId))),
      exercises: w.exercises.map(planEx),
      short: { minutes: estimateMinutes(sx.map((e) => e.sets), sx.map((e) => restOf(e.exerciseId))), exercises: sx.map(planEx) },
    };
  };
  const byId = new Map(program.workouts.map((w) => [w.id, w]));
  const scheduled = slots.map((s) => planWorkout(byId.get(s.id)!, s.date, s.round === 0 && s.id === firstUndone?.id ? 'next' : 'upcoming', s.dueDate));
  const workouts = program.workouts.map((w) =>
    p.completed.includes(w.id)
      ? planWorkout(w, p.doneOn[w.id] ?? lastSession ?? today, 'done')
      : scheduled[slots.findIndex((s) => s.round === 0 && s.id === w.id)]!,
  );
  const logged: Session[] = p.recent.flatMap((r) => (r.date ? [{ date: r.date, name: r.name, sets: r.sets, minutes: r.minutes }] : []));
  // older days have dropped off the recent list but still show in the calendar
  const sessions = [...logged, ...days.filter((d) => !logged.some((s) => s.date === d)).map((date) => ({ date, name: 'Workout' }))]
    .sort((a, b) => b.date.localeCompare(a.date));

  const musclesOf = (id: string) => {
    const by = new Map<string, 'primary' | 'secondary'>();
    for (const m of SEED_BY_ID[id]!.muscles) {
      const g = pretty(m.muscle);
      if (by.get(g) !== 'primary') by.set(g, m.role);
    }
    return [...by.entries()].map(([muscle, role]) => ({ muscle, role }));
  };
  const sets = (w: (typeof program.workouts)[number]): VolumeSet[] => w.exercises.flatMap((e) => Array.from({ length: e.sets }, () => ({ exerciseId: e.exerciseId, type: 'standard' as const })));
  // done is what was logged: finishing early or skipping an exercise leaves those sets out
  const doneV = weeklyVolume(loggedSets(p).filter((s) => SEED_BY_ID[s.exerciseId]), musclesOf);
  const leftV = weeklyVolume(program.workouts.filter((w) => !p.completed.includes(w.id)).flatMap(sets), musclesOf);
  const volume = [...new Set([...Object.keys(doneV), ...Object.keys(leftV)])]
    .map((muscle) => ({ muscle, done: doneV[muscle] ?? 0, planned: leftV[muscle] ?? 0 }))
    .sort((a, b) => b.done + b.planned - (a.done + a.planned));

  const defOf = (ex: Exercise, g: { sets: number; repMin: number; repMax: number }): DemoExercise => {
    const r = resolveExercise(ex, gym);
    const bw = p.bodyweight; // body weight feeds any bwCoef exercise
    const total = r.model.bwCoef * bw + r.model.base;
    const baselineKey = BASELINE_FOR[ex.id];
    const reps = baselineKey ? p.maxReps[baselineKey] : null;
    const saved = p.states[ex.id];
    const start = saved ?? (reps && total > 0 ? baselineFromMaxReps(total, reps, exp) : null);
    const c = block[cycle - 1]!;
    return {
      id: ex.id,
      name: ex.name,
      muscles: ex.muscles.filter((m) => m.role === 'primary').map((m) => pretty(m.muscle)).join(' · '),
      sets: Math.min(c.sets, g.sets),
      target: { repMin: g.repMin, repMax: g.repMax, rir: c.rirBySet[0]! },
      isDeload: c.isDeload,
      ...(ex.trackLoad === false ? { trackLoad: false } : {}),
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
      rest: restFor(ex, p.settings.restSeconds),
    };
  };
  const exercisesFor = (workoutId: string, short = false): DemoExercise[] => {
    const w = program.workouts.find((x) => x.id === workoutId);
    return w ? (short ? shortOf(w) : w.exercises).map((g) => defOf(SEED_BY_ID[g.exerciseId]!, g)) : [];
  };

  const equipmentText = (ex: Exercise) => {
    const kind = ex.loadSource === 'bodyweight' ? 'Bodyweight' : ex.loadSource === 'loop_band' ? 'Band' : ex.loadSource === 'assist_band' ? 'Assist band' : ex.loadSource === 'dumbbells' ? 'Dumbbells' : ex.loadSource.replace(/_/g, ' ');
    const need = (ex.requires ?? []).map((q) => q.replace(/_/g, ' '));
    return [kind, ...need].join(' + ');
  };
  const detailOf = (id: string): ExerciseDetail | null => {
    const ex = SEED_BY_ID[id];
    if (!ex) return null;
    const names = (role: 'primary' | 'secondary') => [...new Set(ex.muscles.filter((m) => m.role === role).map((m) => m.muscle.replace(/_/g, ' ')))];
    const [lo, hi] = ex.repRange ?? [8, 15];
    return { id, name: ex.name, primary: names('primary'), secondary: names('secondary'), equipment: equipmentText(ex), cue: ex.cue, reps: `${lo} to ${hi} reps` };
  };
  const alternativesFor = (id: string) => {
    const ex = SEED_BY_ID[id];
    return ex ? alternatives(ex, gym).map((a) => ({ id: a.exercise.id, name: a.exercise.name, note: a.note, detail: equipmentText(a.exercise) })) : [];
  };
  const swapDef = (old: DemoExercise, newId: string): DemoExercise | null => {
    const ex = SEED_BY_ID[newId];
    if (!ex || !feasible(newId)) return null;
    const [lo, hi] = ex.repRange ?? [old.target.repMin, old.target.repMax];
    return defOf(ex, { sets: old.sets, repMin: lo, repMax: hi });
  };
  const originalOf = (id: string) => {
    const from = Object.keys(p.swaps).find((k) => p.swaps[k] === id);
    return from && SEED_BY_ID[from] ? { id: from, name: SEED_BY_ID[from]!.name } : null;
  };
  const nextOf = (id: string) => {
    const n = nextProgression(id, gym);
    return n ? { id: n.id, name: n.name } : null;
  };

  return { today, doneToday: days.includes(today), sessions, scheduled, posture: p.posture, program, workouts, block, cycle, next: workouts.find((w) => w.status === 'next') ?? null, volume, exercisesFor, alternativesFor, detailOf, swapDef, originalOf, nextOf };
}
