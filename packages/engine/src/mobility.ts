/**
 * Optional mobility routine. Our own wording. The evidence for these is weak to moderate and mostly
 * as part of multimodal programmes, so the app presents them as "prepares and feels good", never as correction.
 */
export interface MobilityPhase {
  /** Short action cue for the second timer (e.g. "Tuck & hold", "Release"). */
  action: string;
  /** Duration of this phase in seconds. */
  seconds: number;
  /** Visual/audio emphasis: 'work' for active effort/hold, 'rest' for release/return. */
  kind?: 'work' | 'rest';
}

export type PostureTarget = 'apt' | 'rounded' | 'neck';

export interface MobilityItem {
  id: string;
  name: string;
  /** Plain cue, one or two sentences. */
  cue: string;
  /** Seconds per side (or total when sides is 1). */
  seconds: number;
  sides: 1 | 2;
  area: 'thoracic' | 'chest' | 'hips' | 'neck' | 'shoulder';
  /** which posture complaint this move is aimed at (anterior pelvic tilt, rounded shoulders, forward neck) */
  targets: PostureTarget[];
  /** body position, used to keep floor moves together and standing moves together */
  pos: 'floor' | 'kneel' | 'stand';
  /** Optional repeating action phases for moves with timing constraints. */
  phases?: MobilityPhase[];
  /** Repeat the item this many times (trials used 2 to 3 pec-stretch holds). */
  rounds?: number;
  /** Lower = earlier in a short routine. */
  rank?: number;
  evidence: 'weak' | 'weak-moderate';
  /** link to someone else's demonstration of the move */
  video?: string;
}

export const MOBILITY_ITEMS: MobilityItem[] = [
  { id: 'hip_flexor', name: 'Hip flexor stretch', cue: 'Half kneeling, squeeze your back glute and tuck your pelvis under before shifting forward gently. Keep your lower back flat.', seconds: 25, sides: 2, area: 'hips', targets: ['apt'], pos: 'kneel', evidence: 'weak-moderate', rank: 1 },
  {
    id: 'thoracic_extension',
    name: 'Upper back extension over a roll',
    cue: 'Lie with a rolled towel across your mid back, hands behind your head, and let your upper back arch gently over it. Breathe slowly.',
    seconds: 50,
    sides: 1,
    area: 'thoracic',
    targets: ['rounded'],
    pos: 'floor',
    phases: [
      { action: 'Inhale', seconds: 4, kind: 'rest' },
      { action: 'Exhale & arch', seconds: 6, kind: 'work' },
    ],
    evidence: 'weak-moderate',
    rank: 2,
  },
  { id: 'doorway_pec', name: 'Doorway chest stretch', cue: 'Forearm on a door frame, elbow at shoulder height, step through until you feel a stretch across the front of the chest. Keep ribs down.', seconds: 20, sides: 2, area: 'chest', targets: ['rounded'], pos: 'stand', evidence: 'weak-moderate', rank: 3 },
  {
    id: 'chin_tuck',
    name: 'Chin tuck',
    cue: 'Lying or standing, draw the chin straight back as if making a double chin. Hold 5 seconds, release, repeat about 8 times.',
    seconds: 45,
    sides: 1,
    area: 'neck',
    targets: ['neck'],
    pos: 'stand',
    phases: [
      { action: 'Tuck & hold', seconds: 5, kind: 'work' },
      { action: 'Release', seconds: 2, kind: 'rest' },
    ],
    evidence: 'weak-moderate',
    rank: 4,
  },
  {
    id: 'wall_angel',
    name: 'Wall slide',
    cue: 'Stand with your back and head near a wall, arms bent beside you. Slide the arms up and down without arching your lower back.',
    seconds: 40,
    sides: 1,
    area: 'shoulder',
    targets: ['rounded', 'neck'],
    pos: 'stand',
    phases: [
      { action: 'Slide up', seconds: 4, kind: 'work' },
      { action: 'Slide down', seconds: 4, kind: 'rest' },
    ],
    evidence: 'weak-moderate',
    rank: 5,
  },
  {
    id: 'open_book',
    name: 'Open book',
    cue: 'Lie on your side with knees bent and arms together in front. Open the top arm out and back, following your hand with your eyes, then return.',
    seconds: 40,
    sides: 2,
    area: 'thoracic',
    targets: ['rounded'],
    pos: 'floor',
    phases: [
      { action: 'Open & hold', seconds: 5, kind: 'work' },
      { action: 'Return', seconds: 3, kind: 'rest' },
    ],
    evidence: 'weak',
    rank: 6,
  },
  {
    id: 'cat_camel',
    name: 'Cat and camel',
    cue: 'On hands and knees, slowly round your back, then slowly arch it. Move through the upper back, not just the lower.',
    seconds: 40,
    sides: 1,
    area: 'thoracic',
    targets: ['apt', 'rounded'],
    pos: 'kneel',
    phases: [
      { action: 'Round back (Cat)', seconds: 4, kind: 'work' },
      { action: 'Arch back (Camel)', seconds: 4, kind: 'rest' },
    ],
    evidence: 'weak',
    rank: 7,
  },
  { id: 'upper_trap', name: 'Neck side stretch', cue: 'Sit tall, drop one shoulder, and tilt your ear away from it until you feel the side of the neck. Keep the shoulder down.', seconds: 30, sides: 2, area: 'neck', targets: ['neck'], pos: 'stand', evidence: 'weak', rank: 8 },
];

