import { availableExercises, resolveExercise, type Exercise, type Gym } from './catalog';
import { SEED_EXERCISES } from './exercises.seed';
import type { Experience } from './baseline';

/** YOUR DESIGN. A simple, deterministic first-program builder; every number is a tunable default. */

export interface GeneratedExercise {
  exerciseId: string;
  name: string;
  sets: number;
  repMin: number;
  repMax: number;
  /** Reps in reserve for the first loading week. */
  rir: number;
}
export interface GeneratedWorkout {
  id: string;
  name: string;
  kind: 'full' | 'upper' | 'lower' | 'push' | 'pull' | 'legs';
  exercises: GeneratedExercise[];
}
export interface GeneratedProgram {
  split: string;
  workouts: GeneratedWorkout[];
  /** Movement patterns the gym cannot train at all. */
  gaps: string[];
  note?: string;
  /** Hard sets per week by direction, for the balance line. */
  balance: { push: number; pull: number; posture: number };
}
export interface GenerateOptions {
  gym: Gym;
  days: number;
  experience?: Experience;
  exercises?: Exercise[];
  /** Add upper-back, scapular and back-extensor work and lean toward pulling. */
  posture?: boolean;
  /** Longest session you want, in minutes. Lowest-value accessories are dropped to fit. Default 40. */
  maxMinutes?: number;
  /** Rest between sets, seconds, used for the time estimate. Default 60. */
  restSeconds?: number;
}

const WORK_SECONDS = 40;
/** Rest after a set: heavy multi-joint lifts get half again as long as the base, isolation and small accessories the base. */
export const restFor = (e: Pick<Exercise, 'mechanic'>, base = 60): number => Math.round(base * (e.mechanic === 'compound' ? 1.5 : 1));
/** Rough session length: each set is about 40 s of work plus the rest, plus a short warm-up. */
export function estimateMinutes(sets: number[], restSeconds: number | number[] = 60): number {
  const total = sets.reduce((n, s, i) => n + s * (WORK_SECONDS + (Array.isArray(restSeconds) ? restSeconds[i] ?? 60 : restSeconds)) + 20, 0);
  return Math.round(total / 60 + 2);
}
/** Dropped first when a session runs long; everything else keeps its slot order. */
const DROP_FIRST = ['calf', 'core', 'biceps', 'chest_iso', 'lat_iso'];
const DROP_FIRST_POSTURE = ['calf', 'biceps', 'chest_iso', 'lat_iso', 'core'];
/** Europe PMC-backed pelvic-control priority when posture focus is on (anti-extension core & glute bridges). */
const APT_PREFERRED = new Set([
  'dead_bug', 'bird_dog', 'band_pallof_press', 'reverse_crunch',
  'banded_glute_bridge', 'glute_bridge', 'band_hip_thrust', 'db_hip_thrust', 'single_leg_glute_bridge', 'shoulder_elevated_hip_thrust',
]);

type Kind = GeneratedWorkout['kind'];
const SLOTS: Record<Kind, string[][]> = {
  full: [['squat'], ['h_push'], ['h_pull'], ['hinge', 'hip_extension'], ['v_pull', 'v_push'], ['core']],
  upper: [['h_push'], ['h_pull'], ['v_push'], ['v_pull'], ['side_delt', 'rear_delt'], ['biceps', 'triceps']],
  lower: [['squat'], ['hinge'], ['hip_extension', 'squat'], ['calf'], ['core']],
  push: [['h_push'], ['v_push'], ['side_delt'], ['triceps']],
  pull: [['v_pull'], ['h_pull'], ['rear_delt'], ['biceps']],
  legs: [['squat'], ['hinge'], ['hip_extension', 'squat'], ['calf']],
};
/** Extra slots when the posture emphasis is on. The first pattern rotates between sessions. */
const POSTURE_SLOTS: Record<Kind, string[][]> = {
  full: [['scap'], ['back_ext']],
  upper: [['scap'], ['back_ext']],
  lower: [['back_ext', 'scap']],
  push: [['scap']],
  pull: [['scap'], ['back_ext']],
  legs: [['back_ext']],
};
const PUSH = ['h_push', 'v_push', 'triceps'];
const PULL = ['h_pull', 'v_pull', 'rear_delt', 'biceps'];
const POSTURE_WORK = ['scap', 'back_ext', 'cuff'];
const NAMES: Record<Kind, string> = { full: 'Full body', upper: 'Upper', lower: 'Lower', push: 'Push', pull: 'Pull', legs: 'Legs' };
const CORE_PATTERNS: [string, string[]][] = [
  ['squatting', ['squat']], ['hinging', ['hinge', 'hip_extension']], ['pushing', ['h_push', 'v_push']], ['pulling', ['h_pull', 'v_pull']],
];

