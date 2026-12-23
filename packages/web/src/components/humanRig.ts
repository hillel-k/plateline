import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { MuscleLoad } from '@/components/bodyRig';
import type { HandSpec, Palm } from '@/components/handData';

/**
 * Real human body (CC0 "3D Male Base" mesh, public/models/human.glb) driven by the app's simple 15-bone rig:
 * every frame each human bone copies the world-space rotation change of its matching source bone.
 * Muscle regions are mapped onto the mesh by position, so the trained ones can be tinted and swell with the rep.
 */

const sm = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const band = (y: number, lo: number, hi: number, soft: number) => sm(lo - soft, lo, y) * (1 - sm(hi, hi + soft, y));

/** Muscle weights (0..1) for one vertex at bind pose. Frame: +x forward, +y up, left side at -z. */
function regionWeights(x: number, y: number, z: number, bone: string): Record<string, number> {
  const u = Math.abs(z);
  const front = sm(0.03, 0.09, x);
  const back = 1 - sm(-0.04, 0.02, x);
  const w: Record<string, number> = {};
  const torso = /^(spine|spine00[1-3]|pelvis[LR]|shoulder[LR])$/.test(bone);
  if (torso) {
    w.chest = band(y, 0.36, 0.58, 0.04) * front * (1 - sm(0.15, 0.2, u));
    w.abs = band(y, 0.0, 0.34, 0.04) * front * (1 - sm(0.07, 0.11, u));
    w.obliques = band(y, 0.02, 0.34, 0.04) * sm(0.06, 0.1, u) * (1 - sm(0.16, 0.2, u)) * (1 - back);
    w.serratus = band(y, 0.3, 0.5, 0.04) * sm(0.14, 0.17, u) * (1 - sm(0.2, 0.24, u));
    w.lats = band(y, 0.12, 0.5, 0.05) * back * sm(0.04, 0.09, u) * (1 - sm(0.2, 0.24, u));
    w.upper_back = band(y, 0.4, 0.64, 0.04) * back * (1 - sm(0.09, 0.14, u));
    w.lower_traps = band(y, 0.28, 0.45, 0.04) * back * (1 - sm(0.05, 0.09, u));
    w.lower_back = band(y, -0.02, 0.3, 0.04) * back * (1 - sm(0.07, 0.11, u));
    w.rotator_cuff = band(y, 0.5, 0.64, 0.03) * back * sm(0.11, 0.15, u) * (1 - sm(0.2, 0.26, u));
  }
  if (torso || /^thigh/.test(bone)) w.glutes = band(y, -0.2, -0.01, 0.04) * back * (1 - sm(0.14, 0.2, u));
  if (/^(upper_arm|shoulder)[LR]$/.test(bone)) {
    const t = Math.max(0, Math.min(1, (u - 0.17) / 0.2));
    const delt = 1 - sm(0.3, 0.55, t);
    w.front_delts = delt * sm(0.02, 0.07, x);
    w.rear_delts = delt * (1 - sm(-0.07, -0.02, x));
    w.side_delts = delt * sm(0.57, 0.62, y) * (1 - w.front_delts) * (1 - w.rear_delts);
    const mid = sm(0.2, 0.4, t) * (1 - sm(0.9, 1, t));
    w.biceps = mid * sm(0.0, 0.05, x);
    w.triceps = mid * (1 - sm(-0.05, 0.0, x));
  }
  if (/^thigh/.test(bone)) {
    w.quads = sm(-0.01, 0.04, x) * (1 - sm(-0.1, -0.06, y) * 0);
    w.hamstrings = 1 - sm(-0.04, 0.01, x);
    w.adductors = (1 - sm(0.05, 0.1, u)) * 0.9;
  }
  if (/^shin/.test(bone)) w.calves = (1 - sm(-0.03, 0.02, x)) * band(y, -0.82, -0.45, 0.05);
  return w;
}

/** How far (m, before the body scale) each muscle pushes the surface out, to turn a slim base into a fit build. */
const BULK: Record<string, number> = {
  chest: 0.022, abs: 0.008, obliques: 0.008, serratus: 0.008, lats: 0.025, upper_back: 0.014, lower_traps: 0.01, lower_back: 0.008, rotator_cuff: 0.01,
  front_delts: 0.024, side_delts: 0.026, rear_delts: 0.02, biceps: 0.016, triceps: 0.018, glutes: 0.02, quads: 0.024, hamstrings: 0.016, adductors: 0.012, calves: 0.016,
};

