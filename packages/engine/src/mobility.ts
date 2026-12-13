/**
 * Optional mobility routine. Our own wording. The evidence for these is weak to moderate and mostly
 * as part of multimodal programmes, so the app presents them as "prepares and feels good", never as correction.
 */
export type MobilityFocus = 'upper' | 'pelvic';

export interface MobilityItem {
  id: string;
  name: string;
  /** Plain cue, one or two sentences. */
  cue: string;
  /** Seconds per side (or total when sides is 1). */
  seconds: number;
  sides: 1 | 2;
  area: 'thoracic' | 'chest' | 'hips' | 'neck' | 'shoulder';
  /** Repeat the item this many times (trials used 2 to 3 pec-stretch holds). */
  rounds?: number;
  /** Lower = earlier in a short routine. */
  rank?: number;
  evidence: 'weak' | 'weak-moderate';
  /** Which routine(s) include this item (defaults to 'upper'). */
  focus?: MobilityFocus;
}

export const MOBILITY_ITEMS: MobilityItem[] = [
  { id: 'thoracic_extension', name: 'Upper back extension over a roll', cue: 'Lie with a rolled towel or foam roller across your mid back, hands behind your head, and let your upper back arch gently over it. Breathe slowly. Move the roll up or down a little between breaths.', seconds: 60, sides: 1, area: 'thoracic', evidence: 'weak-moderate' },
  { id: 'open_book', name: 'Open book', cue: 'Lie on your side with knees bent and arms together in front. Open the top arm out and back, following your hand with your eyes, then return.', seconds: 40, sides: 2, area: 'thoracic', evidence: 'weak' },
  { id: 'doorway_pec', name: 'Doorway chest stretch', cue: 'Forearm on a door frame, elbow at shoulder height, step through until you feel a stretch across the front of the chest. Keep ribs down.', seconds: 20, sides: 2, rounds: 2, area: 'chest', evidence: 'weak-moderate' },
  { id: 'cat_camel', name: 'Cat and camel', cue: 'On hands and knees, slowly round your back, then slowly arch it. Move through the upper back, not just the lower.', seconds: 40, sides: 1, area: 'thoracic', evidence: 'weak' },
  { id: 'wall_angel', name: 'Wall slide', cue: 'Stand with your back and head near a wall, arms bent beside you. Slide the arms up and down without arching your lower back.', seconds: 40, sides: 1, area: 'shoulder', evidence: 'weak' },
  { id: 'upper_trap', name: 'Neck side stretch', cue: 'Sit tall, drop one shoulder, and tilt your ear away from it until you feel the side of the neck. Keep the shoulder down.', seconds: 30, sides: 2, area: 'neck', evidence: 'weak' },
  { id: 'hip_flexor', name: 'Hip flexor stretch', cue: 'Half kneeling, tuck the pelvis under and shift forward gently until you feel the front of the back hip.', seconds: 30, sides: 2, area: 'hips', evidence: 'weak', rank: 9 },
  { id: 'chin_tuck', name: 'Chin tuck', cue: 'Lying or standing, draw the chin straight back as if making a double chin. Hold 5 seconds, release, repeat about 10 times.', seconds: 60, sides: 1, area: 'neck', evidence: 'weak' },
  // Anterior pelvic tilt (APT) routine — Europe PMC trials (PMID 39462416, 25262160, 41301208, 38654368, 41779719)
  { id: 'apt_hip_flexor', name: 'Half-kneeling hip flexor stretch (pelvic tuck)', cue: 'Half kneeling, squeeze your back glute and tuck your tailbone under (posterior pelvic tilt) before shifting forward gently. Keep your lower back flat, not arched.', seconds: 45, sides: 2, rounds: 2, area: 'hips', evidence: 'weak-moderate', rank: 1, focus: 'pelvic' },
  { id: 'apt_banded_bridge', name: 'Banded glute bridge', cue: 'Lie on your back with knees bent and a light band around your thighs. Press knees gently outward against the band, tuck your pelvis slightly, and lift hips without arching your lower back.', seconds: 45, sides: 1, rounds: 2, area: 'hips', evidence: 'weak-moderate', rank: 2, focus: 'pelvic' },
  { id: 'apt_dead_bug', name: 'Dead bug (pelvic control)', cue: 'Lie on your back with knees and arms up, gently flattening your lower back to the floor. Slowly lower opposite arm and leg while keeping your pelvis still, then switch.', seconds: 45, sides: 1, rounds: 2, area: 'hips', evidence: 'weak-moderate', rank: 3, focus: 'pelvic' },
  { id: 'apt_prone_hip_ext', name: 'Prone hip extension (core braced)', cue: 'Lie face down, gently draw your lower belly in off the floor, and lift one straight leg a few centimetres using your glute without letting your lower back arch.', seconds: 40, sides: 2, rounds: 1, area: 'hips', evidence: 'weak-moderate', rank: 4, focus: 'pelvic' },
];

export interface MobilityStep {
  item: MobilityItem;
  /** 1 or 2 for the side, 0 when not sided */
  side: 0 | 1 | 2;
  seconds: number;
}

/** Items in order of how well they are supported, trimmed to about `minutes`. */
export function buildMobility(minutes = 5, focus: MobilityFocus = 'upper'): MobilityStep[] {
  const ev = (i: MobilityItem) => (i.evidence === 'weak-moderate' ? 0 : 1);
  const pool = MOBILITY_ITEMS.filter((i) => (i.focus ?? 'upper') === focus);
  const order = [...pool].sort((a, b) => (a.rank ?? 5) - (b.rank ?? 5) || ev(a) - ev(b));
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
