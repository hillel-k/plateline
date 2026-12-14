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

export interface MobilityItem {
  id: string;
  name: string;
  /** Plain cue, one or two sentences. */
  cue: string;
  /** Seconds per side (or total when sides is 1). */
  seconds: number;
  sides: 1 | 2;
  area: 'thoracic' | 'chest' | 'hips' | 'neck' | 'shoulder';
  /** Optional repeating action phases for moves with timing constraints. */
  phases?: MobilityPhase[];
  /** Repeat the item this many times (trials used 2 to 3 pec-stretch holds). */
  rounds?: number;
  /** Lower = earlier in a short routine. */
  rank?: number;
  evidence: 'weak' | 'weak-moderate';
}

export const MOBILITY_ITEMS: MobilityItem[] = [
  { id: 'hip_flexor', name: 'Hip flexor stretch', cue: 'Half kneeling, squeeze your back glute and tuck your pelvis under before shifting forward gently. Keep your lower back flat.', seconds: 25, sides: 2, area: 'hips', evidence: 'weak-moderate', rank: 1 },
  {
    id: 'thoracic_extension',
    name: 'Upper back extension over a roll',
    cue: 'Lie with a rolled towel or foam roller across your mid back, hands behind your head, and let your upper back arch gently over it. Breathe slowly.',
    seconds: 50,
    sides: 1,
    area: 'thoracic',
    phases: [
      { action: 'Inhale', seconds: 4, kind: 'rest' },
      { action: 'Exhale & arch', seconds: 6, kind: 'work' },
    ],
    evidence: 'weak-moderate',
    rank: 2,
  },
  { id: 'doorway_pec', name: 'Doorway chest stretch', cue: 'Forearm on a door frame, elbow at shoulder height, step through until you feel a stretch across the front of the chest. Keep ribs down.', seconds: 20, sides: 2, area: 'chest', evidence: 'weak-moderate', rank: 3 },
  {
    id: 'chin_tuck',
    name: 'Chin tuck',
    cue: 'Lying or standing, draw the chin straight back as if making a double chin. Hold 5 seconds, release, repeat about 8 times.',
    seconds: 45,
    sides: 1,
    area: 'neck',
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
    phases: [
      { action: 'Round back (Cat)', seconds: 4, kind: 'work' },
      { action: 'Arch back (Camel)', seconds: 4, kind: 'rest' },
    ],
    evidence: 'weak',
    rank: 7,
  },
  { id: 'upper_trap', name: 'Neck side stretch', cue: 'Sit tall, drop one shoulder, and tilt your ear away from it until you feel the side of the neck. Keep the shoulder down.', seconds: 30, sides: 2, area: 'neck', evidence: 'weak', rank: 8 },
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
  const steps: MobilityStep[] = [];
  let total = 0;
  for (const item of order) {
    const rounds = item.rounds ?? 1;
    const add = (item.seconds * item.sides + (item.sides === 2 ? 5 : 0)) * rounds;
    if (total + add > minutes * 60 && steps.length >= 3) continue;
    total += add;
    for (let r = 0; r < rounds; r++) {
      if (item.sides === 2) steps.push({ item, side: 1, seconds: item.seconds }, { item, side: 2, seconds: item.seconds });
      else steps.push({ item, side: 0, seconds: item.seconds });
    }
  }
  return steps;
}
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
