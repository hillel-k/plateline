/* Pure data for the 3D exercise library (no three.js): which exercises have a pose and how to drive it. */
/**
 * Uniform 3D exercise execution library built on the `shlomorsh/desk-break` (MIT)
 * mannequin skeleton (`./models/exercises.glb`):
 *  - Baked `AnimationClip`s played via `THREE.AnimationMixer` for mobility & bodyweight/DB/band moves.
 *  - World-space 2-bone IK solver for gym/band movements not in `desk-break`
 *    (push-ups, band chest press, overhead press, pull-ups, pulldowns, squats, triceps pushdowns, inverted rows).
 * Both `mesh` and `lines` modes read the exact same animated bone world transforms.
 */

export type Vec3 = [number, number, number];

export type Aim = [Vec3, Vec3];

export interface IKPose {
  /** World-space hip position (rest = [0, 0.95, 0]). */
  hipPos: Vec3;
  /** Whole-body pitch in radians (+ = face down / lean forward, - = lean back). */
  hipPitch?: number;
  /** Whole-body roll in radians, for lying on one side (+ = head toward -x, right side down). */
  hipRoll?: number;
  /** Additional spine pitch in radians (+ = flex forward, - = arch back). */
  spinePitch?: number;
  /** Upper-body twist in radians (+ = chest turns toward +x). */
  spineYaw?: number;
  /** Which way a foot points: [toes, sole], in world space. Without it the foot follows the shin. */
  footDirL?: Aim;
  footDirR?: Aim;
  /** Which way a hand points: [fingers, palm], in world space. Without it the rig picks from the grip. */
  handDirL?: Aim;
  handDirR?: Aim;
  /** World-space left & right hand targets. */
  handL: Vec3;
  handR: Vec3;
  /** World-space elbow bend direction hints. */
  elbowPoleL: Vec3;
  elbowPoleR: Vec3;
  /** Optional world-space foot targets (when omitted, legs hang/stand naturally from hips). */
  footL?: Vec3;
  footR?: Vec3;
  kneePoleL?: Vec3;
  kneePoleR?: Vec3;
}

export interface IKFamily {
  kind: 'ik';
  a: IKPose;
  b: IKPose;
  /** Optional halfway pose, for hands that travel on an arc. */
  m?: IKPose;
  cam?: Vec3;
  /** Equipment drawn as lines: bar, bench, box. */
  props?: [Vec3, Vec3][];
  /** the first prop is a bar the hands hold */
  onBar?: boolean;
  /** Breathing drills: seconds per cycle and the share of it spent going a → b (the rest returns), instead of an even 2.8 s rep. */
  breath?: { seconds: number; out: number };
  label: [string, string];
}

export interface ClipEntry {
  kind: 'clip';
  clip: string;
  cam?: Vec3;
  label: [string, string];
}

export type PoseSpec = IKFamily | ClipEntry;

/*
 * Skeleton (metres): hip 0.95 above the floor standing, ankle joint 0.08, ankle to hips 0.87, hips to shoulders 0.47,
 * shoulders 0.205 either side, arm 0.54. The poses below are built from these so hands and feet reach their targets.
 */
const ANKLE_HIP = 0.87;
const ANKLE_SHOULDER = 1.34;
const FLAT = Math.PI / 2;

type Side = [x: number, y: number, z: number];
/** A pose that is the same left and right. */
function mirrored(hipPos: Vec3, hand: Side, elbow: Side, extra: { pitch?: number; spine?: number; foot?: Side; knee?: Side } = {}): IKPose {
  const flip = ([x, y, z]: Side): Vec3 => [-x, y, z];
  return {
    hipPos, hipPitch: extra.pitch ?? 0, spinePitch: extra.spine ?? 0,
    handL: hand, handR: flip(hand), elbowPoleL: elbow, elbowPoleR: flip(elbow),
    ...(extra.foot ? { footL: extra.foot, footR: flip(extra.foot), kneePoleL: extra.knee ?? [0.2, 0.1, 1], kneePoleR: flip(extra.knee ?? [0.2, 0.1, 1]) } : {}),
  };
}

/** A straight-bodied plank on hands and toes, with the shoulders at the given height. */
function plankPose(shoulderY: number, handY: number, handZ: number, ankleY = 0.08, elbow: Side = [0.7, 0.3, -0.7]): IKPose {
  const pitch = Math.acos((shoulderY - ankleY) / ANKLE_SHOULDER);
  return mirrored([0, ankleY + ANKLE_HIP * Math.cos(pitch), -0.75 + ANKLE_HIP * Math.sin(pitch)], [0.23, handY, handZ], elbow,
    { pitch, foot: [0.1, ankleY, -0.75], knee: [0.05, -1, 0.1] });
}

/** A straight body hanging under a bar by the hands, heels on the floor, with the shoulders at the given height. */
function rowPose(shoulderY: number): IKPose {
  const lean = Math.acos((shoulderY - 0.08) / ANKLE_SHOULDER);
  return mirrored([0, 0.08 + ANKLE_HIP * Math.cos(lean), 0.7 - ANKLE_HIP * Math.sin(lean)], [0.26, 0.76, -0.56], [0.8, -0.6, 0.2],
    { pitch: -lean, foot: [0.1, 0.08, 0.7], knee: [0.05, 1, 0.1] });
}

const line = (y: number, z: number, half = 0.45): [Vec3, Vec3] => [[-half, y, z], [half, y, z]];
/** A bench or box seen from the side: its top surface and two legs. */
const bench = (y: number, z0: number, z1: number): [Vec3, Vec3][] => [[[0, y, z0], [0, y, z1]], [[0, 0, z0], [0, y, z0]], [[0, 0, z1], [0, y, z1]]];

/** A pillow seen from the side, drawn either side of the body so it shows from the usual angles. */
function pillow(y0: number, y1: number, z0: number, z1: number, half = 0.24): [Vec3, Vec3][] {
  const corners = (x: number): Vec3[] => [[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]];
  const l = corners(half), r = corners(-half);
  return [0, 1, 2, 3].flatMap((i): [Vec3, Vec3][] => [[l[i]!, l[(i + 1) % 4]!], [r[i]!, r[(i + 1) % 4]!], [l[i]!, r[i]!]]);
}

/** Kneeling, hips rocked back to the heels, belly over a pillow, elbows touching the knees, forearms forward. `spine` rounds the back. */
const childPose = (spine: number): IKPose =>
  mirrored([0, 0.25, -0.21], [0.15, 0.05, 0.5], [0, -1, 0], { pitch: 1.36, spine, foot: [0.14, 0.08, -0.27], knee: [0.12, -0.3, 1] });

/** Sitting with feet flat, slouched over a pillow, bent arms resting over it and reaching forward, head looking between the hands. */
const seatedReach = (spine: number): IKPose =>
  mirrored([0, 0.53, 0], [0.13, 0.74, 0.8], [0.15, -1, 0], { pitch: 0.55, spine, foot: [0.13, 0.08, 0.44], knee: [0.05, 1, 1] });

const BREATH = { seconds: 11, out: 7 / 11 };

/** Lying on the back with the head toward -z, knees bent and feet on the floor. */
const supine = (hipY: number, hand: Side, elbow: Side, pitch = -FLAT): IKPose =>
  mirrored([0, hipY, 0.1], hand, elbow, { pitch, foot: [0.16, 0.08, 0.55], knee: [0.15, 1, 0.1] });

/** Standing with the hands set and legs straight. */
const stand = (hand: Side, elbow: Side, spine = 0): IKPose => mirrored([0, 0.95, 0], hand, elbow, { spine });