function splitFor(days: number): { label: string; kinds: Kind[] } {
  const d = Math.max(2, Math.min(6, Math.round(days)));
  switch (d) {
    case 2: return { label: 'Two full-body workouts', kinds: ['full', 'full'] };
    case 3: return { label: 'Three full-body workouts', kinds: ['full', 'full', 'full'] };
    case 4: return { label: 'Upper and lower, twice each', kinds: ['upper', 'lower', 'upper', 'lower'] };
    case 5: return { label: 'Push, pull, legs, then upper and lower', kinds: ['push', 'pull', 'legs', 'upper', 'lower'] };
    default: return { label: 'Push, pull, legs, twice each', kinds: ['push', 'pull', 'legs', 'push', 'pull', 'legs'] };
  }
}

/** Compound first, then loadable over bodyweight, then a stable alphabetical tiebreak. */
const rank = (e: Exercise) => (e.mechanic === 'compound' ? 0 : 2) + (e.loadSource === 'bodyweight' ? 1 : 0);

export function generateProgram(o: GenerateOptions): GeneratedProgram {
  const pool = availableExercises(o.gym, o.exercises ?? SEED_EXERCISES);
  const rir = o.experience === 'new' ? 3 : 2;
  const gaps = CORE_PATTERNS.filter(([, ps]) => !pool.some((e) => ps.includes(e.pattern))).map(([label]) => label);

  let { label, kinds } = splitFor(o.days);
  let note: string | undefined;
  // too little equipment for body-part splits: full-body sessions only
  const thin = pool.length < 14 || new Set(pool.map((e) => e.pattern)).size < 13;
  if (thin && kinds.some((k) => k !== 'full')) {
    kinds = Array.from({ length: Math.min(4, kinds.length) }, () => 'full' as Kind);
    label = `${kinds.length} full-body workouts`;
    note = 'With your current equipment, full-body workouts cover the most. Add equipment to unlock body-part splits.';
  }

  const byIdAll = new Map(pool.map((e) => [e.id, e]));
  const used = new Map<string, number>(); // exercise id -> times used this week
  const letter = new Map<Kind, number>();
  const workouts: GeneratedWorkout[] = kinds.map((kind, wi) => {
    const nth = (letter.get(kind) ?? 0) + 1;
    letter.set(kind, nth);
    const inWorkout = new Set<string>();
    const groups = new Set<string>();
    const exs: GeneratedExercise[] = [];
    const base = o.posture
      ? (kind === 'legs' ? [...SLOTS[kind], ['core']] : SLOTS[kind]).map((sl) =>
          sl.includes('side_delt') && sl.includes('rear_delt') ? ['rear_delt'] : sl.includes('biceps') && sl.includes('triceps') ? ['triceps'] : sl,
        )
      : SLOTS[kind];
    const rot = (sl: string[]) => (sl.length === 2 && nth % 2 === 0 ? [sl[1]!, sl[0]!] : sl);
    const slots = [...base, ...(o.posture ? POSTURE_SLOTS[kind].map(rot) : [])];
    for (const slot of slots) {
      const cands = pool
        .filter((e) => slot.includes(e.pattern) && !inWorkout.has(e.id) && !(e.progressionGroup && groups.has(e.progressionGroup)))
        .sort((a, b) =>
          (used.get(a.id) ?? 0) - (used.get(b.id) ?? 0) ||
          (o.posture ? (APT_PREFERRED.has(a.id) ? 0 : 1) - (APT_PREFERRED.has(b.id) ? 0 : 1) : 0) ||
          rank(a) - rank(b) ||
          a.name.localeCompare(b.name),
        );
      const pick = cands[0];
      if (!pick) continue;
      inWorkout.add(pick.id);
      if (pick.progressionGroup) groups.add(pick.progressionGroup);
      used.set(pick.id, (used.get(pick.id) ?? 0) + 1);
      const [lo, hi] = pick.repRange ?? (pick.mechanic === 'compound' ? [8, 15] : [12, 20]);
      // trials used 3 x 8 for back extension and 2 to 3 x 8-10 for scapular work
      const accessory = o.posture && ['rear_delt', 'scap', 'cuff'].includes(pick.pattern);
      exs.push({ exerciseId: pick.id, name: pick.name, sets: accessory ? 2 : 3, repMin: lo, repMax: hi, rir });
    }
    // trim to the time cap: drop minor accessories first, then from the end, never below 4 exercises
    const cap = o.maxMinutes ?? 40;
    const patOf = (x: GeneratedExercise) => pool.find((e) => e.id === x.exerciseId)?.pattern ?? '';
    const minutes = () => estimateMinutes(exs.map((x) => x.sets), exs.map((x) => restFor(byIdAll.get(x.exerciseId) ?? { mechanic: 'isolation' as const }, o.restSeconds)));
    while (exs.length > 4 && minutes() > cap) {
      let at = -1;
      for (const pat of o.posture ? DROP_FIRST_POSTURE : DROP_FIRST) { at = exs.map(patOf).lastIndexOf(pat); if (at >= 0) break; }
      if (at < 0) { // shave a set off a 3-set posture exercise before losing any exercise (trials used 2 to 3)
        const cut = exs.findIndex((x) => x.sets > 2 && POSTURE_WORK.includes(patOf(x)));
        if (cut >= 0) { exs[cut]!.sets = 2; continue; }
        at = exs.map(patOf).lastIndexOf('rear_delt');
      }
      if (at < 0) for (let i = exs.length - 1; i >= 0; i--) if (!POSTURE_WORK.includes(patOf(exs[i]!))) { at = i; break; } // keep the posture work
      exs.splice(at >= 0 ? at : exs.length - 1, 1);
    }
    const total = kinds.filter((k) => k === kind).length;
    return { id: `w${wi + 1}`, name: total > 1 ? `${NAMES[kind]} ${nth}` : NAMES[kind], kind, exercises: exs };
  });
  const balance = { push: 0, pull: 0, posture: 0 };
  const byId = new Map(pool.map((e) => [e.id, e]));
  for (const w of workouts) for (const x of w.exercises) {
    const pat = byId.get(x.exerciseId)?.pattern ?? '';
    if (PUSH.includes(pat)) balance.push += x.sets;
    else if (PULL.includes(pat)) balance.pull += x.sets;
    else if (POSTURE_WORK.includes(pat)) balance.posture += x.sets;
  }
  return { split: label, workouts, gaps, note, balance };
}

/** Sanity helper for the setup UI: does every generated exercise resolve in this gym? */
export function programIsFeasible(p: GeneratedProgram, gym: Gym, exercises: Exercise[] = SEED_EXERCISES): boolean {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  return p.workouts.every((w) => w.exercises.every((x) => { const e = byId.get(x.exerciseId); return !!e && resolveExercise(e, gym).feasible; }));
}
