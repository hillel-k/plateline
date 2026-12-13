/**
 * Side-photo posture measurement. Pure geometry, no image handling.
 * An upright edge of known length that does not move (a door frame) gives the scale and the vertical.
 * Measures head and shoulder position against a plumb line. It does NOT measure the thoracic curve:
 * a photo of the skin surface cannot give a reliable kyphosis angle.
 */
export interface Pt { x: number; y: number }

export interface PostureInput {
  /** top and bottom of the upright marker, in image pixels (y grows downward) */
  markerTop: Pt;
  markerBottom: Pt;
  markerCm: number;
  /** +1 if the person faces the right edge of the image, -1 for the left */
  facing: 1 | -1;
  tragus: Pt;
  c7: Pt;
  acromion: Pt;
  ankle: Pt;
}

export interface PostureMeasure {
  /** craniovertebral angle: horizontal through C7 to the line C7 -> tragus, degrees */
  cva: number;
  /** ear in front of the shoulder tip, cm (negative = behind) */
  headOverShoulderCm: number;
  /** shoulder tip in front of the ankle plumb line, cm */
  shoulderOverAnkleCm: number;
  warnings: string[];
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const round1 = (n: number) => Math.round(n * 10) / 10;

export function measurePosture(i: PostureInput): PostureMeasure {
  const warnings: string[] = [];
  const px = dist(i.markerTop, i.markerBottom);
  if (!(i.markerCm > 0) || px < 20) return { cva: NaN, headOverShoulderCm: NaN, shoulderOverAnkleCm: NaN, warnings: ['The reference points are too close together or its length is missing.'] };
  const cmPerPx = i.markerCm / px;
  // unit vector along the marker, pointing up; r is its 90 degree turn to the visual right
  const u = { x: (i.markerTop.x - i.markerBottom.x) / px, y: (i.markerTop.y - i.markerBottom.y) / px };
  const r = { x: -u.y, y: u.x };
  const tiltDeg = Math.abs((Math.atan2(u.x, -u.y) * 180) / Math.PI);
  if (tiltDeg > 8) warnings.push(`The reference edge leans ${Math.round(tiltDeg)} degrees in the photo. Results assume it is straight up and down.`);

  const at = (p: Pt) => {
    const d = { x: p.x - i.markerBottom.x, y: p.y - i.markerBottom.y };
    return { v: (d.x * u.x + d.y * u.y) * cmPerPx, f: (d.x * r.x + d.y * r.y) * cmPerPx * i.facing };
  };
  const tr = at(i.tragus), c7 = at(i.c7), ac = at(i.acromion), an = at(i.ankle);

  const heightCm = tr.v - an.v;
  if (heightCm < 100 || heightCm > 210) warnings.push('The scale looks off: ankle to ear should be about 120 to 190 cm for most adults. Check the reference length and that you stand in line with it (in the doorway).');
  if (tr.v <= c7.v) warnings.push('The ear point is not above the neck point. Check the order of your taps.');
  if (ac.v >= tr.v) warnings.push('The shoulder point is above the ear point. Check your taps.');

  const cva = (Math.atan2(tr.v - c7.v, tr.f - c7.f) * 180) / Math.PI;
  return {
    cva: round1(cva),
    headOverShoulderCm: round1(tr.f - ac.f),
    shoulderOverAnkleCm: round1(ac.f - an.f),
    warnings,
  };
}

export interface Finding {
  area: 'head' | 'shoulders';
  status: 'ok' | 'address';
  text: string;
  /** things in the app that act on it */
  actions: string[];
}

/** Rule-of-thumb thresholds. They are NOT published cutoffs; sources differ. */
export const POSTURE_REFERENCE = { cvaBelow: 50, offsetCm: 3 } as const;

export function postureFindings(m: PostureMeasure): Finding[] {
  const out: Finding[] = [];
  const headFwd = m.cva < POSTURE_REFERENCE.cvaBelow || m.headOverShoulderCm > POSTURE_REFERENCE.offsetCm;
  out.push(headFwd
    ? { area: 'head', status: 'address', text: `Your ear sits ${Math.abs(m.headOverShoulderCm).toFixed(1)} cm ${m.headOverShoulderCm >= 0 ? 'in front of' : 'behind'} your shoulder, and the neck angle is ${m.cva.toFixed(0)} degrees.`, actions: ['Chin tuck', 'Upper-back extension over a roll', 'Rows and rear-delt work'] }
    : { area: 'head', status: 'ok', text: `Your ear sits ${m.headOverShoulderCm.toFixed(1)} cm from the shoulder line, neck angle ${m.cva.toFixed(0)} degrees. Nothing to chase here.`, actions: [] });
  const shFwd = m.shoulderOverAnkleCm > POSTURE_REFERENCE.offsetCm;
  out.push(shFwd
    ? { area: 'shoulders', status: 'address', text: `Your shoulder tip sits ${m.shoulderOverAnkleCm.toFixed(1)} cm in front of the plumb line from your ankle.`, actions: ['Doorway chest stretch', 'Wall slides and serratus punches', 'Y raises and prone cobra'] }
    : { area: 'shoulders', status: 'ok', text: `Your shoulder tip sits ${m.shoulderOverAnkleCm.toFixed(1)} cm from the plumb line. Nothing to chase here.`, actions: [] });
  return out;
}

export interface Change { cva: number; headOverShoulderCm: number; shoulderOverAnkleCm: number; beyondNoise: { cva: boolean; head: boolean; shoulder: boolean } }
/** Retake noise is our estimate (about 2 degrees and 1 cm); measure twice on one day to learn your own. */
export const RETAKE_NOISE = { cva: 2, cm: 1 } as const;

export function comparePosture(prev: PostureMeasure, cur: PostureMeasure): Change {
  const d = (a: number, b: number) => round1(a - b);
  const c = { cva: d(cur.cva, prev.cva), headOverShoulderCm: d(cur.headOverShoulderCm, prev.headOverShoulderCm), shoulderOverAnkleCm: d(cur.shoulderOverAnkleCm, prev.shoulderOverAnkleCm) };
  return { ...c, beyondNoise: { cva: Math.abs(c.cva) > RETAKE_NOISE.cva, head: Math.abs(c.headOverShoulderCm) > RETAKE_NOISE.cm, shoulder: Math.abs(c.shoulderOverAnkleCm) > RETAKE_NOISE.cm } };
}