/** Both feet planted on the floor in any stance, hands relaxed by the sides. */
function legs(hipPos: Vec3, footL: Vec3, footR: Vec3, pitch = 0, knee: Side = [0.15, 0, 1]): IKPose {
  const [x, y, z] = hipPos;
  const hy = y - 0.04, hz = z + 0.47 * Math.sin(pitch) + 0.06;
  return {
    hipPos, hipPitch: pitch,
    handL: [x + 0.27, hy, hz], handR: [x - 0.27, hy, hz], elbowPoleL: [0.3, 0, -1], elbowPoleR: [-0.3, 0, -1],
    footL, footR, kneePoleL: knee, kneePoleR: [-knee[0], knee[1], knee[2]],
  };
}

export const IK_FAMILIES: Record<string, IKFamily> = {
  pushup: { kind: 'ik', label: ['Top', 'Bottom'], cam: [1.8, 0.55, 0.9], a: plankPose(0.57, 0.05, 0.5), b: plankPose(0.22, 0.05, 0.5) },
  narrowpushup: {
    kind: 'ik', label: ['Top', 'Bottom'], cam: [1.8, 0.55, 0.9],
    a: { ...plankPose(0.57, 0.05, 0.5, 0.08, [0.2, 0.3, -1]), handL: [0.08, 0.05, 0.5], handR: [-0.08, 0.05, 0.5] },
    b: { ...plankPose(0.24, 0.05, 0.5, 0.08, [0.3, 0.3, -1]), handL: [0.08, 0.05, 0.5], handR: [-0.08, 0.05, 0.5] },
  },
  archerpushup: {
    kind: 'ik', label: ['Top', 'Lower to one side'], cam: [0.6, 1.0, 1.7],
    a: { ...plankPose(0.5, 0.05, 0.5), handL: [0.55, 0.05, 0.5], handR: [-0.55, 0.05, 0.5] },
    b: { ...plankPose(0.24, 0.05, 0.5), hipPos: [0.24, plankPose(0.24, 0.05, 0.5).hipPos[1], plankPose(0.24, 0.05, 0.5).hipPos[2]], handL: [0.55, 0.05, 0.5], handR: [-0.55, 0.05, 0.5] },
  },
  inclinepushup: { kind: 'ik', label: ['Top', 'Bottom'], cam: [1.8, 0.45, 0.9], props: bench(0.43, 0.3, 0.6), a: plankPose(0.98, 0.47, 0.36), b: plankPose(0.66, 0.47, 0.36) },
  declinepushup: { kind: 'ik', label: ['Top', 'Bottom'], cam: [1.8, 0.55, 0.9], props: bench(0.43, -0.92, -0.68), a: plankPose(0.57, 0.05, 0.57, 0.5), b: plankPose(0.24, 0.05, 0.57, 0.5) },
  scappushup: { kind: 'ik', label: ['Let the chest sink', 'Push away'], cam: [1.8, 0.55, 0.9], a: plankPose(0.54, 0.05, 0.5), b: plankPose(0.59, 0.05, 0.5) },
  pikepushup: {
    kind: 'ik', label: ['Hips high', 'Head toward floor'], cam: [1.9, 0.4, 0.8],
    a: mirrored([0, 0.8, -0.25], [0.24, 0.05, 0.3], [0.8, 0.2, -0.5], { pitch: 2.2, foot: [0.1, 0.08, -0.62], knee: [0.05, 0, 1] }),
    b: mirrored([0, 0.68, -0.08], [0.24, 0.05, 0.36], [0.9, 0.3, -0.4], { pitch: 2.5, foot: [0.1, 0.08, -0.62], knee: [0.05, 0, 1] }),
  },
  elevatedpike: {
    kind: 'ik', label: ['Hips high', 'Head toward floor'], cam: [1.9, 0.4, 0.8], props: bench(0.43, -0.95, -0.68),
    a: mirrored([0, 0.95, -0.1], [0.24, 0.05, 0.27], [0.8, 0.2, -0.5], { pitch: 2.6, foot: [0.1, 0.5, -0.78], knee: [0.05, 0, 1] }),
    b: mirrored([0, 0.76, -0.04], [0.24, 0.05, 0.3], [0.9, 0.3, -0.4], { pitch: 2.75, foot: [0.1, 0.5, -0.78], knee: [0.05, 0, 1] }),
  },
  sideplank: {
    kind: 'ik', label: ['Hips down', 'Hips up'], cam: [0.3, 0.45, 1.9],
    a: {
      hipPos: [-0.13, 0.17, 0], hipRoll: 0.95,
      handR: [-0.62, 0.04, 0.26], elbowPoleR: [0, -1, 0], handL: [-0.08, 0.36, 0.04], elbowPoleL: [0, 1, -0.3],
      footL: [0.7, 0.17, 0], footR: [0.7, 0.07, 0], kneePoleL: [0, 0, 1], kneePoleR: [0, 0, 1],
    },
    b: {
      hipPos: [-0.12, 0.37, 0], hipRoll: 1.23,
      handR: [-0.62, 0.04, 0.26], elbowPoleR: [0, -1, 0], handL: [-0.06, 0.55, 0.04], elbowPoleL: [0, 1, -0.3],
      footL: [0.7, 0.19, 0], footR: [0.7, 0.07, 0], kneePoleL: [0, 0, 1], kneePoleR: [0, 0, 1],
    },
  },
  pullup: {
    kind: 'ik', label: ['Hang', 'Chin over bar'], cam: [1.2, 0.25, 1.9], onBar: true, props: [line(2.02, 0.02, 0.55)],
    a: mirrored([0, 1.03, 0], [0.28, 2.02, 0.02], [0.5, -0.2, 0.4], { foot: [0.1, 0.25, -0.24] }),
    b: mirrored([0, 1.45, 0], [0.28, 2.02, 0.02], [0.7, -0.6, 0.2], { spine: -0.1, foot: [0.1, 0.67, -0.24] }),
  },
  scappullup: {
    kind: 'ik', label: ['Dead hang', 'Pull shoulders down'], cam: [1.2, 0.25, 1.9], onBar: true, props: [line(2.02, 0.02, 0.55)],
    a: mirrored([0, 1.02, 0], [0.28, 2.02, 0.02], [0.5, -0.2, 0.4], { foot: [0.1, 0.24, -0.24] }),
    b: mirrored([0, 1.09, 0], [0.28, 2.02, 0.02], [0.5, -0.2, 0.4], { spine: -0.12, foot: [0.1, 0.31, -0.24] }),
  },
  kneeraise: {
    kind: 'ik', label: ['Hang', 'Knees up'], cam: [1.8, 0.25, 1.1], onBar: true, props: [line(2.02, 0.02, 0.55)],
    a: mirrored([0, 1.03, 0], [0.28, 2.02, 0.02], [0.5, -0.2, 0.4], { foot: [0.1, 0.18, 0.02] }),
    b: mirrored([0, 1.05, -0.04], [0.28, 2.02, 0.02], [0.5, -0.2, 0.4], { pitch: -0.15, spine: 0.25, foot: [0.1, 0.72, 0.28], knee: [0.1, 1, 1] }),
  },
  invrow: { kind: 'ik', label: ['Arms straight', 'Pull chest up'], cam: [1.9, 0.45, 0.6], onBar: true, props: [line(0.78, -0.56, 0.5)], a: rowPose(0.24), b: rowPose(0.62) },
  bentrow: {
    kind: 'ik', label: ['Arms hang', 'Pull to ribs'], cam: [1.8, 0.35, 1.0],
    a: mirrored([0, 0.88, -0.14], [0.22, 0.55, 0.3], [0.3, 0.3, -1], { pitch: 1.1, foot: [0.14, 0.08, 0.02] }),
    b: mirrored([0, 0.88, -0.14], [0.24, 0.92, 0.1], [0.3, 0.6, -1], { pitch: 1.1, foot: [0.14, 0.08, 0.02] }),
  },
  floorpress: { kind: 'ik', label: ['Elbows on floor', 'Press up'], cam: [1.8, 0.7, 0.8], a: supine(0.11, [0.3, 0.3, -0.36], [1, -0.6, 0.3]), b: supine(0.11, [0.18, 0.64, -0.37], [1, -0.4, 0.3]) },
  benchpress: { kind: 'ik', label: ['At chest', 'Press up'], cam: [1.8, 0.6, 0.8], props: bench(0.38, -0.75, 0.15), a: supine(0.49, [0.32, 0.66, -0.35], [1, -0.7, 0.3]), b: supine(0.49, [0.18, 1.02, -0.37], [1, -0.4, 0.3]) },
  inclinepress: {
    kind: 'ik', label: ['At chest', 'Press up'], cam: [1.8, 0.45, 0.8], props: [[[0, 0.38, 0.2], [0, 0.7, -0.45]], [[0, 0, -0.2], [0, 0.45, -0.2]]],
    a: supine(0.48, [0.32, 0.93, -0.22], [1, -0.7, 0.2], -1.0), b: supine(0.48, [0.18, 1.28, -0.3], [1, -0.4, 0.2], -1.0),
  },
  lyingfly: {
    kind: 'ik', label: ['Open wide', 'Hands together'], cam: [0.9, 0.9, 1.4], props: bench(0.38, -0.75, 0.15),
    a: supine(0.49, [0.68, 0.6, -0.37], [0.4, -1, 0]), m: supine(0.49, [0.5, 0.88, -0.37], [1, -0.6, 0]), b: supine(0.49, [0.07, 1.02, -0.37], [1, -0.3, 0]),
  },
  pullover: {
    kind: 'ik', label: ['Behind head', 'Over chest'], cam: [1.8, 0.55, 0.6], props: bench(0.38, -0.75, 0.15),
    a: supine(0.49, [0.07, 0.6, -0.86], [0.4, 1, -0.3]), m: supine(0.49, [0.07, 0.95, -0.67], [0.4, 0.5, -1]), b: supine(0.49, [0.07, 1.02, -0.36], [0.6, 0, -1]),
  },
  standfly: { kind: 'ik', label: ['Open wide', 'Hands together'], cam: [1.1, 0.7, 1.7], a: stand([0.7, 1.38, 0.06], [0.2, -1, -0.5]), m: stand([0.5, 1.37, 0.36], [0.6, -1, -0.3]), b: stand([0.07, 1.35, 0.51], [1, -0.6, 0]) },
  serratus: { kind: 'ik', label: ['Arms long', 'Reach further'], cam: [1.8, 0.35, 0.9], a: stand([0.2, 1.4, 0.45], [0.5, -1, 0]), b: stand([0.19, 1.4, 0.55], [0.5, -1, 0], 0.08) },
  pallof: { kind: 'ik', label: ['Hands at chest', 'Press out and hold'], cam: [1.5, 0.45, 1.5], a: stand([0.04, 1.24, 0.2], [1, -0.6, -0.5]), b: stand([0.03, 1.26, 0.52], [1, -0.6, -0.2]) },
  straightarm: {
    kind: 'ik', label: ['Arms up', 'Sweep to thighs'], cam: [1.8, 0.35, 0.9],
    a: stand([0.23, 1.72, 0.43], [0.4, -1, 0], 0.1), m: stand([0.23, 1.32, 0.53], [0.4, -1, -0.3], 0.1), b: stand([0.24, 0.92, 0.18], [0.4, 0, -1], 0.1),
  },
  facepull: { kind: 'ik', label: ['Reach', 'Pull to face'], cam: [1.5, 0.55, 1.3], a: stand([0.14, 1.5, 0.5], [1, -0.2, 0]), b: stand([0.24, 1.6, 0.08], [1, 0.1, -0.2]) },
  overheadext: { kind: 'ik', label: ['Behind head', 'Straighten'], cam: [1.8, 0.3, 0.8], a: stand([0.08, 1.48, -0.17], [0.3, 0.7, 0.8]), b: stand([0.13, 1.94, 0.04], [0.3, 0.2, 1]) },
  sidelyingrotation: {
    kind: 'ik', label: ['Forearm down', 'Rotate up'], cam: [0.2, 0.7, 1.8],
    a: {
      hipPos: [0, 0.18, 0], hipRoll: FLAT,
      handL: [-0.17, 0.2, 0.2], elbowPoleL: [1, 0.4, -0.3], handR: [-0.8, 0.06, 0.12], elbowPoleR: [0, 0, 1],
      footL: [0.86, 0.22, 0], footR: [0.86, 0.09, 0], kneePoleL: [0, 0, 1], kneePoleR: [0, 0, 1],
    },
    b: {
      hipPos: [0, 0.18, 0], hipRoll: FLAT,
      handL: [-0.17, 0.6, 0.1], elbowPoleL: [1, -0.3, -0.3], handR: [-0.8, 0.06, 0.12], elbowPoleR: [0, 0, 1],
      footL: [0.86, 0.22, 0], footR: [0.86, 0.09, 0], kneePoleL: [0, 0, 1], kneePoleR: [0, 0, 1],
    },
  },
  legpress: {
    kind: 'ik', label: ['Knees bent', 'Press away'], cam: [1.9, 0.35, 0.6], props: [[[0, 0.5, 0.62], [0, 1.0, 0.5]], [[0, 0.32, -0.3], [0, 0.95, -0.72]]],
    a: mirrored([0, 0.45, -0.2], [0.24, 0.42, -0.12], [0.3, 0, -1], { pitch: -0.7, foot: [0.14, 0.68, 0.2], knee: [0.2, 1, 0.2] }),
    b: mirrored([0, 0.45, -0.2], [0.24, 0.42, -0.12], [0.3, 0, -1], { pitch: -0.7, foot: [0.14, 0.8, 0.5], knee: [0.2, 1, 0.2] }),
  },
  splitsquat: { kind: 'ik', label: ['Tall', 'Drop back knee'], cam: [1.9, 0.3, 0.8], a: legs([0, 0.86, -0.05], [0.11, 0.08, 0.3], [-0.11, 0.12, -0.45]), b: legs([0, 0.52, -0.07], [0.11, 0.08, 0.3], [-0.11, 0.12, -0.45], 0.1) },
  rearfootsplit: {
    kind: 'ik', label: ['Tall', 'Drop back knee'], cam: [1.9, 0.3, 0.8], props: bench(0.42, -0.75, -0.48),
    a: legs([0, 0.87, -0.05], [0.11, 0.08, 0.25], [-0.11, 0.52, -0.55]), b: legs([0, 0.55, -0.1], [0.11, 0.08, 0.25], [-0.11, 0.52, -0.55], 0.2),
  },
  stepup: {
    kind: 'ik', label: ['Foot on the step', 'Stand up on it'], cam: [1.9, 0.3, 0.8], props: bench(0.34, 0.14, 0.55),
    a: legs([0, 0.9, 0], [0.11, 0.43, 0.28], [-0.11, 0.08, -0.05], 0.2), b: legs([0, 1.29, 0.28], [0.11, 0.43, 0.28], [-0.11, 0.45, 0.24]),
  },
  cossack: {
    kind: 'ik', label: ['Wide stance', 'Sit to one side'], cam: [0.4, 0.35, 2.0],
    a: legs([0, 0.76, 0], [0.5, 0.08, 0], [-0.5, 0.08, 0], 0.15, [0.6, 0, 1]), b: legs([0.3, 0.45, -0.1], [0.5, 0.08, 0], [-0.5, 0.08, 0], 0.5, [0.6, 0, 1]),
  },
  skater: { kind: 'ik', label: ['Stand on one leg', 'Back knee to floor'], cam: [1.9, 0.3, 0.8], a: legs([0, 0.92, 0], [0.09, 0.08, 0.02], [-0.09, 0.2, -0.2]), b: legs([0, 0.52, -0.18], [0.09, 0.08, 0.02], [-0.09, 0.22, -0.6], 0.65) },
  singlerdl: { kind: 'ik', label: ['Stand on one leg', 'Hinge, free leg back'], cam: [1.9, 0.3, 0.7], a: legs([0, 0.94, 0], [0.09, 0.08, 0], [-0.09, 0.14, -0.08]), b: legs([0, 0.89, -0.08], [0.09, 0.08, 0], [-0.09, 0.86, -0.9], 1.3) },
  hipthrust: {
    kind: 'ik', label: ['Hips low', 'Hips up'], cam: [1.9, 0.45, 0.7], props: bench(0.37, -0.75, -0.42),
    a: mirrored([0, 0.16, -0.05], [0.2, 0.24, 0], [1, 0.4, 0], { pitch: -0.82, foot: [0.14, 0.08, 0.52], knee: [0.15, 1, 0.1] }),
    b: mirrored([0, 0.48, 0.07], [0.2, 0.56, 0.08], [1, 0.4, 0], { pitch: -FLAT, foot: [0.14, 0.08, 0.52], knee: [0.15, 1, 0.1] }),
  },
  singlebridge: {
    kind: 'ik', label: ['Hips down', 'Hips up on one leg'], cam: [1.8, 0.5, 0.9],
    a: { ...supine(0.11, [0.34, 0.05, 0.02], [1, 0, 0]), footR: [-0.12, 0.45, 0.82] },
    b: { ...supine(0.34, [0.34, 0.05, 0.02], [1, 0, 0], -2.05), hipPos: [0, 0.34, 0.05], footR: [-0.12, 0.72, 0.8] },
  },
  slidingcurl: {
    kind: 'ik', label: ['Legs long', 'Heels toward hips'], cam: [1.9, 0.5, 0.6],
    a: { ...supine(0.2, [0.34, 0.05, 0.02], [1, 0, 0], -1.76), footL: [0.12, 0.08, 0.9], footR: [-0.12, 0.08, 0.9] },
    b: { ...supine(0.34, [0.34, 0.05, 0.02], [1, 0, 0], -2.05), footL: [0.12, 0.08, 0.45], footR: [-0.12, 0.08, 0.45] },
  },
  pronecurl: {
    kind: 'ik', label: ['Legs long', 'Curl heels up'], cam: [1.9, 0.5, 0.6],
    a: mirrored([0, 0.12, -0.1], [0.3, 0.05, 0.65], [1, 0.2, 0], { pitch: FLAT, foot: [0.1, 0.09, -0.96], knee: [0, -1, 0] }),
    b: mirrored([0, 0.12, -0.1], [0.3, 0.05, 0.65], [1, 0.2, 0], { pitch: FLAT, foot: [0.1, 0.52, -0.46], knee: [0, -1, -0.2] }),
  },
  reversecrunch: {
    kind: 'ik', label: ['Knees over hips', 'Curl hips off floor'], cam: [1.9, 0.5, 0.6],
    a: mirrored([0, 0.11, 0.1], [0.34, 0.05, 0.02], [1, 0, 0], { pitch: -FLAT, foot: [0.12, 0.5, 0.5], knee: [0.1, 1, -0.2] }),
    b: mirrored([0, 0.29, 0.02], [0.34, 0.05, 0.02], [1, 0, 0], { pitch: -1.95, foot: [0.12, 0.72, 0.14], knee: [0.1, 1, -0.6] }),
  },
  hollow: {
    kind: 'ik', label: ['Hold', 'Low back down'], cam: [1.9, 0.5, 0.6],
    a: mirrored([0, 0.12, 0], [0.18, 0.34, -0.93], [0.5, 1, 0], { pitch: -FLAT, spine: 0.22, foot: [0.1, 0.34, 0.84], knee: [0.05, 1, 0] }),
    b: mirrored([0, 0.12, 0], [0.18, 0.38, -0.91], [0.5, 1, 0], { pitch: -FLAT, spine: 0.26, foot: [0.1, 0.38, 0.83], knee: [0.05, 1, 0] }),
  },
  ribchild: {
    kind: 'ik', label: ['Inhale into your back', 'Exhale, ribs down'], cam: [1.9, 0.5, 0.5], breath: BREATH,
    props: pillow(0.14, 0.25, -0.06, 0.2), a: childPose(0.05), b: childPose(0.17),
  },
  ribseated: {
    kind: 'ik', label: ['Inhale into your back', 'Exhale, ribs down'], cam: [1.9, 0.35, 0.7], breath: BREATH,
    props: [...bench(0.45, -0.2, 0.16), ...pillow(0.58, 0.7, 0.04, 0.24)], a: seatedReach(0.3), b: seatedReach(0.42),
  },
  squat: {
    kind: 'ik',
    label: ['Stand', 'Sit back and down'],
    cam: [1.7, 0.35, 1.3],
    a: {
      hipPos: [0, 0.94, 0],
      hipPitch: 0.04,
      spinePitch: 0.04,
      handL: [0.2, 1.25, 0.34],
      handR: [-0.2, 1.25, 0.34],
      elbowPoleL: [0.3, -0.8, -0.2],
      elbowPoleR: [-0.3, -0.8, -0.2],
      footL: [0.14, 0.08, 0.02],
      footR: [-0.14, 0.08, 0.02],
      kneePoleL: [0.25, 0.1, 1],
      kneePoleR: [-0.25, 0.1, 1],
    },
    b: {
      hipPos: [0, 0.54, -0.22],
      hipPitch: 0.35,
      spinePitch: 0.2,
      handL: [0.16, 1.02, 0.42],
      handR: [-0.16, 1.02, 0.42],
      elbowPoleL: [0.3, -0.8, -0.2],
      elbowPoleR: [-0.3, -0.8, -0.2],
      footL: [0.14, 0.08, 0.02],
      footR: [-0.14, 0.08, 0.02],
      kneePoleL: [0.28, 0.15, 1],
      kneePoleR: [-0.28, 0.15, 1],
    },
  },
  chest: {
    kind: 'ik',
    label: ['Hands at chest', 'Press forward'],
    cam: [1.6, 0.35, 1.4],
    a: {
      hipPos: [0, 0.94, 0],
      hipPitch: 0.04,
      handL: [0.22, 1.3, 0.18],
      handR: [-0.22, 1.3, 0.18],
      elbowPoleL: [0.6, -0.35, -1],
      elbowPoleR: [-0.6, -0.35, -1],
    },
    b: {
      hipPos: [0, 0.94, 0],
      hipPitch: 0.06,
      handL: [0.12, 1.32, 0.54],
      handR: [-0.12, 1.32, 0.54],
      elbowPoleL: [0.5, -0.4, -0.8],
      elbowPoleR: [-0.5, -0.4, -0.8],
    },
  },
  press: {
    kind: 'ik',
    label: ['Hands at shoulders', 'Press up'],
    cam: [1.2, 0.35, 1.8],
    a: {
      hipPos: [0, 0.94, 0],
      handL: [0.26, 1.44, 0.08],
      handR: [-0.26, 1.44, 0.08],
      elbowPoleL: [0.65, -0.4, 0.5],
      elbowPoleR: [-0.65, -0.4, 0.5],
    },
    b: {
      hipPos: [0, 0.94, 0],
      handL: [0.18, 1.92, 0.04],
      handR: [-0.18, 1.92, 0.04],
      elbowPoleL: [0.5, -0.2, 0.4],
      elbowPoleR: [-0.5, -0.2, 0.4],
    },
  },
  pulldown: {
    kind: 'ik',
    label: ['Arms up', 'Elbows down'],
    cam: [1.2, 0.35, 1.8],
    a: {
      hipPos: [0, 0.94, 0],
      handL: [0.28, 1.88, 0.14],
      handR: [-0.28, 1.88, 0.14],
      elbowPoleL: [0.6, -0.3, 0.4],
      elbowPoleR: [-0.6, -0.3, 0.4],
    },
    b: {
      hipPos: [0, 0.94, 0],
      spinePitch: -0.08,
      handL: [0.26, 1.4, 0.14],
      handR: [-0.26, 1.4, 0.14],
      elbowPoleL: [0.75, -0.6, 0.1],
      elbowPoleR: [-0.75, -0.6, 0.1],
    },
  },
  triext: {
    kind: 'ik',
    label: ['Elbows bent', 'Straighten'],
    cam: [1.6, 0.3, 1.4],
    a: {
      hipPos: [0, 0.94, 0],
      hipPitch: 0.08,
      handL: [0.18, 1.32, 0.24],
      handR: [-0.18, 1.32, 0.24],
      elbowPoleL: [0.2, -0.3, -1],
      elbowPoleR: [-0.2, -0.3, -1],
    },
    b: {
      hipPos: [0, 0.94, 0],
      hipPitch: 0.08,
      handL: [0.18, 0.9, 0.14],
      handR: [-0.18, 0.9, 0.14],
      elbowPoleL: [0.2, -0.3, -1],
      elbowPoleR: [-0.2, -0.3, -1],
    },
  },
};

