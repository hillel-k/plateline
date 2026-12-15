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

export interface IKPose {
  /** World-space hip position (rest = [0, 0.95, 0]). */
  hipPos: Vec3;
  /** Whole-body pitch in radians (+ = face down / lean forward, - = lean back). */
  hipPitch?: number;
  /** Additional spine pitch in radians (+ = flex forward, - = arch back). */
  spinePitch?: number;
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
  cam?: Vec3;
  barY?: number;
  label: [string, string];
}

export interface ClipEntry {
  kind: 'clip';
  clip: string;
  cam?: Vec3;
  label: [string, string];
}

export type PoseSpec = IKFamily | ClipEntry;

export const IK_FAMILIES: Record<string, IKFamily> = {
  pushup: {
    kind: 'ik',
    label: ['Top', 'Bottom'],
    cam: [1.8, 0.55, 0.9],
    a: {
      hipPos: [0, 0.42, -0.24],
      hipPitch: 1.24,
      spinePitch: 0.04,
      handL: [0.22, 0.04, 0.48],
      handR: [-0.22, 0.04, 0.48],
      elbowPoleL: [0.6, 0.3, -0.7],
      elbowPoleR: [-0.6, 0.3, -0.7],
      footL: [0.1, 0.06, -0.76],
      footR: [-0.1, 0.06, -0.76],
      kneePoleL: [0.1, -0.8, 0.2],
      kneePoleR: [-0.1, -0.8, 0.2],
    },
    b: {
      hipPos: [0, 0.24, -0.24],
      hipPitch: 1.44,
      spinePitch: 0.02,
      handL: [0.24, 0.04, 0.48],
      handR: [-0.24, 0.04, 0.48],
      elbowPoleL: [0.8, 0.5, -0.6],
      elbowPoleR: [-0.8, 0.5, -0.6],
      footL: [0.1, 0.06, -0.76],
      footR: [-0.1, 0.06, -0.76],
      kneePoleL: [0.1, -0.8, 0.2],
      kneePoleR: [-0.1, -0.8, 0.2],
    },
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
  pullup: {
    kind: 'ik',
    label: ['Hang', 'Chin over bar'],
    cam: [1.2, 0.25, 1.9],
    barY: 2.02,
    a: {
      hipPos: [0, 0.62, 0],
      handL: [0.28, 2.02, 0.02],
      handR: [-0.28, 2.02, 0.02],
      elbowPoleL: [0.5, -0.2, 0.4],
      elbowPoleR: [-0.5, -0.2, 0.4],
      footL: [0.1, 0.08, -0.24],
      footR: [-0.1, 0.08, -0.24],
      kneePoleL: [0.1, 0.1, 1],
      kneePoleR: [-0.1, 0.1, 1],
    },
    b: {
      hipPos: [0, 1.04, 0],
      spinePitch: -0.1,
      handL: [0.28, 2.02, 0.02],
      handR: [-0.28, 2.02, 0.02],
      elbowPoleL: [0.7, -0.6, 0.2],
      elbowPoleR: [-0.7, -0.6, 0.2],
      footL: [0.1, 0.36, -0.24],
      footR: [-0.1, 0.36, -0.24],
      kneePoleL: [0.1, 0.1, 1],
      kneePoleR: [-0.1, 0.1, 1],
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
  invrow: {
    kind: 'ik',
    label: ['Arms straight', 'Pull chest up'],
    cam: [1.8, 0.45, 0.9],
    a: {
      hipPos: [0, 0.38, -0.16],
      hipPitch: -1.12,
      handL: [0.24, 0.98, 0.2],
      handR: [-0.24, 0.98, 0.2],
      elbowPoleL: [0.5, -0.4, -0.5],
      elbowPoleR: [-0.5, -0.4, -0.5],
      footL: [0.1, 0.06, -0.76],
      footR: [-0.1, 0.06, -0.76],
      kneePoleL: [0.1, 0.8, 0.3],
      kneePoleR: [-0.1, 0.8, 0.3],
    },
    b: {
      hipPos: [0, 0.56, -0.08],
      hipPitch: -0.92,
      handL: [0.24, 0.98, 0.2],
      handR: [-0.24, 0.98, 0.2],
      elbowPoleL: [0.7, -0.7, -0.5],
      elbowPoleR: [-0.7, -0.7, -0.5],
      footL: [0.1, 0.06, -0.76],
      footR: [-0.1, 0.06, -0.76],
      kneePoleL: [0.1, 0.8, 0.3],
      kneePoleR: [-0.1, 0.8, 0.3],
    },
  },
};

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
  curlup: { clip: 'gentle-curl-up', cam: [1.8, 0.45, 1.0], label: ['Lie back', 'Curl up'] },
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
  pushup: ['push_up', 'incline_push_up', 'feet_elevated_push_up', 'close_grip_push_up', 'diamond_push_up', 'archer_push_up', 'scap_push_up', 'pike_push_up', 'elevated_pike_push_up', 'side_plank_hip_raise'],
  squat: ['bodyweight_squat', 'band_squat', 'db_goblet_squat', 'back_squat', 'leg_press'],
  chest: ['band_chest_press', 'bench_press', 'db_bench_press', 'db_floor_press', 'db_incline_press', 'band_chest_fly', 'db_chest_fly', 'band_serratus_punch', 'band_pallof_press'],
  press: ['band_overhead_press', 'band_single_arm_overhead_press', 'db_shoulder_press'],
  pulldown: ['band_pulldown', 'lat_pulldown', 'band_straight_arm_pulldown', 'band_face_pull', 'suspension_face_pull', 'db_pullover'],
  pullup: ['pull_up', 'chin_up', 'assisted_pull_up', 'negative_pull_up', 'scap_pull_up', 'hanging_knee_raise'],
  triext: ['band_pushdown', 'band_overhead_triceps', 'db_overhead_triceps'],
  invrow: ['inverted_row', 'suspension_row'],
  // Baked desk-break clip families
  bridge: ['glute_bridge', 'banded_glute_bridge', 'frog_pump', 'single_leg_glute_bridge', 'band_hip_thrust', 'db_hip_thrust', 'shoulder_elevated_hip_thrust'],
  hinge: ['band_rdl', 'db_rdl', 'deadlift', 'band_good_morning', 'db_good_morning', 'band_pull_through', 'single_leg_rdl_bw', 'db_single_leg_rdl'],
  row: ['band_row', 'band_single_arm_row', 'band_bent_over_row', 'db_row', 'barbell_row', 'db_bent_over_row', 'db_chest_supported_row'],
  revfly: ['band_reverse_fly', 'db_reverse_fly', 'db_chest_supported_reverse_fly'],
  lunge: ['reverse_lunge', 'split_squat', 'rear_foot_split_squat', 'db_split_squat', 'band_split_squat', 'step_up', 'cossack_squat', 'skater_squat'],
  calf: ['calf_raise', 'single_leg_calf_raise', 'band_calf_raise', 'db_calf_raise'],
  curl: ['band_curl', 'band_hammer_curl', 'db_curl', 'db_hammer_curl', 'db_incline_curl'],
  latraise: ['band_lateral_raise', 'db_lateral_raise'],
  yraise: ['band_y_raise'],
  wpull: ['band_w_pull'],
  pullapart: ['band_pull_apart'],
  extrot: ['band_external_rotation', 'db_side_lying_external_rotation'],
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
  curlup: ['reverse_crunch', 'hollow_body_hold'],
  bicycle: ['bicycle_crunch'],
  donkey: ['band_glute_kickback'],
  hamcurl: ['band_leg_curl', 'db_leg_curl', 'sliding_leg_curl'],
  // Mobility IDs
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