/** Share of BULK applied, and the most any point may move: a fit build, not a bodybuilder. */
const BUILD = 1.25;
const MAX_BULK = 0.028;

/**
 * Push the bind-pose surface out along its normals (shared by every instance). Vertices split for shading move
 * together, and the amount is evened out with the neighbours so no edge of a muscle region shows as a step.
 */
function build(geo: THREE.BufferGeometry, pos: THREE.BufferAttribute, nor: THREE.BufferAttribute, bulk: Float32Array) {
  const at = new Map<string, number>();
  const point = Array.from({ length: pos.count }, (_, i) => {
    const key = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
    if (!at.has(key)) at.set(key, at.size);
    return at.get(key)!;
  });
  const normal = Array.from({ length: at.size }, () => new THREE.Vector3());
  const amount = new Float32Array(at.size);
  const near = Array.from({ length: at.size }, () => new Set<number>());
  for (let i = 0; i < pos.count; i++) {
    normal[point[i]!]!.add(_v.fromBufferAttribute(nor, i));
    amount[point[i]!] = Math.max(amount[point[i]!]!, bulk[i]!);
  }
  const index = geo.index;
  const corners = index ? index.count : pos.count;
  for (let t = 0; t < corners; t += 3) {
    const tri = [0, 1, 2].map((k) => point[index ? index.getX(t + k) : t + k]!);
    for (const a of tri) for (const b of tri) if (a !== b) near[a]!.add(b);
  }
  const even = amount.map((a, p) => {
    let sum = 0;
    for (const q of near[p]!) sum += amount[q]!;
    return near[p]!.size ? (a + sum / near[p]!.size) / 2 : a;
  });
  for (const n of normal) n.normalize();
  for (let i = 0; i < pos.count; i++) {
    const p = point[i]!, b = even[p]!, n = normal[p]!;
    bulk[i] = b;
    pos.setXYZ(i, pos.getX(i) + n.x * b, pos.getY(i) + n.y * b, pos.getZ(i) + n.z * b);
  }
}

interface Template {
  scene: THREE.Group;
  /** per-muscle vertex weights and bulk, computed once on the shared mesh */
  weights: Map<string, Float32Array>;
  bulk: Float32Array;
}

let templatePromise: Promise<Template> | null = null;
export function loadHuman(): Promise<Template> {
  templatePromise ??= new GLTFLoader().loadAsync('./models/human.glb').then((g) => {
    g.scene.updateMatrixWorld(true);
    let mesh: THREE.SkinnedMesh | null = null;
    g.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; });
    const m = mesh as THREE.SkinnedMesh | null;
    if (!m) throw new Error('human.glb has no skinned mesh');
    const pos = m.geometry.attributes.position as THREE.BufferAttribute;
    const nor = m.geometry.attributes.normal as THREE.BufferAttribute;
    const si = m.geometry.attributes.skinIndex as THREE.BufferAttribute;
    const sw = m.geometry.attributes.skinWeight as THREE.BufferAttribute;
    const n = pos.count;
    const weights = new Map<string, Float32Array>();
    for (const k of Object.keys(BULK)) weights.set(k, new Float32Array(n));
    const bulk = new Float32Array(n);
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      let best = 0, bw = -1;
      for (let j = 0; j < 4; j++) { const w = sw.getComponent(i, j); if (w > bw) { bw = w; best = si.getComponent(i, j); } }
      const rw = regionWeights(v.x, v.y, v.z, m.skeleton.bones[best]?.name ?? '');
      let b = 0;
      for (const [k, w] of Object.entries(rw)) { weights.get(k)![i] = w; b += w * (BULK[k] ?? 0); }
      bulk[i] = Math.min(b, MAX_BULK) * BUILD; // overlapping regions must not stack into lumps
    }
    build(m.geometry, pos, nor, bulk);
    pos.needsUpdate = true;
    return { scene: g.scene, weights, bulk };
  });
  return templatePromise;
}

/** [source bone, target bone] pairs in hierarchy order (parents first). */
const PAIRS: [string, string][] = [
  ['hips', 'metarig'], ['spine', 'spine002'], ['neck', 'spine004'],
  ['armL', 'upper_armL'], ['elbowL', 'forearmL'], ['handL', 'handL'],
  ['armR', 'upper_armR'], ['elbowR', 'forearmR'], ['handR', 'handR'],
  ['legL', 'thighL'], ['kneeL', 'shinL'], ['footL', 'footL'],
  ['legR', 'thighR'], ['kneeR', 'shinR'], ['footR', 'footR'],
];