/** A wireframe ball: a circle in each plane. */
function ball(c: Vec3, r: number): [Vec3, Vec3][] {
  const at = (plane: number, a: number): Vec3 => {
    const u = Math.cos(a) * r, v = Math.sin(a) * r;
    return plane === 0 ? [c[0] + u, c[1] + v, c[2]] : plane === 1 ? [c[0], c[1] + v, c[2] + u] : [c[0] + u, c[1], c[2] + v];
  };
  return [0, 1, 2].flatMap((p) => Array.from({ length: 16 }, (_, i): [Vec3, Vec3] => [at(p, (i * Math.PI) / 8), at(p, ((i + 1) * Math.PI) / 8)]));
}
/** A wall across the z axis, or a flat rectangle outline for it. */
const wall = (z: number, h = 0.9, half = 0.45): [Vec3, Vec3][] => [
  [[-half, 0, z], [-half, h, z]], [[half, 0, z], [half, h, z]], [[-half, h, z], [half, h, z]], [[-half, 0, z], [half, 0, z]],
  ...[1, 2, 3, 4, 5].map((n): [Vec3, Vec3] => [[-half, (h * n) / 6, z], [half, (h * n) / 6, z]]),
];
/** A round bolster lying across the body. */
const roll = ([x, y, z]: Vec3, r: number, half: number): [Vec3, Vec3][] => Array.from({ length: 12 }, (_, i) => {
  const at = (n: number, side: number): Vec3 => [x + side * half, y + Math.sin((n * Math.PI) / 6) * r, z + Math.cos((n * Math.PI) / 6) * r];
  return [[at(i, -1), at(i + 1, -1)], [at(i, 1), at(i + 1, 1)], [at(i, -1), at(i, 1)]] as [Vec3, Vec3][];
}).flat();
/** A wall across the x axis: what the soles push on when lying on one side. */
const sideWall = (x: number): [Vec3, Vec3][] => wall(x, 0.6).map(([a, b]): [Vec3, Vec3] => [[a[2], a[1], a[0]], [b[2], b[1], b[0]]]).map(([a, b]): [Vec3, Vec3] => [[a[0], a[1], a[2] + 0.3], [b[0], b[1], b[2] + 0.3]]);
const post = (x: number, z: number, h: number): [Vec3, Vec3] => [[x, 0, z], [x, h, z]];