export interface MobilityStep {
  item: MobilityItem;
  /** 1 or 2 for the side, 0 when not sided */
  side: 0 | 1 | 2;
  seconds: number;
}

/** Items in order of how well they are supported, trimmed to about `minutes`. */
export function buildMobility(minutes = 5): MobilityStep[] {
  const ev = (i: MobilityItem) => (i.evidence === 'weak-moderate' ? 0 : 1);
  const order = [...MOBILITY_ITEMS].sort((a, b) => (a.rank ?? 5) - (b.rank ?? 5) || ev(a) - ev(b));
  const picked: MobilityItem[] = [];
  let total = 0;
  for (const item of order) {
    const add = itemSeconds(item);
    if (total + add > minutes * 60 && picked.length >= 3) continue;
    total += add;
    picked.push(item);
  }
  return expand(picked);
}
/** One step per side per round, in the order given. */
function expand(items: MobilityItem[]): MobilityStep[] {
  const steps: MobilityStep[] = [];
  for (const item of items) {
    for (let r = 0; r < (item.rounds ?? 1); r++) {
      if (item.sides === 2) steps.push({ item, side: 1, seconds: item.seconds }, { item, side: 2, seconds: item.seconds });
      else steps.push({ item, side: 0, seconds: item.seconds });
    }
  }
  return steps;
}
const itemSeconds = (i: MobilityItem) => (i.seconds * i.sides + (i.sides === 2 ? 5 : 0)) * (i.rounds ?? 1);

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const POS_ORDER = { floor: 0, kneel: 1, stand: 2 } as const;

/**
 * A stretch-only set for the daily card. Every day it covers all three posture complaints (pelvis, shoulders, neck)
 * with one move each, then fills the rest of `minutes` with other moves. The same `seed` always gives the same set,
 * so it is stable through the day; a different seed reshuffles. Moves are ordered floor, kneeling, standing so you
 * never get up and down more than once.
 */
export function buildDailyStretch(seed: number, minutes = 5): MobilityStep[] {
  const rnd = mulberry32(seed);
  const shuffled = <T,>(a: T[]) => {
    const o = [...a];
    for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j]!, o[i]!]; }
    return o;
  };
  const chosen: MobilityItem[] = [];
  for (const t of ['apt', 'rounded', 'neck'] as const) {
    const pool = shuffled(MOBILITY_ITEMS.filter((i) => i.targets[0] === t && !chosen.includes(i)));
    if (pool[0]) chosen.push(pool[0]);
  }
  let total = chosen.reduce((n, i) => n + itemSeconds(i), 0);
  for (const i of shuffled(MOBILITY_ITEMS.filter((x) => !chosen.includes(x)))) {
    if (total + itemSeconds(i) > minutes * 60) continue;
    chosen.push(i);
    total += itemSeconds(i);
  }
  chosen.sort((a, b) => POS_ORDER[a.pos] - POS_ORDER[b.pos]);
  return expand(chosen);
}

/** Long soft mouth exhale, then a quiet nose inhale. */
const RIB_BREATH: MobilityPhase[] = [
  { action: 'Exhale through mouth', seconds: 7, kind: 'work' },
  { action: 'Inhale through nose', seconds: 4, kind: 'rest' },
];
const ribSetup = (id: string, name: string, cue: string): MobilityItem =>
  ({ id, name, cue, seconds: 20, sides: 1, area: 'thoracic', targets: ['apt'], pos: 'floor', evidence: 'weak' });
