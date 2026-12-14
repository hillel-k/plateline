import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { cn } from '@/lib/utils';

/**
 * Uniform 3D exercise execution library built on the `shlomorsh/desk-break` (MIT)
 * mannequin skeleton (`./models/exercises.glb`):
 *  - Baked `AnimationClip`s played via `THREE.AnimationMixer` for mobility & bodyweight/DB/band moves.
 *  - World-space 2-bone IK solver for gym/band movements not in `desk-break`
 *    (push-ups, band chest press, overhead press, pull-ups, pulldowns, squats, triceps pushdowns, inverted rows).
 * Both `mesh` and `lines` modes read the exact same animated bone world transforms.
 */

type Vec3 = [number, number, number];

interface IKPose {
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

interface IKFamily {
  kind: 'ik';
  a: IKPose;
  b: IKPose;
  cam?: Vec3;
  barY?: number;
  label: [string, string];
}

interface ClipEntry {
  kind: 'clip';
  clip: string;
  cam?: Vec3;
  label: [string, string];
}

type PoseSpec = IKFamily | ClipEntry;

const IK_FAMILIES: Record<string, IKFamily> = {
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

const CLIP_FAMILIES: Record<string, { clip: string; cam?: Vec3; label: [string, string] }> = {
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

const POSE_OF: Record<string, PoseSpec> = {};
for (const [famKey, ids] of Object.entries(MAP)) {
  const spec: PoseSpec | undefined =
    IK_FAMILIES[famKey] ?? (CLIP_FAMILIES[famKey] ? { kind: 'clip', ...CLIP_FAMILIES[famKey]! } : undefined);
  if (spec) {
    for (const id of ids) POSE_OF[id] = spec;
  }
}

export const hasPose = (id: string) => id in POSE_OF;

type Viewpoint = '3/4' | 'side' | 'front' | 'top';
const VIEWPOINTS: { id: Viewpoint; label: string; dir?: Vec3 }[] = [
  { id: '3/4', label: '3/4' },
  { id: 'side', label: 'Side', dir: [1, 0.2, 0.05] },
  { id: 'front', label: 'Front', dir: [0.05, 0.2, 1] },
  { id: 'top', label: 'Top', dir: [0.05, 1, 0.25] },
];

const SKELETON_EDGES: [string, string][] = [
  ['hips', 'spine'],
  ['spine', 'neck'],
  ['spine', 'armL'],
  ['armL', 'elbowL'],
  ['elbowL', 'handL'],
  ['spine', 'armR'],
  ['armR', 'elbowR'],
  ['elbowR', 'handR'],
  ['hips', 'legL'],
  ['legL', 'kneeL'],
  ['kneeL', 'footL'],
  ['hips', 'legR'],
  ['legR', 'kneeR'],
  ['kneeR', 'footR'],
  ['legL', 'legR'],
  ['armL', 'armR'],
];

const SKELETON_JOINTS = [
  'hips', 'spine', 'neck',
  'armL', 'elbowL', 'handL',
  'armR', 'elbowR', 'handR',
  'legL', 'kneeL', 'footL',
  'legR', 'kneeR', 'footR',
];

interface LoadedRig {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

let gltfPromise: Promise<LoadedRig> | null = null;
function loadExerciseRig(): Promise<LoadedRig> {
  if (!gltfPromise) {
    gltfPromise = new GLTFLoader().loadAsync('./models/exercises.glb').then((g) => ({
      scene: g.scene,
      animations: g.animations,
    }));
  }
  return gltfPromise;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);
const lerpV3 = (a: Vec3, b: Vec3, k: number): Vec3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// Scratch objects for world-space 2-bone IK solver
const _pRoot = new THREE.Vector3();
const _toTarget = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _bend = new THREE.Vector3();
const _u1 = new THREE.Vector3();
const _u2 = new THREE.Vector3();
const _midPos = new THREE.Vector3();
const _xAxis = new THREE.Vector3();
const _yAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _qParent = new THREE.Quaternion();
const _qWorldRoot = new THREE.Quaternion();
const _qWorldMid = new THREE.Quaternion();
const _targetV = new THREE.Vector3();
const _poleV = new THREE.Vector3();

/**
 * World-space 2-bone analytical IK solver for bones whose local rest axis points along -Y.
 */
function solveTwoBoneIK(
  root: THREE.Bone,
  mid: THREE.Bone,
  end: THREE.Bone,
  targetWorld: Vec3,
  poleWorldDir: Vec3,
) {
  if (root.parent) root.parent.updateWorldMatrix(true, false);
  root.updateWorldMatrix(false, false);
  root.getWorldPosition(_pRoot);

  const l1 = mid.position.length() || 0.29;
  const l2 = end.position.length() || 0.25;

  _targetV.set(targetWorld[0], targetWorld[1], targetWorld[2]);
  _toTarget.subVectors(_targetV, _pRoot);
  const rawDist = _toTarget.length();
  const d = clamp(rawDist, Math.abs(l1 - l2) + 0.005, l1 + l2 - 0.005);
  if (rawDist > 1e-5) _dir.copy(_toTarget).divideScalar(rawDist);
  else _dir.set(0, -1, 0);

  // Law of cosines for bend angles
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  // Project pole direction orthogonal to _dir
  _poleV.set(poleWorldDir[0], poleWorldDir[1], poleWorldDir[2]);
  _bend.copy(_poleV).addScaledVector(_dir, -_poleV.dot(_dir));
  if (_bend.lengthSq() < 1e-6) {
    _bend.set(0, 0, 1).addScaledVector(_dir, -_dir.z);
    if (_bend.lengthSq() < 1e-6) _bend.set(1, 0, 0).addScaledVector(_dir, -_dir.x);
  }
  _bend.normalize();

  // Upper bone direction u1 & mid joint world position
  _u1.copy(_dir).multiplyScalar(cosA).addScaledVector(_bend, sinA).normalize();
  _midPos.copy(_pRoot).addScaledVector(_u1, l1);

  // Lower bone direction u2 toward clamped target
  _u2.copy(_pRoot).addScaledVector(_dir, d).sub(_midPos).normalize();

  // Root world orientation: -Y aligns with u1, +X = yAxis x bend
  _yAxis.copy(_u1).negate();
  _xAxis.crossVectors(_yAxis, _bend);
  if (_xAxis.lengthSq() < 1e-6) _xAxis.set(1, 0, 0);
  _xAxis.normalize();
  _zAxis.crossVectors(_xAxis, _yAxis).normalize();
  _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
  _qWorldRoot.setFromRotationMatrix(_mat4);

  if (root.parent) {
    root.parent.getWorldQuaternion(_qParent);
    root.quaternion.copy(_qParent).invert().multiply(_qWorldRoot);
  } else {
    root.quaternion.copy(_qWorldRoot);
  }

  // Mid world orientation: -Y aligns with u2, sharing hinge axis _xAxis
  _yAxis.copy(_u2).negate();
  _zAxis.crossVectors(_xAxis, _yAxis).normalize();
  _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
  _qWorldMid.setFromRotationMatrix(_mat4);
  mid.quaternion.copy(_qWorldRoot).invert().multiply(_qWorldMid);

  root.updateMatrixWorld(true);
}

export function Pose({ id, mode = 'mesh', compact = false }: { id: string; mode?: 'mesh' | 'lines'; compact?: boolean }) {
  const spec = POSE_OF[id]!;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState(0);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<Viewpoint>('3/4');
  const camControlRef = useRef<{ setDir: (dir: Vec3) => void; orbit: (dx: number, dy: number) => void } | null>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const preset = VIEWPOINTS.find((v) => v.id === view);
    const dir = preset?.dir ?? spec.cam ?? [1.6, 0.35, 1.4];
    camControlRef.current?.setDir(dir);
  }, [view, spec]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let dead = false;
    let raf = 0;
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isLines = mode === 'lines';
    const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

    const w = canvas.clientWidth || 320;
    const h = canvas.clientHeight || (compact ? 144 : 192);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, w / h, 0.1, 20);
    const cp = spec.cam ?? [1.6, 0.35, 1.4];
    cam.position.set(cp[0], cp[1] + 0.9, cp[2]);
    cam.lookAt(0, 0.9, 0);

    if (!isLines) {
      scene.add(new THREE.AmbientLight(0xffffff, 0.85));
      const key = new THREE.DirectionalLight(0xffffff, 1.7);
      key.position.set(2, 4, 3);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x38bdf8, 0.8);
      rim.position.set(-2, 2, -2);
      scene.add(rim);
    }

    // Subtle floor line / grid and pull-up bar
    const lineMat = new THREE.LineBasicMaterial({ color: 0x71717a, transparent: true, opacity: 0.45 });
    const floor = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.7, 0, 0), new THREE.Vector3(0.7, 0, 0)]),
      lineMat,
    );
    const grid = isLines ? new THREE.GridHelper(1.6, 8, isDark ? 0x3f3f46 : 0xd4d4d8, isDark ? 0x27272a : 0xe4e4e7) : null;
    if (grid) scene.add(grid);
    else scene.add(floor);

    if (spec.kind === 'ik' && spec.barY !== undefined) {
      const bar = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.55, spec.barY, 0.02), new THREE.Vector3(0.55, spec.barY, 0.02)]),
        new THREE.LineBasicMaterial({ color: isLines ? (isDark ? 0x38bdf8 : 0x0284c7) : 0xd4d4d8 }),
      );
      scene.add(bar);
    }

    // 3D lines skeleton & joint markers
    const skelPos = new Float32Array(SKELETON_EDGES.length * 2 * 3);
    const skelGeo = new THREE.BufferGeometry();
    skelGeo.setAttribute('position', new THREE.BufferAttribute(skelPos, 3));
    const skelLines = new THREE.LineSegments(
      skelGeo,
      new THREE.LineBasicMaterial({ color: isDark ? 0xf4f4f5 : 0x18181b }),
    );

    const jointPos = new Float32Array(SKELETON_JOINTS.length * 3);
    const jointGeo = new THREE.BufferGeometry();
    jointGeo.setAttribute('position', new THREE.BufferAttribute(jointPos, 3));
    const jointPoints = new THREE.Points(
      jointGeo,
      new THREE.PointsMaterial({ color: isDark ? 0x38bdf8 : 0x0284c7, size: compact ? 4.5 : 5.5, sizeAttenuation: false }),
    );
    if (isLines) {
      scene.add(skelLines);
      scene.add(jointPoints);
    }

    let model: THREE.Object3D | null = null;
    let mixer: THREE.AnimationMixer | null = null;
    let clipDur = 2.8;
    const rest = new Map<string, { q: THREE.Quaternion; p: THREE.Vector3 }>();
    const bones = new Map<string, THREE.Bone>();

    loadExerciseRig().then(({ scene: srcScene, animations }) => {
      if (dead) return;
      model = SkeletonUtils.clone(srcScene);
      model.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = o as THREE.Mesh;
          if (isLines) {
            m.visible = false;
          } else {
            m.frustumCulled = false;
          }
        }
        if ((o as THREE.Bone).isBone) {
          const b = o as THREE.Bone;
          bones.set(b.name, b);
          rest.set(b.name, { q: b.quaternion.clone(), p: b.position.clone() });
        }
      });
      scene.add(model);

      if (spec.kind === 'clip') {
        const clip = THREE.AnimationClip.findByName(animations, spec.clip);
        if (clip) {
          mixer = new THREE.AnimationMixer(model);
          mixer.clipAction(clip).play();
          clipDur = Math.max(0.5, clip.duration);
        }
      }

      setReady(true);

      const syncLines = () => {
        if (!isLines || !model) return;
        model.updateMatrixWorld(true);
        const vA = new THREE.Vector3();
        const vB = new THREE.Vector3();
        SKELETON_EDGES.forEach(([from, to], idx) => {
          const bA = bones.get(from);
          const bB = bones.get(to);
          if (!bA || !bB) return;
          bA.getWorldPosition(vA);
          bB.getWorldPosition(vB);
          const o = idx * 6;
          skelPos[o] = vA.x; skelPos[o + 1] = vA.y; skelPos[o + 2] = vA.z;
          skelPos[o + 3] = vB.x; skelPos[o + 4] = vB.y; skelPos[o + 5] = vB.z;
        });
        (skelGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

        SKELETON_JOINTS.forEach((nm, idx) => {
          const bn = bones.get(nm);
          if (!bn) return;
          bn.getWorldPosition(vA);
          const o = idx * 3;
          jointPos[o] = vA.x; jointPos[o + 1] = vA.y; jointPos[o + 2] = vA.z;
        });
        (jointGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      };

      const applyIK = (k: number) => {
        if (!model || spec.kind !== 'ik') return;
        bones.forEach((bn, nm) => {
          const r = rest.get(nm)!;
          bn.quaternion.copy(r.q);
          bn.position.copy(r.p);
        });

        const a = spec.a;
        const b = spec.b;
        const hips = bones.get('hips');
        const spine = bones.get('spine');
        if (hips) {
          const hp = lerpV3(a.hipPos, b.hipPos, k);
          hips.position.set(hp[0], hp[1], hp[2]);
          hips.rotation.set(lerp(a.hipPitch ?? 0, b.hipPitch ?? 0, k), 0, 0);
        }
        if (spine) {
          spine.rotation.set(lerp(a.spinePitch ?? 0, b.spinePitch ?? 0, k), 0, 0);
        }
        model.updateMatrixWorld(true);

        const armL = bones.get('armL'), elbowL = bones.get('elbowL'), handL = bones.get('handL');
        const armR = bones.get('armR'), elbowR = bones.get('elbowR'), handR = bones.get('handR');
        if (armL && elbowL && handL) {
          solveTwoBoneIK(armL, elbowL, handL, lerpV3(a.handL, b.handL, k), lerpV3(a.elbowPoleL, b.elbowPoleL, k));
        }
        if (armR && elbowR && handR) {
          solveTwoBoneIK(armR, elbowR, handR, lerpV3(a.handR, b.handR, k), lerpV3(a.elbowPoleR, b.elbowPoleR, k));
        }

        if (a.footL && b.footL && a.footR && b.footR) {
          const legL = bones.get('legL'), kneeL = bones.get('kneeL'), footL = bones.get('footL');
          const legR = bones.get('legR'), kneeR = bones.get('kneeR'), footR = bones.get('footR');
          if (legL && kneeL && footL) {
            solveTwoBoneIK(legL, kneeL, footL, lerpV3(a.footL, b.footL, k), lerpV3(a.kneePoleL ?? [0.2, 0.1, 1], b.kneePoleL ?? [0.2, 0.1, 1], k));
          }
          if (legR && kneeR && footR) {
            solveTwoBoneIK(legR, kneeR, footR, lerpV3(a.footR, b.footR, k), lerpV3(a.kneePoleR ?? [-0.2, 0.1, 1], b.kneePoleR ?? [-0.2, 0.1, 1], k));
          }
        }
      };

      const applyFrame = (tSec: number) => {
        if (spec.kind === 'clip' && mixer) {
          mixer.setTime(tSec);
        } else {
          const t = (tSec / 2.8) % 1;
          const k = ease(t < 0.5 ? t * 2 : (1 - t) * 2);
          applyIK(k);
        }
        syncLines();
      };

      // Compute bounding box from animated bone world positions at mid-pose so all orientations center cleanly
      const computePoseBox = () => {
        const box = new THREE.Box3();
        const v = new THREE.Vector3();
        model!.updateMatrixWorld(true);
        SKELETON_JOINTS.forEach((nm) => {
          const bn = bones.get(nm);
          if (bn) {
            bn.getWorldPosition(v);
            box.expandByPoint(v);
          }
        });
        box.expandByScalar(0.14);
        return box;
      };

      applyFrame(spec.kind === 'clip' ? clipDur * 0.5 : 1.4);
      const box = computePoseBox();
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.8);
      const dist = maxDim * (compact ? 2.2 : 2.05);
      const curDir = new THREE.Vector3(...cp).normalize();
      const syncCam = () => {
        cam.position.copy(center).addScaledVector(curDir, dist);
        cam.lookAt(center);
      };
      syncCam();
      camControlRef.current = {
        setDir: (d) => {
          curDir.set(d[0], d[1], d[2]).normalize();
          syncCam();
          if (reduced) renderer.render(scene, cam);
        },
        orbit: (dx, dy) => {
          const sph = new THREE.Spherical().setFromVector3(curDir);
          sph.theta -= dx * 0.012;
          sph.phi = Math.max(0.15, Math.min(Math.PI - 0.25, sph.phi - dy * 0.012));
          curDir.setFromSpherical(sph).normalize();
          syncCam();
          if (reduced) renderer.render(scene, cam);
        },
      };
      if (grid) grid.position.set(center.x, box.min.y, center.z);
      else floor.position.set(center.x, box.min.y, center.z);

      if (reduced) {
        renderer.render(scene, cam);
        return;
      }

      const start = performance.now();
      const tick = (now: number) => {
        if (dead) return;
        const elapsedSec = (now - start) / 1000;
        applyFrame(elapsedSec);
        renderer.render(scene, cam);
        const frac = spec.kind === 'clip' ? (elapsedSec % clipDur) / clipDur : ((elapsedSec / 2.8) % 1);
        setPhase(frac < 0.25 || frac >= 0.75 ? 0 : 1);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });

    return () => {
      dead = true;
      camControlRef.current = null;
      cancelAnimationFrame(raf);
      renderer.dispose();
    };
  }, [spec, mode, compact]);

  return (
    <div className="flex w-full flex-col items-center gap-1.5">
      <div className={cn(
        'relative w-full overflow-hidden',
        compact ? 'h-36 rounded-xl border bg-muted/20' : 'h-48 max-w-[280px]',
      )}>
        <canvas
          ref={canvasRef}
          className={cn('size-full', mode === 'lines' && 'cursor-grab touch-none active:cursor-grabbing')}
          aria-label={`3D demonstration: ${spec.label[0]} to ${spec.label[1]}`}
          onPointerDown={(e) => {
            if (mode !== 'lines') return;
            dragRef.current = { x: e.clientX, y: e.clientY };
            (e.currentTarget as HTMLCanvasElement).setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!dragRef.current || mode !== 'lines') return;
            const dx = e.clientX - dragRef.current.x;
            const dy = e.clientY - dragRef.current.y;
            dragRef.current = { x: e.clientX, y: e.clientY };
            camControlRef.current?.orbit(dx, dy);
          }}
          onPointerUp={() => { dragRef.current = null; }}
          onPointerCancel={() => { dragRef.current = null; }}
        />
        {mode === 'lines' && (
          <div className="absolute right-2 top-2 flex gap-1 rounded-lg border bg-background/80 p-0.5 backdrop-blur-sm">
            {VIEWPOINTS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setView(v.id)}
                className={cn(
                  'rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors',
                  view === v.id ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}
        {!ready && (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">
            Loading 3D guide…
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        <span className={phase === 0 ? 'font-medium text-foreground' : undefined}>{spec.label[0]}</span>
        {' ↔ '}
        <span className={phase === 1 ? 'font-medium text-foreground' : undefined}>{spec.label[1]}</span>
      </p>
    </div>
  );
}

/**
 * Compact 3D lines animation stage placed under the workout/mobility timer.
 * Renders the live multi-viewpoint 3D line skeleton when mapped, or a future animation placeholder.
 */
export function ExerciseAnimationStage({ id, name }: { id: string; name: string }) {
  const [view, setView] = useState<Viewpoint>('3/4');

  if (hasPose(id)) {
    return <Pose id={id} mode="lines" compact />;
  }

  return (
    <div className="flex w-full flex-col items-center gap-1.5">
      <div className="relative flex h-36 w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed bg-muted/20 px-4 text-center">
        <div className="absolute right-2 top-2 flex gap-1 rounded-lg border bg-background/80 p-0.5">
          {VIEWPOINTS.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setView(v.id)}
              className={cn(
                'rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors',
                view === v.id ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {v.label}
            </button>
          ))}
        </div>
        <div className="text-xs font-medium text-muted-foreground">3D lines animation · {view} view</div>
        <div className="mt-0.5 text-[11px] text-muted-foreground/75">Placeholder for {name}</div>
      </div>
    </div>
  );
}