/** A pose written joint by joint, for positions that differ between left and right. */
type Joints = [hip: Vec3, handL: Vec3, handR: Vec3, footL: Vec3, footR: Vec3];
function joints([hipPos, handL, handR, footL, footR]: Joints, o: { pitch?: number; roll?: number; spine?: number; kneeL?: Vec3; kneeR?: Vec3; elbowL?: Vec3; elbowR?: Vec3 } = {}): IKPose {
  return {
    hipPos, handL, handR, footL, footR, hipPitch: o.pitch ?? 0, hipRoll: o.roll ?? 0, spinePitch: o.spine ?? 0,
    elbowPoleL: o.elbowL ?? [0.5, -1, -0.3], elbowPoleR: o.elbowR ?? [-0.5, -1, -0.3], kneePoleL: o.kneeL ?? [0.1, 0.1, 1], kneePoleR: o.kneeR ?? [-0.1, 0.1, 1],
  };
}

const SLOW = { seconds: 10, out: 0.5 };
const still = (label: string): [string, string] => ['Inhale', `Exhale · ${label}`];
type Figure = Omit<IKFamily, 'kind'>;
/** A breathing position: the same pose, with the back rounding a little on the exhale. */
const breathing = (label: string, cam: Vec3, props: [Vec3, Vec3][], pose: (s: number) => IKPose, spine = 0): Figure =>
  ({ label: still(label), cam, props, breath: SLOW, a: pose(spine), b: pose(spine + 0.08) });
