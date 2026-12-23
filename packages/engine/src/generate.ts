import { availableExercises, resolveExercise, type Exercise, type Gym } from './catalog';
import { SEED_EXERCISES } from './exercises.seed';
import type { Experience } from './baseline';
import { levelCap, levelOf, type MaxReps } from './level';
import { weeklyVolume } from './volume';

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
  /** Tested reps from setup: decides how hard a bodyweight variation may be. */
  maxReps?: MaxReps;
  /** Exercise ids the user has already done: never taken away for being too hard. */
  known?: string[];
  exercises?: Exercise[];
  /** Add upper-back, scapular, rotator-cuff, glute and anti-extension core work and balance pulling. */
  posture?: boolean;
  /** Longest session you want, in minutes. Lowest-value accessories are trimmed to fit. Default 40. */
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

/**
 * Weekly hard-set range per muscle, counted fractionally (a primary muscle gets 1 set, a secondary 0.5),
 * the counting method that best predicted growth in Pelland 2026 (PMID 41343037). Growth rises with weekly
 * sets, with diminishing returns (Schoenfeld 2017 PMID 27433992; Pelland 2026). The floors are our reading
 * for a home trainee on a 40-minute cap; the ceiling of 20 stops the generator piling sets onto one muscle,
 * since moderate and high volumes were not clearly different for most muscles (Baz-Valle 2022 PMID 35291645).
 * Floors are best effort: the session time cap wins.
 */
export interface MuscleTarget { min: number; max: number }
export const MUSCLE_TARGETS: Record<string, MuscleTarget> = {
  chest: { min: 8, max: 20 }, lats: { min: 8, max: 20 }, upper_back: { min: 8, max: 20 },
  quads: { min: 8, max: 20 }, glutes: { min: 8, max: 20 }, hamstrings: { min: 6, max: 20 },
  side_delts: { min: 6, max: 20 }, rear_delts: { min: 6, max: 20 }, biceps: { min: 6, max: 20 }, triceps: { min: 6, max: 20 },
  calves: { min: 4, max: 16 }, abs: { min: 4, max: 16 },
};
/** Most sets one exercise gets in a session (the app's block also caps at 3). */
const MAX_SETS = 3;
/** Most exercises in one session: past this, set-up and switching eat the time. */
const MAX_EXERCISES = 8;

/** Dropped first when a session runs long; everything else keeps its slot order. */
const DROP_FIRST = ['calf', 'core', 'biceps', 'chest_iso', 'lat_iso'];
const DROP_FIRST_POSTURE = ['calf', 'chest_iso', 'lat_iso', 'biceps', 'core'];
const TRIM_SETS_FIRST_POSTURE = ['v_push', 'core', 'calf', 'biceps', 'triceps', 'side_delt', 'rear_delt', 'scap', 'cuff', 'back_ext'];

/** Evidence-backed priority when posture focus is on (kyphosis, rounded shoulders, UCS, APT). */
const POSTURE_PREFERRED = new Set([
  // Anti-extension deep core & glutes (APT)
  'dead_bug', 'rkc_plank', 'hollow_body_hold', 'bird_dog', 'band_pallof_press', 'reverse_crunch',
  'banded_glute_bridge', 'glute_bridge', 'band_hip_thrust', 'db_hip_thrust', 'single_leg_glute_bridge', 'shoulder_elevated_hip_thrust',
  // Thoracic extensors, lower/mid traps, serratus, external rotators, chest-supported pulls (kyphosis / UCS / shoulders)
  'prone_cobra', 'reverse_snow_angel', 'prone_y_raise', 'db_incline_y_raise', 'band_y_raise',
  'db_side_lying_external_rotation', 'band_external_rotation', 'band_face_pull', 'suspension_face_pull',
  'db_chest_supported_row', 'db_floor_press',
]);