/** 2 sets of 6 breaths. */
const ribBreathing = (id: string, name: string, cue: string): MobilityItem =>
  ({ id, name, cue, seconds: 66, sides: 1, rounds: 2, area: 'thoracic', targets: ['apt'], pos: 'floor', phases: RIB_BREATH, evidence: 'weak' });

/**
 * Breathing drills for flared lower ribs, after Conor Harris's method, in our own wording. Done on demand, so they are
 * kept out of MOBILITY_ITEMS (the warm-up and daily stretch pool).
 */
const demo = (at: number) => `https://www.youtube.com/watch?v=EXr2mM-diEI&t=${at}s`;

const RIB_FLARE_MOVES: MobilityItem[] = [
  ribSetup('rib_setup_child', "Set up: child's pose", 'Fold a pillow (or another soft object) under your lower ribs and belly and go into child\'s pose. Rock your hips back toward your heels as far as you can while staying relaxed. A roll or cushion between hips and feet is fine.'),
  ribBreathing('rib_child_pose', "Child's pose breathing", 'Head neutral, elbows by your knees with the inner elbows lightly touching them (or wider with hands together). Exhale softly and long through your mouth. Close it, tongue on the roof of your mouth, and inhale slowly and silently through your nose into your back.'),
  ribSetup('rib_setup_seated', 'Set up: seated reach', 'Sit with feet flat (on a step if needed), knees and hips about 90 degrees, weight even on both sit bones. Wedge a folded pillow between your lowest ribs and the tops of your thighs.'),
  ribBreathing('rib_seated_reach', 'Seated forward reach', 'Rest bent arms over the pillow, palms facing you, and reach forward to open your back. Look between your hands. Sigh out until you feel your side abs, hold that lightly and inhale quietly through your nose. Stay slouched; do not sit up or arch.'),
];

/** Each move links to the part of the video that shows it. */
export const RIB_FLARE_ITEMS: MobilityItem[] = RIB_FLARE_MOVES.map((i) => ({ ...i, video: demo(i.id.includes('child') ? 220 : 334) }));

export const buildRibFlare = (): MobilityStep[] => expand(RIB_FLARE_ITEMS);

const byId = (id: string) => MOBILITY_ITEMS.find((i) => i.id === id)!;

/** Warm-up only: kept out of MOBILITY_ITEMS so the daily stretch stays stretch-only. Ids match the shared exercise guides. */
export const WARMUP_DRILLS: MobilityItem[] = [
  {
    id: 'dead_bug', name: 'Dead bug', area: 'hips', targets: ['apt'], pos: 'floor', seconds: 70, sides: 1, evidence: 'weak',
    cue: 'On your back, arms up, hips and knees bent. Reach one arm back and lower the opposite heel, then switch sides. Stop before your lower back arches or your ribs lift.',
    phases: [{ action: 'Exhale & reach', seconds: 4, kind: 'work' }, { action: 'Inhale & return', seconds: 3, kind: 'rest' }],
  },
  {
    id: 'glute_bridge', name: 'Glute bridge', area: 'hips', targets: ['apt'], pos: 'floor', seconds: 56, sides: 1, evidence: 'weak',
    cue: 'On your back, knees bent, feet flat. Press through your feet and squeeze your glutes until shoulders, hips and knees line up. Pause, then lower.',
    phases: [{ action: 'Exhale & lift', seconds: 3, kind: 'work' }, { action: 'Pause', seconds: 1, kind: 'work' }, { action: 'Inhale & lower', seconds: 3, kind: 'rest' }],
  },
];

/** Two of three hip and core moves, and two of four upper-body moves. */
const HIP_PAIRS = [['hip_flexor', 'dead_bug'], ['glute_bridge', 'hip_flexor'], ['dead_bug', 'glute_bridge']];
const UPPER_PAIRS = [['doorway_pec', 'thoracic_extension'], ['roll_chest', 'wall_angel'], ['thoracic_extension', 'doorway_pec'], ['wall_angel', 'roll_chest']];

/**
 * The pre-workout warm-up, about 5 minutes: chin tucks every time, the other moves rotating with `turn`
 * (the number of days trained so far). Standing first, then kneeling and floor, so you only get down once.
 */