const moving = (label: [string, string], cam: Vec3, props: [Vec3, Vec3][], a: IKPose, b: IKPose): Figure => ({ label, cam, props, a, b });

/** The twelve edges of a box from its two opposite corners. */
function box([x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3): [Vec3, Vec3][] {
  const ys = [y0, y1].flatMap((y): [Vec3, Vec3][] => [[[x0, y, z0], [x1, y, z0]], [[x1, y, z0], [x1, y, z1]], [[x1, y, z1], [x0, y, z1]], [[x0, y, z1], [x0, y, z0]]]);
  return [...ys, ...[[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]): [Vec3, Vec3] => [[x!, y0, z!], [x!, y1, z!]])];
}

/** Lying on the left side facing +z, head toward +x: the top (right) limbs are drawn second in each pair. */
const onLeft = (handL: Vec3, handR: Vec3, footL: Vec3, footR: Vec3, o: { spine?: number; twist?: number; elbowL?: Vec3; elbowR?: Vec3; kneeL?: Vec3; kneeR?: Vec3 } = {}): IKPose => ({
  ...joints([[0, 0.18, 0], handL, handR, footL, footR], { roll: -FLAT, spine: o.spine, kneeL: o.kneeL ?? [0, 0, 1], kneeR: o.kneeR ?? [0, 0, 1], elbowL: o.elbowL ?? [0, 0, 1], elbowR: o.elbowR ?? [0, 1, 0] }),
  spineYaw: o.twist ?? 0,
});

/**
 * General positions an imported routine can show by naming one (`figure` in its file). The names describe the position,
 * not any particular program.
 */