/** Movements that either bias hip flexors / lumbar hyperextension or internal-rotation pressing when better options exist. */
const POSTURE_DEPRIORITIZED = new Set([
  'hanging_knee_raise', 'superman', 'back_extension_floor', 'band_good_morning', 'db_good_morning',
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

/** Extra slots when posture emphasis is on. Rotated between sessions so scap, back_ext, and cuff all train. */
const POSTURE_SLOTS: Record<Kind, string[][]> = {
  full: [['scap'], ['back_ext', 'cuff']],
  upper: [['scap', 'cuff']],
  lower: [['back_ext']],
  push: [['cuff', 'scap']],
  pull: [['scap', 'cuff'], ['back_ext']],
  legs: [['back_ext']],
};

/** Sessions a week per posture pattern: SHEAF and the scapular trials ran 3 sessions a week (docs/PROTOCOLS.md). */
const POSTURE_SESSIONS_PER_WEEK = 3;

const PUSH = ['h_push', 'v_push', 'triceps'];
const PULL = ['h_pull', 'v_pull', 'rear_delt', 'biceps'];
const POSTURE_WORK = ['scap', 'back_ext', 'cuff'];
const NAMES: Record<Kind, string> = { full: 'Full body', upper: 'Upper', lower: 'Lower', push: 'Push', pull: 'Pull', legs: 'Legs' };
const CORE_PATTERNS: [string, string[]][] = [
  ['squatting', ['squat']], ['hinging', ['hinge', 'hip_extension', 'hamstring_curl']], ['pushing', ['h_push', 'v_push']], ['pulling', ['h_pull', 'v_pull']],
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

/**
 * Within a compound-first ordering: free weights and cables first. For ordinary lifts bodyweight beats bands (a band is a weaker,
 * less precisely rated load). For posture work (face pulls, external rotations, Y-raises, banded glute work) bands win, because
 * they give the light, controllable load those moves need and have no bodyweight equivalent.
 */
const isBand = (e: Exercise) => e.loadSource === 'loop_band' || e.loadSource === 'assist_band';
const loadTier = (e: Exercise) => {
  if (isBand(e)) return POSTURE_PREFERRED.has(e.id) ? 0 : 2;
  return e.loadSource === 'bodyweight' ? 1 : 0;
};
const rank = (e: Exercise) => (e.mechanic === 'compound' ? 0 : 3) + loadTier(e);

/** Long-muscle-length / joint-friendly bias for arm slots (Maeo 2023 overhead triceps, Kassiano 2025 incline curl). */
const slotBias = (slot: string[], e: Exercise): number => {
  if (slot.includes('triceps')) {
    if (e.id.includes('overhead')) return 0;
    if (e.mechanic === 'isolation') return 1;
    return 2; // compound push-up triceps variants go after true elbow extensions
  }
  if (slot.includes('biceps') && e.id === 'db_incline_curl') return 0;
  // the hinge slot is the hamstring slot: good mornings load the lower back first, so they go last
  if (e.pattern === 'hinge' && !e.muscles.some((m) => m.muscle === 'hamstrings' && m.role === 'primary')) return 2;
  return 1;
};

/** Loads the target muscle hard at long length; a tiebreak only, per the lengthened-position evidence (Maeo 2023 PMID 35819335; Wolf 2025 PMID 39959841). */
const stretchTier = (e: Exercise) => (e.stretch ? 0 : 1);

const postureTier = (e: Exercise) =>
  POSTURE_PREFERRED.has(e.id) ? 0 : POSTURE_DEPRIORITIZED.has(e.id) ? 2 : 1;

export function generateProgram(o: GenerateOptions): GeneratedProgram {
  const all = availableExercises(o.gym, o.exercises ?? SEED_EXERCISES);
  const experience = o.experience ?? 'under_1y';
  const known = new Set(o.known ?? []);
  const fits = (e: Exercise) => known.has(e.id) || levelOf(e) <= levelCap(e, experience, o.maxReps);
  // a movement with nothing easy enough keeps its easiest options rather than disappearing
  const easiest = new Map<string, number>();
  for (const e of all) easiest.set(e.pattern, Math.min(easiest.get(e.pattern) ?? 3, levelOf(e)));
  const pool = all.filter((e) => fits(e) || (!all.some((x) => x.pattern === e.pattern && fits(x)) && levelOf(e) === easiest.get(e.pattern)));
  // where a harder bodyweight version was held back, repeat an easier one rather than swap in a band
  const held = new Set(all.filter((e) => e.loadSource === 'bodyweight' && !pool.includes(e)).map((e) => e.pattern));
  const bandStandIn = (e: Exercise) => (held.has(e.pattern) && isBand(e) && e.mechanic === 'compound' && !(o.posture && POSTURE_PREFERRED.has(e.id)) ? 1 : 0);
  /** Prefer the standard version of a movement for this person over an easier or showier one. */
  const levelGap = (e: Exercise) => Math.abs(levelOf(e) - Math.min(levelCap(e, experience, o.maxReps), 2));
  const rir = o.experience === 'new' ? 3 : 2;
  const gaps = CORE_PATTERNS.filter(([, ps]) => !pool.some((e) => ps.includes(e.pattern))).map(([label]) => label);

  let { label, kinds } = splitFor(o.days);
  let note: string | undefined;
  // too little equipment for body-part splits: full-body sessions only
  // judged on the equipment, not the level filter: a beginner keeps the same split
  const thin = all.length < 14 || new Set(all.map((e) => e.pattern)).size < 13;
  if (thin && kinds.some((k) => k !== 'full')) {
    kinds = Array.from({ length: Math.min(4, kinds.length) }, () => 'full' as Kind);
    label = `${kinds.length} full-body workouts`;
    note = 'With your current equipment, full-body workouts cover the most. Add equipment to unlock body-part splits.';
  }

  const byIdAll = new Map(pool.map((e) => [e.id, e]));
  const used = new Map<string, number>(); // exercise id -> times used this week
  const letter = new Map<Kind, number>();
  const hasVPull = pool.some((e) => e.pattern === 'v_pull');
  /** Sessions this week that already hold each posture pattern. */
  const postureDays = new Map<string, number>();

  const workouts: GeneratedWorkout[] = kinds.map((kind, wi) => {
    const nth = (letter.get(kind) ?? 0) + 1;
    letter.set(kind, nth);
    const inWorkout = new Set<string>();
    const groups = new Set<string>();
    const exs: GeneratedExercise[] = [];

    const buildBaseSlots = (): string[][] => {
      if (!o.posture) return SLOTS[kind];
      if (kind === 'full') {
        const postSlot = nth % 3 === 1 ? ['hinge'] : nth % 3 === 2 ? ['hip_extension'] : ['hamstring_curl', 'hinge'];
        const upperPush = nth % 3 === 2 ? ['v_push'] : ['h_push'];
        const upperPull = nth % 3 === 2 && hasVPull ? ['v_pull'] : ['h_pull'];
        return [['squat'], upperPush, upperPull, postSlot, ['core']];
      }
      if (kind === 'upper') {
        return [
          ['h_push'],
          ['h_pull'],
          ['v_push'],
          hasVPull ? ['v_pull'] : ['h_pull'],
          nth % 2 === 1 ? ['rear_delt', 'side_delt'] : ['side_delt', 'rear_delt'],
          nth % 2 === 1 ? ['biceps', 'triceps'] : ['triceps', 'biceps'],
        ];
      }
      if (kind === 'lower') {
        return [
          ['squat'],
          nth % 2 === 1 ? ['hinge'] : ['hamstring_curl', 'hinge'],
          nth % 2 === 1 ? ['hip_extension', 'squat'] : ['squat', 'hip_extension'],
          ['calf'],
          ['core'],
        ];
      }
      if (kind === 'legs') {
        return [
          ['squat'],
          nth % 2 === 1 ? ['hinge'] : ['hamstring_curl', 'hinge'],
          ['hip_extension', 'squat'],
          ['calf'],
          ['core'],
        ];
      }
      if (kind === 'pull') {
        return [hasVPull ? ['v_pull'] : ['h_pull'], ['h_pull'], ['rear_delt'], ['biceps']];
      }
      return SLOTS[kind];
    };

    const rot = (sl: string[]) => (sl.length === 2 && nth % 2 === 0 ? [sl[1]!, sl[0]!] : sl);
    // the trials trained back extension and shoulder-blade work about 3 times a week; a 6-day week would
    // otherwise repeat back extension 4 times, so a posture pattern already in 3 sessions is skipped
    const postureExtra = o.posture
      ? POSTURE_SLOTS[kind]
        .map((sl) => (kind === 'full' ? (nth === 2 ? rot(sl) : sl) : rot(sl)))
        .map((sl) => sl.filter((pat) => (postureDays.get(pat) ?? 0) < POSTURE_SESSIONS_PER_WEEK))
        .filter((sl) => sl.length > 0)
      : [];
    const slots = [...buildBaseSlots(), ...postureExtra];

    for (const slot of slots) {
      const cands = pool
        .filter((e) => slot.includes(e.pattern) && !inWorkout.has(e.id) && !(e.progressionGroup && groups.has(e.progressionGroup)))
        .sort((a, b) =>
          slot.indexOf(a.pattern) - slot.indexOf(b.pattern) ||
          bandStandIn(a) - bandStandIn(b) ||
          (used.get(a.id) ?? 0) - (used.get(b.id) ?? 0) ||
          (o.posture ? postureTier(a) - postureTier(b) : 0) ||
          slotBias(slot, a) - slotBias(slot, b) ||
          rank(a) - rank(b) ||
          levelGap(a) - levelGap(b) ||
          stretchTier(a) - stretchTier(b) ||
          a.name.localeCompare(b.name),
        );
      const pick = cands[0];
      if (!pick) continue;
      inWorkout.add(pick.id);
      if (pick.progressionGroup) groups.add(pick.progressionGroup);
      used.set(pick.id, (used.get(pick.id) ?? 0) + 1);
      if (POSTURE_WORK.includes(pick.pattern)) postureDays.set(pick.pattern, (postureDays.get(pick.pattern) ?? 0) + 1);
      const [lo, hi] = pick.repRange ?? (pick.mechanic === 'compound' ? [8, 15] : [12, 20]);
      // trials used 3 x 8 for back extension and 2 to 3 x 8-10 for scapular / cuff work
      const accessory = o.posture && (['rear_delt', 'scap', 'cuff'].includes(pick.pattern) || (kind === 'full' && ['h_push', 'v_push', 'core'].includes(pick.pattern)));
      const upperSideAcc = o.posture && kind === 'upper' && ['v_push', 'side_delt', 'biceps', 'triceps'].includes(pick.pattern);
      exs.push({ exerciseId: pick.id, name: pick.name, sets: accessory || upperSideAcc ? 2 : 3, repMin: lo, repMax: hi, rir });
    }

    // trim to the time cap: shave 3 -> 2 sets on accessories first when posture is on so core/hinge/pulls survive
    const cap = o.maxMinutes ?? 40;
    const patOf = (x: GeneratedExercise) => pool.find((e) => e.id === x.exerciseId)?.pattern ?? '';
    const minutes = () => estimateMinutes(exs.map((x) => x.sets), exs.map((x) => restFor(byIdAll.get(x.exerciseId) ?? { mechanic: 'isolation' as const }, o.restSeconds)));
    while (exs.length > 4 && minutes() > cap) {
      if (o.posture) {
        let cut = -1;
        for (const pat of TRIM_SETS_FIRST_POSTURE) {
          cut = exs.findIndex((x) => x.sets > 2 && patOf(x) === pat);
          if (cut >= 0) break;
        }
        if (cut >= 0) {
          exs[cut]!.sets = 2;
          continue;
        }
      }
      let at = -1;
      for (const pat of o.posture ? DROP_FIRST_POSTURE : DROP_FIRST) { at = exs.map(patOf).lastIndexOf(pat); if (at >= 0) break; }
      if (at < 0) {
        const cut = exs.findIndex((x) => x.sets > 2 && POSTURE_WORK.includes(patOf(x)));
        if (cut >= 0) { exs[cut]!.sets = 2; continue; }
        at = exs.map(patOf).lastIndexOf('rear_delt');
      }
      if (at < 0) for (let i = exs.length - 1; i >= 0; i--) if (!POSTURE_WORK.includes(patOf(exs[i]!))) { at = i; break; }
      exs.splice(at >= 0 ? at : exs.length - 1, 1);
    }
    const total = kinds.filter((k) => k === kind).length;
    return { id: `w${wi + 1}`, name: total > 1 ? `${NAMES[kind]} ${nth}` : NAMES[kind], kind, exercises: exs };
  });

  fillWeeklyVolume(workouts, pool, { ...o, rir });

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

/** Muscles each kind of day may add work for (a push day never gains a row). */
const UPPER = ['chest', 'front_delts', 'side_delts', 'rear_delts', 'triceps', 'biceps', 'lats', 'upper_back', 'lower_traps', 'serratus', 'rotator_cuff'];
const LOWER = ['quads', 'glutes', 'hamstrings', 'calves', 'abs', 'obliques', 'lower_back', 'adductors'];
const DAY_MUSCLES: Record<Kind, string[]> = {
  full: [...UPPER, ...LOWER],
  upper: UPPER,
  lower: LOWER,
  push: ['chest', 'front_delts', 'side_delts', 'triceps', 'serratus', 'rotator_cuff'],
  pull: ['lats', 'upper_back', 'rear_delts', 'biceps', 'lower_traps', 'rotator_cuff'],
  legs: LOWER,
};

/** Weekly hard sets per muscle for a set of workouts (primary 1, secondary 0.5). */
export function programVolume(workouts: GeneratedWorkout[], exercises: Exercise[] = SEED_EXERCISES): Record<string, number> {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const sets = workouts.flatMap((w) => w.exercises.flatMap((x) => Array.from({ length: x.sets }, () => ({ exerciseId: x.exerciseId, type: 'standard' as const }))));
  return weeklyVolume(sets, (id) => byId.get(id)?.muscles ?? []);
}

/**
 * Second pass over the slot-built week. Muscles under their weekly floor get sets, first by
 * raising an exercise already in the plan from 2 to 3 sets, then by adding one accessory on the
 * day with the most time left. A move is only taken if every session stays under the time cap
 * and no muscle is pushed over its ceiling. Deterministic: ties break by name.
 */
function fillWeeklyVolume(workouts: GeneratedWorkout[], pool: Exercise[], o: GenerateOptions & { rir: number }): void {
  const cap = o.maxMinutes ?? 40;
  const targets = MUSCLE_TARGETS;
  const byId = new Map(pool.map((e) => [e.id, e]));
  const minutesOf = (w: GeneratedWorkout) =>
    estimateMinutes(w.exercises.map((x) => x.sets), w.exercises.map((x) => restFor(byId.get(x.exerciseId) ?? { mechanic: 'isolation' }, o.restSeconds)));
  const trainable = new Set(pool.flatMap((e) => e.muscles.filter((m) => m.role === 'primary').map((m) => m.muscle)));
  const weightOf = (e: Exercise, muscle: string) => {
    const m = e.muscles.find((x) => x.muscle === muscle);
    return m ? (m.weight ?? (m.role === 'primary' ? 1 : 0.5)) : 0;
  };
  /** Would `n` more sets of `e` push any muscle past its ceiling? */
  const overshoots = (e: Exercise, vol: Record<string, number>, n = 1, slack = 0) =>
    e.muscles.some((m) => targets[m.muscle] && (vol[m.muscle] ?? 0) + n * weightOf(e, m.muscle) > targets[m.muscle]!.max + slack);
  // the ceiling is soft for a muscle under its floor (a squat for the quads may lift the glutes a little past 20);
  // the trim pass below then takes the excess off isolation work where it can
  const SLACK = 2;
  /**
   * In posture mode the posture drills keep the trial dose the slots gave them (about 3 x 8, 3 times a week):
   * they never give sets away and are never trimmed, and the fill pass never adds more of them.
   */
  const locked = (e: Exercise) => !!o.posture && POSTURE_WORK.includes(e.pattern);
  const usedCount = (id: string) => workouts.reduce((n, w) => n + w.exercises.filter((x) => x.exerciseId === id).length, 0);

  /** One more set for `muscle` in workout `w`: raise an exercise already there, else add an accessory. */
  const tryIn = (w: GeneratedWorkout, muscle: string, vol: Record<string, number>): boolean => {
    const bumps = w.exercises
      .map((x) => ({ x, e: byId.get(x.exerciseId)! }))
      .filter(({ x, e }) => e && !locked(e) && x.sets < MAX_SETS && weightOf(e, muscle) >= 1 && !overshoots(e, vol, 1, SLACK))
      .sort((a, b) => (a.e.mechanic === 'isolation' ? 0 : 1) - (b.e.mechanic === 'isolation' ? 0 : 1) || a.e.name.localeCompare(b.e.name));
    for (const { x } of bumps) {
      x.sets++;
      if (minutesOf(w) <= cap) return true;
      x.sets--;
    }
    const allowed = DAY_MUSCLES[w.kind];
    if (!allowed.includes(muscle) || w.exercises.length >= MAX_EXERCISES) return false;
    const inW = new Set(w.exercises.map((x) => x.exerciseId));
    const groups = new Set(w.exercises.map((x) => byId.get(x.exerciseId)?.progressionGroup).filter(Boolean));
    const patterns = new Set(w.exercises.map((x) => byId.get(x.exerciseId)?.pattern));
    const cands = pool
      // no second version of an isolation movement already in the session
      .filter((e) => weightOf(e, muscle) >= 1 && !locked(e) && !inW.has(e.id) && !(e.mechanic === 'isolation' && patterns.has(e.pattern)) && !(e.progressionGroup && groups.has(e.progressionGroup)) && !overshoots(e, vol, 2, SLACK))
      .filter((e) => e.muscles.every((m) => m.role !== 'primary' || allowed.includes(m.muscle)))
      .sort((a, b) =>
        usedCount(a.id) - usedCount(b.id) ||
        (o.posture ? postureTier(a) - postureTier(b) : 0) ||
        // isolation first: less systemic fatigue and joint cost for a top-up
        (a.mechanic === 'isolation' ? 0 : 1) - (b.mechanic === 'isolation' ? 0 : 1) ||
        stretchTier(a) - stretchTier(b) ||
        loadTier(a) - loadTier(b) ||
        a.name.localeCompare(b.name));
    for (const e of cands) {
      const [lo, hi] = e.repRange ?? (e.mechanic === 'compound' ? [8, 15] : [12, 20]);
      w.exercises.push({ exerciseId: e.id, name: e.name, sets: 2, repMin: lo, repMax: hi, rir: o.rir });
      if (minutesOf(w) <= cap) return true;
      w.exercises.pop();
    }
    return false;
  };
  /** A third set that can be given away: every targeted muscle it trains stays at or above its floor without it. */
  const donors = (w: GeneratedWorkout, vol: Record<string, number>, needy: string) =>
    w.exercises
      .map((x) => ({ x, e: byId.get(x.exerciseId)! }))
      .filter(({ x, e }) => e && !locked(e) && x.sets > 2 && weightOf(e, needy) === 0 &&
        e.muscles.every((m) => !targets[m.muscle] || (vol[m.muscle] ?? 0) - weightOf(e, m.muscle) >= targets[m.muscle]!.min))
      .map((d) => ({ ...d, surplus: Math.min(...d.e.muscles.filter((m) => targets[m.muscle]).map((m) => (vol[m.muscle] ?? 0) - targets[m.muscle]!.min), 99) }))
      .sort((a, b) => b.surplus - a.surplus || a.e.name.localeCompare(b.e.name));

  /** Over a ceiling: take third sets off exercises that mainly train that muscle, while nothing else drops below its floor. */
  const trimCeilings = () => {
    for (let guard = 0; guard < 40; guard++) {
      const vol = programVolume(workouts, pool);
      const over = Object.entries(targets).filter(([m, t]) => (vol[m] ?? 0) > t.max).sort((a, b) => a[0].localeCompare(b[0]));
      const cut = over.flatMap(([m]) => workouts.flatMap((w) => w.exercises.map((x) => ({ x, e: byId.get(x.exerciseId)!, m }))))
        .filter(({ x, e, m }) => e && !locked(e) && x.sets > 2 && weightOf(e, m) >= 1 &&
          e.muscles.every((q) => !targets[q.muscle] || q.muscle === m || (vol[q.muscle] ?? 0) - weightOf(e, q.muscle) >= targets[q.muscle]!.min))
        .sort((a, b) => (a.e.mechanic === 'isolation' ? 0 : 1) - (b.e.mechanic === 'isolation' ? 0 : 1) || a.e.name.localeCompare(b.e.name))[0];
      if (!cut) break;
      cut.x.sets--;
    }
  };
  trimCeilings();

  // every accepted move lowers the total shortfall and never takes a muscle below its floor, so this ends
  for (let guard = 0; guard < 200; guard++) {
    const vol = programVolume(workouts, pool);
    const short = Object.entries(targets)
      .filter(([m, t]) => trainable.has(m) && (vol[m] ?? 0) < t.min)
      // biggest shortfall first
      .sort((a, b) => (b[1].min - (vol[b[0]] ?? 0)) - (a[1].min - (vol[a[0]] ?? 0)) || a[0].localeCompare(b[0]));
    const order = [...workouts].sort((a, b) => (cap - minutesOf(b)) - (cap - minutesOf(a)) || a.id.localeCompare(b.id));
    let moved = false;
    for (const [muscle] of short) {
      for (const w of order) if (tryIn(w, muscle, vol)) { moved = true; break; }
      if (moved) break;
      // no time left: take a third set (up to two) from exercises whose muscles all stay at or above their floors
      for (const w of order) {
        const vol1 = { ...vol };
        const taken: { x: GeneratedExercise; e: Exercise }[] = [];
        for (let k = 0; k < 2 && !moved; k++) {
          const d = donors(w, vol1, muscle)[0];
          if (!d) break;
          d.x.sets--;
          taken.push(d);
          for (const m of d.e.muscles) vol1[m.muscle] = (vol1[m.muscle] ?? 0) - weightOf(d.e, m.muscle);
          if (tryIn(w, muscle, vol1)) moved = true;
        }
        if (moved) break;
        for (const d of taken) d.x.sets++;
      }
      if (moved) break;
    }
    if (!moved) break;
  }
  trimCeilings();
}
