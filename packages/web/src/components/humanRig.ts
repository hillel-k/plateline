import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { MuscleLoad } from '@/components/bodyRig';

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
      bulk[i] = 0; // the base body is used as it is; BULK only maps muscle regions for tinting
    }
    // bulk the bind-pose surface along its normals (shared by every instance)
    for (let i = 0; i < n; i++) {
      const b = bulk[i]!;
      pos.setXYZ(i, pos.getX(i) + nor.getX(i) * b, pos.getY(i) + nor.getY(i) * b, pos.getZ(i) + nor.getZ(i) * b);
    }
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

export type HandPose = 'open' | 'fist' | 'flat';

/** What the hands do for an exercise: grip the band or weight, press flat into the floor, or hang relaxed. */
export function handPoseFor(id: string): HandPose {
  if (/(^|_)(push_up|plank|bird_dog|cat_camel|donkey|side_plank|bear|crawl|mountain|glute_bridge|frog_pump|dead_bug)/.test(id) || /push_up/.test(id)) return 'flat';
  if (/band|^db_|barbell|kettlebell|pull_up|chin_up|row|curl|press|suspension|hang|deadlift|dip|raise|fly|pull|squat_(goblet)|goblet/.test(id)) return 'fist';
  return 'open';
}

const FINGERS = ['f_index', 'f_middle', 'f_ring', 'f_pinky'];
const CURL_AXIS = new THREE.Vector3(1, 0, 0);
const HAND_SIGN = 1;
/** Palm-down orientation for a hand on the floor: fingers forward, palm to the ground (applied on top of the rest rotation). */
const FLAT_L = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, Math.PI / 2, 0, 'YXZ'));
const FLAT_R = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, -Math.PI / 2, 0, 'YXZ'));

export function createHuman(tpl: Template, src: Map<string, THREE.Bone>, dark: boolean, load: MuscleLoad, resetSrc: () => void, hand: HandPose = 'open') {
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
  // finger shape: a fist for gripping, a gentle curl when relaxed, straight when pressing flat
  const curl = hand === 'fist' ? [1.25, 1.45, 1.0] : hand === 'open' ? [0.25, 0.3, 0.2] : [0, 0, 0];
  for (const side of ['L', 'R']) {
    const k = -1; // the left and right finger bones share the same curl direction
    for (const f of FINGERS) for (let n = 1; n <= 3; n++) {
      const fb = tb.get(`${f}0${n}${side}`);
      if (fb) fb.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(CURL_AXIS, curl[n - 1]! * k * HAND_SIGN));
    }
    for (let n = 1; n <= 3; n++) {
      const tbn = tb.get(`thumb0${n}${side}`);
      if (tbn) tbn.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(CURL_AXIS, curl[n - 1]! * 0.5 * k * HAND_SIGN));
    }
  }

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
      return b ? b.getWorldPosition(out) : null;
    },
    update(phase: number) {
      swellU.value = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
      src.forEach((b) => b.updateMatrixWorld(true));
      for (const [s, t] of PAIRS) {
        const sq = src.get(s)!.getWorldQuaternion(_q);
        // world rotation change of the source bone, applied on top of the human's rest rotation
        const target = sq.multiply(restS.get(s)!.clone().invert()).multiply(restT.get(t)!);
        setWorld(tb.get(t)!, target.clone());
      }
      if (hand === 'flat') {
        for (const side of ['L', 'R']) {
          const hb = tb.get(`hand${side}`)!;
          if (hb.getWorldPosition(_v).y > 0.3) continue;
          setWorld(hb, (side === 'L' ? FLAT_L : FLAT_R).clone().multiply(restT.get(`hand${side}`)!));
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
