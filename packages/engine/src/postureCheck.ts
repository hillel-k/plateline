/**
 * Side-photo posture measurement (waist-up). Pure geometry, no image handling.
 * Uses the forearm (elbow tip to wrist) as a rigid, non-deforming anatomical scale reference,
 * and the phone's level orientation for the vertical plumb line.
 * It does NOT measure the thoracic curve: a photo of the skin surface cannot give a reliable kyphosis angle.
 */
export interface Pt { x: number; y: number }

export interface PostureInput {
  /** elbow tip (olecranon) and wrist bone in image pixels (y grows downward) */
  elbow: Pt;
  wrist: Pt;
  /** assumed forearm length in cm (default 26 cm for average adult) */
  forearmCm?: number;
  /** camera roll/tilt in degrees (0 = level; positive = rotated clockwise) */
  tiltDeg?: number;
  /** camera pitch/lean in degrees (0 = upright; positive = leaned back on a table) */
  pitchDeg?: number;
  /** +1 if the person faces the right edge of the image, -1 for the left */
  facing: 1 | -1;
  tragus: Pt;
  c7: Pt;
  acromion: Pt;
  hip: Pt;
}

export interface PostureMeasure {
  /** craniovertebral angle: horizontal through C7 to the line C7 -> tragus, degrees */
  cva: number;
  /** ear in front of the shoulder tip, estimated cm (negative = behind) */
  headOverShoulderCm: number;
  /** shoulder tip in front of the hip plumb line, estimated cm */
  shoulderOverHipCm: number;
  /** ear in front of shoulder as a fraction of forearm length */
  headOverShoulderRatio: number;
  /** shoulder in front of hip as a fraction of forearm length */
  shoulderOverHipRatio: number;
  warnings: string[];
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

export const DEFAULT_FOREARM_CM = 26;

export function measurePosture(i: PostureInput): PostureMeasure {
  const warnings: string[] = [];
  const forearmCm = i.forearmCm ?? DEFAULT_FOREARM_CM;
  const px = dist(i.elbow, i.wrist);
  if (!(forearmCm > 0) || px < 20) {
    return {
      cva: NaN,
      headOverShoulderCm: NaN,
      shoulderOverHipCm: NaN,
      headOverShoulderRatio: NaN,
      shoulderOverHipRatio: NaN,
      warnings: ['The forearm points are too close together or the reference length is missing.'],
    };
  }
  const cmPerPx = forearmCm / px;

  const tiltDeg = i.tiltDeg ?? 0;
  if (Math.abs(tiltDeg) > 8) {
    warnings.push(`The phone was tilted ${Math.round(Math.abs(tiltDeg))} degrees, so the plumb line is approximate.`);
  }
  const pitchDeg = i.pitchDeg ?? 0;
  if (Math.abs(pitchDeg) > 20) {
    warnings.push(`The phone was leaned ${Math.round(Math.abs(pitchDeg))} degrees, so perspective may slightly skew the angle.`);
  }
  const cosPitch = Math.cos((Math.max(-35, Math.min(35, pitchDeg)) * Math.PI) / 180);
  const rad = (tiltDeg * Math.PI) / 180;
  // unit vector pointing up along gravity, and r pointing visual right
  const u = { x: Math.sin(rad), y: -Math.cos(rad) };
  const r = { x: -u.y, y: u.x };

  // Un-foreshorten vertical (u) axis when phone is leaned back/forward on a table
  const fa = { x: i.wrist.x - i.elbow.x, y: i.wrist.y - i.elbow.y };
  const faU = (fa.x * u.x + fa.y * u.y) / cosPitch;
  const faR = fa.x * r.x + fa.y * r.y;
  const effPx = Math.hypot(faU, faR);
  const effCmPerPx = forearmCm / effPx;

  // Check forearm is hanging roughly down (along -u)
  const armDotDown = -faU / effPx;
  const armAngleDeg = (Math.acos(Math.max(-1, Math.min(1, armDotDown))) * 180) / Math.PI;
  if (armAngleDeg > 30) {
    warnings.push(`Your forearm looks angled (${Math.round(armAngleDeg)}°), which can slightly shrink the scale.`);
  }

  const at = (p: Pt) => ({
    v: (p.x * u.x + p.y * u.y) / cosPitch,
    f: (p.x * r.x + p.y * r.y) * i.facing,
  });
  const tr = at(i.tragus), c7 = at(i.c7), ac = at(i.acromion), hp = at(i.hip);

  if (tr.v <= c7.v) warnings.push('The ear point is not above the neck point. Check the order of your taps.');
  if (ac.v >= tr.v) warnings.push('The shoulder point is above the ear point. Check your taps.');
  if (hp.v >= ac.v) warnings.push('The hip point is not below the shoulder point. Check your taps.');

  const trunkRatio = (c7.v - hp.v) / effPx;
  if (trunkRatio < 0.7 || trunkRatio > 5.0) {
    warnings.push('The forearm-to-torso size looks unusual — double check your elbow, wrist, and hip taps.');
  }

  const cva = (Math.atan2(tr.v - c7.v, tr.f - c7.f) * 180) / Math.PI;
  return {
    cva: round1(cva),
    headOverShoulderCm: round1((tr.f - ac.f) * effCmPerPx),
    shoulderOverHipCm: round1((ac.f - hp.f) * effCmPerPx),
    headOverShoulderRatio: round2((tr.f - ac.f) / effPx),
    shoulderOverHipRatio: round2((ac.f - hp.f) / effPx),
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
  const shFwd = m.shoulderOverHipCm > POSTURE_REFERENCE.offsetCm;
  out.push(shFwd
    ? { area: 'shoulders', status: 'address', text: `Your shoulder tip sits ${m.shoulderOverHipCm.toFixed(1)} cm in front of the plumb line from your hip.`, actions: ['Doorway chest stretch', 'Wall slides and serratus punches', 'Y raises and prone cobra'] }
    : { area: 'shoulders', status: 'ok', text: `Your shoulder tip sits ${m.shoulderOverHipCm.toFixed(1)} cm from the hip line. Nothing to chase here.`, actions: [] });
  return out;
}

export interface Change { cva: number; headOverShoulderCm: number; shoulderOverHipCm: number; beyondNoise: { cva: boolean; head: boolean; shoulder: boolean } }
/** Casual home-photo retake noise (~4 degrees and ~2 cm) so small tap variations aren't treated as real change. */
export const RETAKE_NOISE = { cva: 4, cm: 2 } as const;

export function comparePosture(prev: Pick<PostureMeasure, 'cva' | 'headOverShoulderCm' | 'shoulderOverHipCm'>, cur: Pick<PostureMeasure, 'cva' | 'headOverShoulderCm' | 'shoulderOverHipCm'>): Change {
  const d = (a: number, b: number) => round1(a - b);
  const c = {
    cva: d(cur.cva, prev.cva),
    headOverShoulderCm: d(cur.headOverShoulderCm, prev.headOverShoulderCm),
    shoulderOverHipCm: d(cur.shoulderOverHipCm, prev.shoulderOverHipCm),
  };
  return {
    ...c,
    beyondNoise: {
      cva: Math.abs(c.cva) > RETAKE_NOISE.cva,
      head: Math.abs(c.headOverShoulderCm) > RETAKE_NOISE.cm,
      shoulder: Math.abs(c.shoulderOverHipCm) > RETAKE_NOISE.cm,
    },
  };
}