const _q = new THREE.Quaternion();
const _p = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

const FINGERS = ['f_index', 'f_middle', 'f_ring', 'f_pinky'];
/** Bend of the three finger joints, in radians, for each hand shape. */
const CURL = { fist: [1.2, 1.45, 1.05], relaxed: [0.22, 0.35, 0.25], flat: [0, 0, 0] };

const worldPos = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
/** Rotate a bone by a world-space rotation, keeping its place in the hierarchy. */
function turnWorld(bone: THREE.Object3D, q: THREE.Quaternion) {
  const parent = bone.parent!.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent));
  bone.updateMatrixWorld(true);
}

/** Which way the fingers and the palm of one hand point, in world space, from where its bones are. */
function handAxes(tb: Map<string, THREE.Object3D>, side: 'L' | 'R') {
  const at = (n: string) => worldPos(tb.get(`${n}${side}`)!);
  const wrist = at('hand');
  const fingers = at('f_middle01').sub(wrist).normalize();
  const across = at('f_index01').sub(at('f_pinky01')).normalize(); // toward the thumb
  const palm = new THREE.Vector3().crossVectors(fingers, across).normalize();
  if (palm.dot(at('thumb02').sub(wrist)) < 0) palm.negate(); // the thumb sits on the palm side
  palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
  return { fingers, across, palm };
}

/** Bend the fingers and thumb of one hand into a shape. Call with the hand at rest. */
function shapeHand(tb: Map<string, THREE.Object3D>, side: 'L' | 'R', shape: HandSpec['shape']) {
  const { fingers, across, palm } = handAxes(tb, side);
  const bend = new THREE.Vector3().crossVectors(fingers, palm).normalize(); // turning about this curls toward the palm
  /** swing `bone` so that it points (by `amount`, 0..1) along `dir`; `tip` marks where it points now */
  const aim = (bone: THREE.Object3D, tip: THREE.Object3D | undefined, from: THREE.Vector3 | null, dir: THREE.Vector3, amount: number) => {
    const now = tip ? worldPos(tip).sub(worldPos(bone)).normalize() : from!;
    const q = new THREE.Quaternion().setFromUnitVectors(now, dir.clone().normalize());
    turnWorld(bone, new THREE.Quaternion().slerp(q, amount));
  };
  for (const f of FINGERS) {
    const joints = [1, 2, 3].map((n) => tb.get(`${f}0${n}${side}`)!);
    if (shape === 'flat') { aim(joints[0]!, joints[1], null, fingers, 1); aim(joints[1]!, joints[2], null, fingers, 1); continue; }
    joints.forEach((j, n) => turnWorld(j, new THREE.Quaternion().setFromAxisAngle(bend, CURL[shape][n]!)));
  }
  const thumb = [1, 2, 3].map((n) => tb.get(`thumb0${n}${side}`)!);
  const mix = (f: number, a: number, p: number) => new THREE.Vector3().addScaledVector(fingers, f).addScaledVector(across, a).addScaledVector(palm, p);
  if (shape === 'fist') { // wrap the thumb over the curled fingers
    aim(thumb[0]!, thumb[1], null, mix(0.6, 0.45, 0.65), 1);
    aim(thumb[1]!, thumb[2], null, mix(0.7, -0.35, 0.65), 1);
    turnWorld(thumb[2]!, new THREE.Quaternion().setFromAxisAngle(bend, 0.6));
  } else if (shape === 'flat') { // thumb beside the index finger, in the plane of the palm
    aim(thumb[0]!, thumb[1], null, mix(0.7, 0.7, 0), 0.8);
    aim(thumb[1]!, thumb[2], null, mix(0.9, 0.4, 0), 0.8);
  }
}

/** The direction a palm should face, in the torso's frame (+x left, +y head, +z chest), given the forearm's. */
function palmToward(palm: Palm, forearm: THREE.Vector3, side: 1 | -1, out: THREE.Vector3) {
  const inward = () => out.set(-side, 0, 0);
  if (palm === 'over' || palm === 'under') out.crossVectors(forearm, new THREE.Vector3(1, 0, 0)).multiplyScalar(palm === 'over' ? -1 : 1);
  else if (palm === 'front') out.set(0, 0, 1);
  else if (palm === 'down') out.set(-side * 0.15, -1, 0);
  else if (palm === 'fly') out.set(-side, 0, 0.8);
  else inward();
  // square it to the forearm; when the forearm runs along it there is nothing left, so fall back
  out.addScaledVector(forearm, -out.dot(forearm));
  if (out.lengthSq() < 0.04) { inward(); out.addScaledVector(forearm, -out.dot(forearm)); }
  if (out.lengthSq() < 0.04) { out.set(0, 0, -1); out.addScaledVector(forearm, -out.dot(forearm)); }
  return out.normalize();
}