export const FIGURES: Record<string, Figure> = {
  wall_sit_reach: breathing('reach', [1, 0.3, 0.35], wall(-0.49),
    (s) => mirrored([0, 0.11, -0.36], [0.2, 0.46, 0.36], [0.3, -1, 0], { spine: s, foot: [0.13, 0.08, 0.2], knee: [0.05, 1, 0.3] }), 0.22),
  side_lying_scissor: breathing('slide', [1, 0.85, 0.12], [...sideWall(-0.53), ...ball([-0.02, 0.18, 0.43], 0.11)],
    (s) => onLeft([0.72, 0.06, 0.12], [0.12, 0.2, 0.3], [-0.45, 0.1, 0.43], [-0.45, 0.34, 0.4], { spine: s, elbowL: [0, 0, 1], elbowR: [0.3, 1, 0] })),
  all_fours_ball: breathing('push back', [1, 0.2, 0.18], [...wall(-0.78), ...ball([0, 0.42, -0.5], 0.27)],
    (s) => mirrored([0, 0.51, -0.16], [0.21, 0.05, 0.34], [0.6, 0, -1], { pitch: 1.42, spine: s, foot: [0.11, 0.1, -0.62], knee: [0.05, -1, 0.6] })),
  hemi_extension: (() => {
    const legs = (raised: Vec3) => joints([[0, 0.58, 0], [0.06, 0.73, -0.12], [-0.06, 0.73, -0.12], raised, [-0.11, 0.38, 0.64]],
      { pitch: -FLAT, kneeL: [0.1, 0.4, -1], kneeR: [-0.1, 1, 0.3], elbowL: [1, -0.3, 0], elbowR: [-1, -0.3, 0] });
    const table = [...box([-0.3, 0.4, -0.85], [0.3, 0.46, 0.36]), post(-0.26, -0.8, 0.4), post(0.26, -0.8, 0.4), post(-0.26, 0.3, 0.4), post(0.26, 0.3, 0.4)];
    return moving(['Leg raised', 'Lower a little'], [1, 0.18, 0.02], [...table, ...roll([0, 0.55, 0.3], 0.09, 0.24)], legs([0.11, 1.28, 0.35]), legs([0.11, 1.15, 0.55]));
  })(),
  hooklying_band: breathing('knees out', [-1, 0.4, 0.12], [...box([-0.26, 0, 0.46], [0.26, 0.17, 0.74]), [[-0.17, 0.47, 0.33], [0.17, 0.47, 0.33]]],
    (s) => mirrored([0, 0.11, 0.1], [0.14, 0.22, 0.02], [1, 0.2, 0], { pitch: -FLAT, spine: s, foot: [0.12, 0.27, 0.57], knee: [0.12, 1, 0.1] })),
  lat_stretch: breathing('hips back', [-1, 0.12, 0.12], [post(-0.18, 0.6, 1.75)],
    (s) => joints([[0, 0.86, -0.18], [0.27, 0.78, 0.0], [-0.18, 1.24, 0.6], [0.12, 0.08, 0.14], [-0.12, 0.08, -0.26]], { pitch: 0.45, spine: s, elbowR: [-0.3, -1, 0] })),
  seated_box_reach: breathing('elbows down', [1, 0.14, 0.14], [...bench(0.45, -0.22, 0.12), [[0, 0.45, -0.22], [0, 1.05, -0.26]], ...box([-0.32, 0, 0.23], [0.32, 0.76, 0.66])],
    (s) => mirrored([0, 0.53, 0], [0.15, 1.04, 0.47], [0.1, -1, 0.5], { pitch: 0.06, spine: s, foot: [0.13, 0.08, 0.42], knee: [0.05, 1, 1] }), 0.1),
  kneeling_crossover: moving(['Turn and reach', 'Sit and breathe'], [-1, 0.22, 0.2], [],
    { ...joints([[0, 0.28, -0.1], [0.12, 0.77, 0.66], [-0.3, 0.2, -0.42], [0.11, 0.09, -0.22], [-0.11, 0.09, -0.22]], { kneeL: [0.05, -0.4, 1], kneeR: [-0.05, -0.4, 1], elbowL: [0, -1, 0], elbowR: [-1, 0, -0.3] }), spineYaw: -0.7 },
    { ...joints([[0, 0.28, -0.1], [0.15, 0.72, 0.6], [-0.3, 0.22, -0.4], [0.11, 0.09, -0.22], [-0.11, 0.09, -0.22]], { spine: 0.08, kneeL: [0.05, -0.4, 1], kneeR: [-0.05, -0.4, 1], elbowL: [0, -1, 0], elbowR: [-1, 0, -0.3] }), spineYaw: -0.5 }),
  ninety_ninety: breathing('hips lift', [0.06, 0.8, -1], [...wall(0.51), ...ball([0, 0.53, 0.02], 0.08)],
    (s) => mirrored([0, 0.11, 0], [0.05, 0.27, -0.16], [1, 0, 0], { pitch: -FLAT, spine: s, foot: [0.105, 0.55, 0.43], knee: [-0.12, 1, -0.3] })),
  side_lying_leg_lift: breathing('hold', [0.12, 0.6, 1], [...box([-1.02, 0, -0.14], [-0.68, 0.2, 0.2]), ...box([0.62, 0, -0.08], [0.78, 0.09, 0.1]), ...box([0.08, 0, -0.08], [0.26, 0.07, 0.14])],
    (s) => onLeft([0.72, 0.05, 0.48], [0.1, 0.38, 0.08], [-0.66, 0.08, 0.34], [-0.83, 0.3, 0.02], { spine: s, elbowL: [0, 0, 1], elbowR: [0.2, 1, 0] })),
  side_lying_reach: moving(['Arms long', 'Roll forward'], [0.15, 0.42, 1], box([0.02, 0, 0.2], [0.26, 0.14, 0.4]),
    onLeft([0.98, 0.05, 0.2], [0.76, 0.36, 0.2], [-0.86, 0.09, -0.06], [-0.46, 0.09, 0.42], { elbowL: [0, -1, 0], elbowR: [-0.6, 1, 0.3], kneeR: [0.3, 0, 1] }),
    onLeft([0.98, 0.05, 0.2], [0.74, 0.22, 0.36], [-0.86, 0.09, -0.06], [-0.46, 0.09, 0.42], { spine: 0.15, twist: 0.2, elbowL: [0, -1, 0], elbowR: [-0.6, 1, 0.3], kneeR: [0.3, 0, 1] })),
  wall_stride: breathing('press the foot', [-1, 0.45, -0.2], wall(0.6),
    (s) => joints([[0, 0.11, 0.05], [0.14, 0.53, -0.2], [0.04, 0.53, -0.18], [0.08, 0.57, 0.23], [-0.13, 0.52, 0.52]], { pitch: -FLAT, spine: s, kneeL: [0.1, 0.3, -1], kneeR: [-0.1, 1, -0.2], elbowL: [1, -0.3, 0], elbowR: [-1, -0.3, 0] })),
  side_lying_knee: breathing('hold', [1, 0.8, 0.42], [...sideWall(-0.53), ...box([0.12, 0, -0.1], [0.3, 0.07, 0.14])],
    (s) => onLeft([0.72, 0.06, 0.12], [0.08, 0.36, 0.06], [-0.45, 0.1, 0.43], [-0.45, 0.34, 0.4], { spine: s, elbowL: [0, 0, 1], elbowR: [0, 1, -0.4] })),
  inchworm_reach: (() => {
    const down = mirrored([0, 0.84, -0.26], [0.23, 0.05, 0.36], [0.8, 0.2, -0.5], { pitch: 2.3, foot: [0.13, 0.08, -0.62], knee: [0.05, 0, 1] });
    return moving(['Reach to the leg', 'Both hands down'], [-1, 0.25, 0.35], [], { ...down, handR: [0.1, 0.22, -0.52] }, down);
  })(),
  supported_lunge: moving(['Upright', 'Shift forward'], [1, 0.25, 0.35], [...box([0.0, 0.34, 0.12], [0.24, 0.42, 0.72]), post(0.06, 0.16, 0.34), post(0.18, 0.68, 0.34), post(-0.24, 0.6, 1.55)],
    joints([[0, 0.66, -0.12], [0.29, 0.52, -0.14], [-0.24, 1.08, 0.42], [0.12, 0.5, 0.3], [-0.11, 0.1, -0.62]], { kneeL: [0.15, 0.5, 1], kneeR: [-0.05, -1, 0.6], elbowR: [-0.3, -1, 0] }),
    joints([[0, 0.63, 0.04], [0.29, 0.5, 0.02], [-0.24, 1.06, 0.48], [0.12, 0.5, 0.3], [-0.11, 0.1, -0.62]], { pitch: 0.08, kneeL: [0.15, 0.5, 1], kneeR: [-0.05, -1, 0.6], elbowR: [-0.3, -1, 0] })),
};