export function buildWarmup(turn: number): MobilityStep[] {
  const n = Math.max(0, Math.floor(turn));
  const find = (id: string) => [...WARMUP_DRILLS, ...ROLL_ITEMS].find((i) => i.id === id) ?? byId(id);
  const order = { stand: 0, kneel: 1, floor: 2 } as const;
  const items = ['chin_tuck', ...UPPER_PAIRS[n % UPPER_PAIRS.length]!, ...HIP_PAIRS[n % HIP_PAIRS.length]!].map(find);
  return expand(items.sort((a, b) => order[a.pos] - order[b.pos]));
}

const roll = (id: string, name: string, seconds: number, sides: 1 | 2, area: MobilityItem['area'], cue: string): MobilityItem =>
  ({ id, name, cue, seconds, sides, area, targets: [], pos: 'floor', evidence: 'weak-moderate' });

/** Rolling with household things (no foam roller needed), on demand from the Fascia page. See docs/FASCIA.md. */
export const ROLL_ITEMS: MobilityItem[] = [
  roll('roll_quads', 'Roll: front of thigh', 40, 2, 'hips', 'Sit on a chair. Press the ball into the top of one thigh with your hand and roll it slowly from the hip to just above the knee.'),
  roll('roll_hams', 'Roll: back of thigh', 40, 2, 'hips', 'Sit on a hard chair with a tennis ball under one thigh. Move the ball to a new spot every few seconds, staying clear of the back of the knee.'),
  { ...roll('roll_glutes', 'Roll: glutes', 30, 2, 'hips', 'Stand side-on to a wall with a tennis ball between your buttock and the wall. Move slowly in small circles, easing off any sharp or tingling spot.'), pos: 'stand' },
  { ...roll('roll_upper_back', 'Roll: upper back', 60, 1, 'thoracic', 'Back to a wall with a tennis ball beside your spine, between the shoulder blades. Bend and straighten your knees to roll. Swap sides halfway. Stay off the spine and lower back.'), pos: 'stand' },
  { ...roll('roll_chest', 'Ball chest massage', 20, 2, 'chest', 'Put the ball between a wall and your upper chest, near the front of the shoulder. Lean in lightly and breathe slowly. Stay off the collarbone and armpit.'), targets: ['rounded'], pos: 'stand' },
];

export const buildRoll = (): MobilityStep[] => expand(ROLL_ITEMS);

export const mobilityMinutes = (steps: MobilityStep[]) => Math.max(1, Math.round(steps.reduce((n, s) => n + s.seconds, 0) / 60));

export interface ActiveMobilityPhase {
  phase: MobilityPhase;
  nextPhase: MobilityPhase;
  /** Seconds remaining in the current phase (1..phase.seconds). */
  secondsLeft: number;
  /** 0..1 elapsed fraction of the current phase. */
  progress: number;
  /** 1-based cycle index. */
  cycle: number;
  /** Total cycles needed to cover `totalSeconds`. */
  totalCycles: number;
  phaseIndex: number;
}

/** Resolve the current repeating action phase at `elapsedSeconds` for a timed mobility step. */
export function mobilityPhaseAt(
  phases: MobilityPhase[] | undefined,
  elapsedSeconds: number,
  totalSeconds: number,
): ActiveMobilityPhase | null {
  if (!phases || phases.length === 0) return null;
  const cycleSeconds = phases.reduce((sum, p) => sum + Math.max(1, p.seconds), 0);
  if (cycleSeconds <= 0) return null;

  const clamped = Math.max(0, Math.min(elapsedSeconds, Math.max(0, totalSeconds - 0.001)));
  const cycle = Math.floor(clamped / cycleSeconds) + 1;
  const totalCycles = Math.max(1, Math.ceil(totalSeconds / cycleSeconds));
  let offset = clamped % cycleSeconds;

  for (let i = 0; i < phases.length; i++) {
    const p = phases[i]!;
    const dur = Math.max(1, p.seconds);
    if (offset < dur) {
      const nextPhase = phases[(i + 1) % phases.length]!;
      return {
        phase: p,
        nextPhase,
        secondsLeft: Math.max(1, Math.ceil(dur - offset)),
        progress: Math.min(1, Math.max(0, offset / dur)),
        cycle,
        totalCycles,
        phaseIndex: i,
      };
    }
    offset -= dur;
  }
  return null;
}