/** Rotation that turns the frame (a, b) onto (c, d); each pair is perpendicular unit vectors. */
function frameTurn(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) {
  const from = new THREE.Matrix4().makeBasis(a, b, new THREE.Vector3().crossVectors(a, b));
  const to = new THREE.Matrix4().makeBasis(c, d, new THREE.Vector3().crossVectors(c, d));
  return new THREE.Quaternion().setFromRotationMatrix(to.multiply(from.transpose()));
}

export function createHuman(tpl: Template, src: Map<string, THREE.Bone>, dark: boolean, load: MuscleLoad, resetSrc: () => void, hand: HandSpec) {
  const body = SkeletonUtils.clone(tpl.scene) as THREE.Group;
  const root = new THREE.Group();
  root.rotation.y = -Math.PI / 2; // the base mesh faces +x; the rig faces +z
  root.add(body);

  const tb = new Map<string, THREE.Object3D>();
  body.traverse((o) => { if (o.name) tb.set(o.name, o); });
  const metarig = tb.get('metarig') ?? body;
  tb.set('metarig', metarig);

  // scale so the leg (hip to ankle) matches the rig's
  resetSrc();
  root.updateMatrixWorld(true);
  const wp = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const tLeg = wp(tb.get('thighL')!).distanceTo(wp(tb.get('footL')!));
  const sLeg = wp(src.get('legL')!).distanceTo(wp(src.get('footL')!));
  root.scale.setScalar(sLeg / tLeg);

  // pose the arms down (A-pose) so the rest pose matches the rig's, then record rest rotations
  root.updateMatrixWorld(true);
  for (const s of ['L', 'R']) {
    const ua = tb.get(`upper_arm${s}`)!, fa = tb.get(`forearm${s}`)!;
    const dir = wp(fa).sub(wp(ua)).normalize();
    const turn = new THREE.Quaternion().setFromUnitVectors(dir, new THREE.Vector3(0, -1, 0));
    ua.getWorldQuaternion(_q);
    _q.premultiply(turn);
    ua.parent!.getWorldQuaternion(_p).invert();
    ua.quaternion.copy(_p.multiply(_q));
    ua.updateMatrixWorld(true);
  }
  // shape the fingers, and note which way each hand points at rest
  root.updateMatrixWorld(true);
  const grip = (['L', 'R'] as const).map((side) => {
    shapeHand(tb, side, hand.shape);
    const bone = tb.get(`hand${side}`)!;
    const q = bone.getWorldQuaternion(new THREE.Quaternion()).invert();
    const axes = handAxes(tb, side);
    return {
      side,
      sign: (side === 'L' ? 1 : -1) as 1 | -1,
      /** in the hand bone's own frame */
      fingers: axes.fingers.applyQuaternion(q),
      palm: axes.palm.applyQuaternion(q),
      across: axes.across.applyQuaternion(q.clone()),
    };
  });
  const between = (a: string, b: string) => worldPos(tb.get(b)!).sub(worldPos(tb.get(a)!)).normalize();
  /** the elbow's hinge with the arm down and the forearm brought forward */
  const HINGE = new THREE.Vector3(-1, 0, 0);
  const square = (v: THREE.Vector3, axis: THREE.Vector3) => v.clone().addScaledVector(axis, -v.dot(axis)).normalize();
  const armRest = new Map(grip.map(({ side }) => {
    const upper = between(`upper_arm${side}`, `forearm${side}`), fore = between(`forearm${side}`, `hand${side}`);
    return [side, { upper, fore, upperHinge: square(HINGE, upper), foreHinge: square(HINGE, fore) }];
  }));
  // rest of the wrist, to tell how far the hand has turned from the forearm, and of the collarbones
  const wristRest = new Map(grip.map(({ side }) => [side, tb.get(`hand${side}`)!.quaternion.clone()]));
  const collarRest = new Map(grip.map(({ side }) => [side, tb.get(`shoulder${side}`)!.quaternion.clone()]));

  root.updateMatrixWorld(true);
  resetSrc(); // the source rig must be at rest here, whatever frame it was on
  src.forEach((b) => b.updateMatrixWorld(true));

  const restT = new Map<string, THREE.Quaternion>();
  const restS = new Map<string, THREE.Quaternion>();
  for (const [s, t] of PAIRS) {
    restT.set(t, tb.get(t)!.getWorldQuaternion(new THREE.Quaternion()));
    restS.set(s, src.get(s)!.getWorldQuaternion(new THREE.Quaternion()));
  }

  // per-instance geometry: vertex colours for the trained muscles and a swell weight
  const swellU = { value: 0 };
  const base = new THREE.Color(dark ? 0x27272a : 0xf4f4f5);
  const prime = new THREE.Color(dark ? 0x0284c7 : 0x38bdf8);
  const second = new THREE.Color(dark ? 0x1e4a6e : 0xbae6fd);
  const patch = (mat: THREE.Material, out: number) => {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uSwell = swellU;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float swell;\nuniform float uSwell;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normalize(normal) * (${out.toFixed(4)} + swell * uSwell);`);
    };
  };
  const fill = new THREE.MeshBasicMaterial({ vertexColors: true });
  const edge = new THREE.MeshBasicMaterial({ color: dark ? 0xe4e4e7 : 0x18181b, side: THREE.BackSide });
  patch(fill, 0);
  patch(edge, 0.006);

  body.traverse((o) => {
    const sk = o as THREE.SkinnedMesh;
    if (!sk.isSkinnedMesh) return;
    const geo = sk.geometry.clone();
    const n = geo.attributes.position!.count;
    const colors = new Float32Array(n * 3);
    const swell = new Float32Array(n);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      let p = 0, s = 0;
      for (const [k, role] of load) {
        const w = tpl.weights.get(k)?.[i] ?? 0;
        if (role === 'primary') p = Math.max(p, w); else s = Math.max(s, w);
      }
      c.copy(base).lerp(second, Math.min(1, s * 1.4)).lerp(prime, Math.min(1, p * 1.4));
      colors.set([c.r, c.g, c.b], i * 3);
      swell[i] = 0.02 * Math.max(p, s * 0.5);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('swell', new THREE.BufferAttribute(swell, 1));
    sk.geometry = geo;
    sk.material = fill;
    sk.frustumCulled = false;
    const outline = new THREE.SkinnedMesh(geo, edge);
    outline.bind(sk.skeleton, sk.bindMatrix);
    outline.frustumCulled = false;
    sk.parent?.add(outline);
  });

  const setWorld = (o: THREE.Object3D, q: THREE.Quaternion) => {
    o.parent!.getWorldQuaternion(_p).invert();
    o.quaternion.copy(_p.multiply(q));
    o.updateMatrixWorld(true);
  };

  return {
    root,
    /** world position of one of the human's bones, for things that attach to it (the band) */
    boneWorld(name: string, out: THREE.Vector3) {
      const b = tb.get(name.replace(/^knee/, 'shin'));
      if (!b) return null;
      b.getWorldPosition(out);
      const knuckle = /^hand[LR]$/.test(name) ? tb.get(`f_middle01${name.slice(-1)}`) : undefined;
      return knuckle ? out.lerp(worldPos(knuckle), 0.7) : out; // a band is held in the palm, not at the wrist
    },
    update(phase: number) {
      swellU.value = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
      src.forEach((b) => b.updateMatrixWorld(true));
      const torso = src.get('spine')!.getWorldQuaternion(new THREE.Quaternion());
      const untorso = torso.clone().invert();
      for (const [s, t] of PAIRS) {
        if (/^(upper_arm|forearm|hand)/.test(t)) continue; // the arms are solved from where their joints are, below
        const sq = src.get(s)!.getWorldQuaternion(_q);
        // world rotation change of the source bone, applied on top of the human's rest rotation
        const target = sq.multiply(restS.get(s)!.clone().invert()).multiply(restT.get(t)!);
        setWorld(tb.get(t)!, target.clone());
      }
      // Arms: the elbow only hinges, and the wrist only turns as far as a forearm can, so no joint is ever twisted
      // the wrong way round, whatever roll the source rig happens to have.
      for (const g of grip) {
        const { side, sign } = g;
        const from = (n: string) => worldPos(src.get(`${n}${side}`)!);
        const upper = from('elbow').sub(from('arm')).normalize();
        const along = from('hand').sub(from('elbow')).normalize();
        const rest = armRest.get(side)!;

        const collar = tb.get(`shoulder${side}`)!;
        collar.quaternion.copy(collarRest.get(side)!);
        collar.updateMatrixWorld(true);
        const raised = upper.clone().applyQuaternion(untorso).angleTo(new THREE.Vector3(0, -1, 0));
        const lift = Math.min(0.3, Math.max(0, (raised - 1.2) * 0.2)); // the collarbone rises with a high arm
        turnWorld(collar, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1).applyQuaternion(torso), sign * lift));

        // where the palm should face, and the fingers point
        const resting = hand.shape === 'flat' && from('hand').y < hand.support + 0.2;
        let fingers = along.clone(), palm: THREE.Vector3;
        if (resting) {
          // bearing weight the fingers point toward the head, lying at rest they follow the forearm
          const head = new THREE.Vector3(0, 1, 0).applyQuaternion(torso);
          fingers = (Math.abs(along.y) > 0.6 ? head : along.clone()).setY(0);
          if (fingers.lengthSq() < 0.01) fingers.set(0, 0, 1);
          fingers.normalize();
          palm = new THREE.Vector3(0, -1, 0);
        } else {
          palm = palmToward(hand.palm, along.clone().applyQuaternion(untorso), sign, new THREE.Vector3()).applyQuaternion(torso);
        }

        // the hinge comes from the bend of the elbow; a straight arm instead turns at the shoulder to suit the palm
        const bent = new THREE.Vector3().crossVectors(upper, along);
        const w = sm(0.08, 0.4, bent.length());
        const free = palm.clone().multiplyScalar(sign);
        if (bent.lengthSq() > 1e-6) bent.normalize();
        const hinge = free.multiplyScalar(1 - w).addScaledVector(bent, w);
        if (hinge.lengthSq() < 0.01) hinge.copy(bent);
        const upperHinge = square(hinge, upper), foreHinge = square(hinge, along);
        setWorld(tb.get(`upper_arm${side}`)!, frameTurn(rest.upper, rest.upperHinge, upper, upperHinge).multiply(restT.get(`upper_arm${side}`)!));
        const fore = tb.get(`forearm${side}`)!, bone = tb.get(`hand${side}`)!;
        setWorld(fore, frameTurn(rest.fore, rest.foreHinge, along, foreHinge).multiply(restT.get(`forearm${side}`)!));

        // turn the forearm (pronation / supination) until the thumb side is where the grip puts it
        bone.quaternion.copy(wristRest.get(side)!);
        bone.updateMatrixWorld(true);
        const thumbNow = g.across.clone().applyQuaternion(bone.getWorldQuaternion(_q));
        // same handedness as at rest: across = ±(palm × fingers)
        const thumbWant = new THREE.Vector3().crossVectors(palm, fingers).multiplyScalar(sign);
        const a = square(thumbNow, along), b = square(thumbWant, along);
        const turn = THREE.MathUtils.clamp(Math.atan2(new THREE.Vector3().crossVectors(a, b).dot(along), a.dot(b)), -1.9, 1.9);
        const twist = tb.get(`forearm_twist${side}`);
        const axis = bone.position.clone().normalize();
        twist?.quaternion.setFromAxisAngle(axis, turn);
        twist?.updateMatrixWorld(true);
        turnWorld(bone, new THREE.Quaternion().setFromAxisAngle(along, turn));
        // then the wrist itself: straight along the forearm, or bent back to lie on the floor
        const now = bone.getWorldQuaternion(new THREE.Quaternion());
        const f = g.fingers.clone().applyQuaternion(now);
        turnWorld(bone, new THREE.Quaternion().setFromUnitVectors(f, fingers));
        if (resting) {
          const p = square(g.palm.clone().applyQuaternion(bone.getWorldQuaternion(_q)), fingers);
          const down = square(palm, fingers);
          turnWorld(bone, new THREE.Quaternion().setFromAxisAngle(fingers, Math.atan2(new THREE.Vector3().crossVectors(p, down).dot(fingers), p.dot(down))));
        }
      }
      // keep the pelvis where the source rig's hips are
      root.updateMatrixWorld(true);
      const want = _v.copy(wp(src.get('legL')!)).add(wp(src.get('legR')!)).multiplyScalar(0.5);
      const have = _w.copy(wp(tb.get('thighL')!)).add(wp(tb.get('thighR')!)).multiplyScalar(0.5);
      root.position.add(want.sub(have));
      root.updateMatrixWorld(true);
    },
  };
}