type Dirs = [footL?: Aim, footR?: Aim, handL?: Aim, handR?: Aim];
const FLOOR_FOOT: Aim = [[0, 0, 1], [0, -1, 0]];
/** Sole flat on a wall beyond the feet of someone on their back. */
const ON_WALL: Aim = [[0, 1, 0], [0, 0, 1]];
/** Sole flat on a wall past the feet of someone lying on their side. */
const SIDE_WALL: Aim = [[0, 0, 1], [-1, 0, 0]];
const TOES_DOWN: Aim = [[0, -1, 0], [0, 0, -1]];
const DOWN: Vec3 = [0, -1, 0];
const UP: Vec3 = [0, 1, 0];
const bellyL: Aim = [[-1, 0, 0.1], DOWN];
const bellyR: Aim = [[1, 0, 0.1], DOWN];
const floorHand: Aim = [[0, 0, 1], DOWN];
const underHead: Aim = [[0, 0, -1], UP];
const onHip: Aim = [[-0.3, -0.2, 1], DOWN];
const FIGURE_DIRS: Record<string, Dirs> = {
  wall_sit_reach: [FLOOR_FOOT, FLOOR_FOOT, floorHand, floorHand],
  side_lying_scissor: [SIDE_WALL, SIDE_WALL, underHead, [[-0.3, -1, 0], [0, 0, -1]]],
  all_fours_ball: [TOES_DOWN, TOES_DOWN, floorHand, floorHand],
  hemi_extension: [[[0, 0.72, -0.7], [0, 0.7, 0.72]], [[0, -0.15, 1], [0, -1, -0.15]], bellyL, bellyR],
  hooklying_band: [FLOOR_FOOT, FLOOR_FOOT, bellyL, bellyR],
  lat_stretch: [FLOOR_FOOT, FLOOR_FOOT, [[0, -1, 0], [-1, 0, 0]], [[0, 0, 1], [1, 0, 0]]],
  seated_box_reach: [FLOOR_FOOT, FLOOR_FOOT, [[0, 1, 0], [0, 0, -1]], [[0, 1, 0], [0, 0, -1]]],
  kneeling_crossover: [[[0, 0, -1], UP], [[0, 0, -1], UP], [[0, 0, 1], DOWN], [[0, -1, -0.2], [1, 0, 0]]],
  ninety_ninety: [ON_WALL, ON_WALL, bellyL, bellyR],
  side_lying_leg_lift: [SIDE_WALL, [[0, -0.3, 1], [-1, 0, 0]], [[0, 0, 1], UP], onHip],
  side_lying_reach: [SIDE_WALL, SIDE_WALL, [[1, 0, 0], UP], [[1, 0, -0.5], DOWN]],
  wall_stride: [[[0, 0.6, -0.8], [0, 0.8, 0.6]], ON_WALL, [[-1, -0.2, 0], [0, -0.3, 1]], [[1, -0.2, 0], [0, -0.3, 1]]],
  side_lying_knee: [SIDE_WALL, SIDE_WALL, underHead, onHip],
  inchworm_reach: [FLOOR_FOOT, FLOOR_FOOT, floorHand, floorHand],
  supported_lunge: [FLOOR_FOOT, TOES_DOWN, [[0, -1, 0], [-1, 0, 0]], [[0, 0, 1], [1, 0, 0]]],
};
for (const [name, [footDirL, footDirR, handDirL, handDirR]] of Object.entries(FIGURE_DIRS)) {
  const f = FIGURES[name]!;
  for (const pose of [f.a, f.b]) Object.assign(pose, { footDirL, footDirR, handDirL, handDirR });
}
// the reaching hand turns back toward the feet
FIGURES.inchworm_reach!.a = { ...FIGURES.inchworm_reach!.a, handDirR: [[0.2, -0.3, -1], DOWN] };

export const CLIP_FAMILIES: Record<string, { clip: string; cam?: Vec3; label: [string, string] }> = {
  bridge: { clip: 'glute-bridge', cam: [1.8, 0.45, 1.0], label: ['Lie down', 'Hips up'] },
  hinge: { clip: 'good-morning-bodyweight', cam: [1.9, 0.3, 1.0], label: ['Stand tall', 'Hips back'] },
  row: { clip: 'hinge-row-no-weight', cam: [1.6, 0.35, 1.4], label: ['Reach', 'Pull elbows back'] },
  revfly: { clip: 'hinge-reverse-fly', cam: [1.6, 0.35, 1.4], label: ['Arms down', 'Open wide'] },
  lunge: { clip: 'reverse-lunge-knee-drive', cam: [1.7, 0.35, 1.3], label: ['Stand', 'Step back & lunge'] },
  calf: { clip: 'calf-raise', cam: [1.7, 0.15, 1.2], label: ['Flat', 'Up on toes'] },
  curl: { clip: 'biceps-curl', cam: [1.5, 0.3, 1.4], label: ['Arms down', 'Curl up'] },
  latraise: { clip: 'lateral-raise', cam: [1.2, 0.35, 1.8], label: ['Arms down', 'Raise to sides'] },
  yraise: { clip: 'y-raise', cam: [1.3, 0.35, 1.7], label: ['Arms down', 'Raise to Y'] },
  wpull: { clip: 'w-squeeze', cam: [1.3, 0.35, 1.7], label: ['Reach', 'Squeeze W'] },
  pullapart: { clip: 'pull-aparts', cam: [1.2, 0.35, 1.8], label: ['Hands forward', 'Pull apart'] },
  extrot: { clip: 'external-rotation', cam: [1.4, 0.3, 1.5], label: ['Inward', 'Rotate out'] },
  kickback: { clip: 'triceps-kickback', cam: [1.8, 0.3, 1.0], label: ['Elbows bent', 'Extend back'] },
  proney: { clip: 'prone-y-raise', cam: [1.8, 0.55, 0.9], label: ['Lie face down', 'Lift arms in Y'] },
  pronew: { clip: 'prone-w-squeeze', cam: [1.8, 0.55, 0.9], label: ['Lie face down', 'Squeeze W'] },
  pronesuper: { clip: 'prone-superman', cam: [1.8, 0.55, 0.9], label: ['Lie face down', 'Lift chest & legs'] },
  proneswim: { clip: 'prone-swimmers', cam: [1.8, 0.55, 0.9], label: ['Lie face down', 'Sweep arms'] },
  cobra: { clip: 'gentle-cobra', cam: [1.8, 0.5, 0.9], label: ['Lie face down', 'Lift chest'] },
  snowangel: { clip: 'lying-snow-angel', cam: [1.5, 1.2, 0.9], label: ['Arms at sides', 'Sweep overhead'] },
  wallangel: { clip: 'standing-snow-angel', cam: [1.2, 0.35, 1.8], label: ['Arms down', 'Slide overhead'] },
  birddog: { clip: 'bird-dog', cam: [1.8, 0.5, 1.0], label: ['On all fours', 'Reach opposite limbs'] },
  deadbug: { clip: 'dead-bug', cam: [1.8, 0.5, 1.0], label: ['Arms & knees up', 'Extend opposite'] },
  plank: { clip: 'plank-full', cam: [1.8, 0.45, 0.9], label: ['Hold', 'Brace core'] },
  bicycle: { clip: 'slow-bicycle-legs', cam: [1.8, 0.45, 1.0], label: ['Lie back', 'Cycle legs'] },
  donkey: { clip: 'donkey-kick', cam: [1.8, 0.45, 1.0], label: ['On all fours', 'Kick heel up'] },
  hamcurl: { clip: 'standing-hamstring-curl', cam: [1.7, 0.3, 1.2], label: ['Leg straight', 'Curl heel back'] },
  catcow: { clip: 'cat-cow', cam: [1.8, 0.45, 1.0], label: ['Round back', 'Arch back'] },
  chintuck: { clip: 'chin-tuck', cam: [1.4, 0.35, 1.3], label: ['Relaxed', 'Draw chin back'] },
  openbook: { clip: 'open-book', cam: [1.6, 0.65, 1.2], label: ['Hands together', 'Open chest'] },
  hipflexor: { clip: 'lunge-hip-flexor-stretch', cam: [1.7, 0.35, 1.2], label: ['Half kneeling', 'Shift forward'] },
  thoracic: { clip: 'thoracic-reach-up', cam: [1.5, 0.35, 1.5], label: ['Neutral', 'Reach & extend'] },
  cheststretch: { clip: 'arms-back-chest-stretch', cam: [1.5, 0.35, 1.4], label: ['Relaxed', 'Open chest'] },
  necktilt: { clip: 'trap-stretch', cam: [1.2, 0.35, 1.5], label: ['Upright', 'Tilt ear away'] },
};

const MAP: Record<string, string[]> = {
  // IK gym/band families
  pushup: ['push_up'],
  narrowpushup: ['close_grip_push_up', 'diamond_push_up'],
  archerpushup: ['archer_push_up'],
  inclinepushup: ['incline_push_up'],
  declinepushup: ['feet_elevated_push_up'],
  scappushup: ['scap_push_up'],
  pikepushup: ['pike_push_up'],
  elevatedpike: ['elevated_pike_push_up'],
  sideplank: ['side_plank_hip_raise'],
  squat: ['bodyweight_squat', 'band_squat', 'db_goblet_squat', 'back_squat'],
  legpress: ['leg_press'],
  chest: ['band_chest_press'],
  standfly: ['band_chest_fly'],
  serratus: ['band_serratus_punch'],
  pallof: ['band_pallof_press'],
  floorpress: ['db_floor_press'],
  benchpress: ['bench_press', 'db_bench_press'],
  inclinepress: ['db_incline_press'],
  lyingfly: ['db_chest_fly'],
  pullover: ['db_pullover'],
  press: ['band_overhead_press', 'band_single_arm_overhead_press', 'db_shoulder_press'],
  pulldown: ['band_pulldown', 'lat_pulldown'],
  straightarm: ['band_straight_arm_pulldown'],
  facepull: ['band_face_pull', 'suspension_face_pull'],
  pullup: ['pull_up', 'chin_up', 'assisted_pull_up', 'negative_pull_up'],
  scappullup: ['scap_pull_up'],
  kneeraise: ['hanging_knee_raise'],
  triext: ['band_pushdown'],
  overheadext: ['band_overhead_triceps', 'db_overhead_triceps'],
  invrow: ['inverted_row', 'suspension_row'],
  bentrow: ['band_bent_over_row', 'db_row', 'barbell_row', 'db_bent_over_row', 'db_chest_supported_row'],
  sidelyingrotation: ['db_side_lying_external_rotation'],
  splitsquat: ['split_squat', 'db_split_squat', 'band_split_squat'],
  rearfootsplit: ['rear_foot_split_squat'],
  stepup: ['step_up'],
  cossack: ['cossack_squat'],
  skater: ['skater_squat'],
  singlerdl: ['single_leg_rdl_bw', 'db_single_leg_rdl'],
  hipthrust: ['band_hip_thrust', 'db_hip_thrust', 'shoulder_elevated_hip_thrust'],
  singlebridge: ['single_leg_glute_bridge'],
  slidingcurl: ['sliding_leg_curl'],
  pronecurl: ['db_leg_curl'],
  reversecrunch: ['reverse_crunch'],
  hollow: ['hollow_body_hold'],
  // Baked desk-break clip families
  bridge: ['glute_bridge', 'banded_glute_bridge', 'frog_pump'],
  hinge: ['band_rdl', 'db_rdl', 'deadlift', 'band_good_morning', 'db_good_morning', 'band_pull_through'],
  row: ['band_row', 'band_single_arm_row'],
  revfly: ['band_reverse_fly', 'db_reverse_fly', 'db_chest_supported_reverse_fly'],
  lunge: ['reverse_lunge'],
  calf: ['calf_raise', 'single_leg_calf_raise', 'band_calf_raise', 'db_calf_raise'],
  curl: ['band_curl', 'band_hammer_curl', 'db_curl', 'db_hammer_curl', 'db_incline_curl'],
  latraise: ['band_lateral_raise', 'db_lateral_raise'],
  yraise: ['band_y_raise'],
  wpull: ['band_w_pull'],
  pullapart: ['band_pull_apart'],
  extrot: ['band_external_rotation'],
  kickback: ['band_triceps_kickback'],
  proney: ['prone_y_raise', 'prone_t_raise', 'db_incline_y_raise'],
  pronew: ['prone_w_raise'],
  pronesuper: ['back_extension_floor', 'superman'],
  proneswim: ['prone_swimmer'],
  cobra: ['prone_cobra'],
  snowangel: ['reverse_snow_angel'],
  wallangel: ['wall_angel', 'band_wall_slide'],
  birddog: ['bird_dog'],
  deadbug: ['dead_bug'],
  plank: ['rkc_plank'],
  bicycle: ['bicycle_crunch'],
  donkey: ['band_glute_kickback'],
  hamcurl: ['band_leg_curl'],
  // Mobility IDs
  ribchild: ['rib_setup_child', 'rib_child_pose'],
  ribseated: ['rib_setup_seated', 'rib_seated_reach'],
  catcow: ['cat_camel'],
  chintuck: ['chin_tuck'],
  openbook: ['open_book'],
  hipflexor: ['hip_flexor'],
  thoracic: ['thoracic_extension'],
  cheststretch: ['doorway_pec'],
  necktilt: ['upper_trap'],
};

export const POSE_OF: Record<string, PoseSpec> = {};
for (const [famKey, ids] of Object.entries(MAP)) {
  const spec: PoseSpec | undefined =
    IK_FAMILIES[famKey] ?? (CLIP_FAMILIES[famKey] ? { kind: 'clip', ...CLIP_FAMILIES[famKey]! } : undefined);
  if (spec) {
    for (const id of ids) POSE_OF[id] = spec;
  }
}

for (const [name, f] of Object.entries(FIGURES)) POSE_OF[`fig_${name}`] = { kind: 'ik', ...f };

export const hasPose = (id: string) => id in POSE_OF;

/** Where the resistance band sits, for exercises that use one. Drawn in the 3D guide so the set-up is obvious. */
export type BandAnchor = 'feet' | 'high' | 'front' | 'behind' | 'hands' | 'knees';
export const BAND_NOTE: Record<BandAnchor, string> = {
  feet: 'Band: stand on it, hold the ends',
  high: 'Band: anchor it high (door top or bar)',
  front: 'Band: anchor it in front at chest height',
  behind: 'Band: anchor it behind you at chest height',
  hands: 'Band: hold it between your hands',
  knees: 'Band: loop it just above your knees',
};
const BAND_ANCHORS: Record<BandAnchor, string[]> = {
  feet: ['band_squat', 'band_overhead_press', 'band_single_arm_overhead_press', 'band_curl', 'band_hammer_curl', 'band_lateral_raise', 'band_rdl',
    'band_good_morning', 'band_calf_raise', 'band_split_squat', 'band_bent_over_row', 'band_reverse_fly', 'band_pull_through', 'band_y_raise',
    'band_triceps_kickback', 'band_overhead_triceps'],
  high: ['band_pulldown', 'band_straight_arm_pulldown', 'band_pushdown'],
  front: ['band_row', 'band_single_arm_row', 'band_face_pull', 'band_external_rotation', 'band_pallof_press'],
  behind: ['band_chest_press', 'band_chest_fly', 'band_serratus_punch'],
  hands: ['band_pull_apart', 'band_w_pull'],
  knees: ['banded_glute_bridge', 'band_hip_thrust'],
};
export const BAND_OF: Record<string, BandAnchor> = {};
for (const [k, ids] of Object.entries(BAND_ANCHORS)) for (const id of ids) BAND_OF[id] = k as BandAnchor;
