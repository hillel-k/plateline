import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { MuscleLoad } from '@/components/bodyRig';
import type { HandSpec, Palm } from '@/components/handData';

/**
 * Real human body (public/models/human.glb, see public/models/ATTRIBUTION.md) driven by the app's simple 15-bone rig:
 * every frame each human bone copies the world-space rotation change of its matching source bone.
 * The skin knows which real muscle lies under each point (painted by scripts/build_human.py from an ecorche model), so
 * the trained ones can be tinted and swell with the rep. It is lit by a fixed light, with the grooves between muscles
 * darkened so they read.
 */

const sm = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Highlight groups, in the order of muscles.GROUPS in scripts/muscles.py (the file stores 1-based indices). */
const MUSCLES = ['chest', 'abs', 'obliques', 'serratus', 'lats', 'upper_back', 'lower_traps', 'lower_back', 'rotator_cuff',
  'front_delts', 'side_delts', 'rear_delts', 'biceps', 'triceps', 'glutes', 'quads', 'hamstrings', 'adductors', 'calves'];

/** Average each muscle's mask with its neighbours, so the edge of a tinted muscle is not stepped. */
function soften(geo: THREE.BufferGeometry, masks: Iterable<Float32Array>) {
  const index = geo.index!;
  for (const mask of masks) {
    const sum = Float32Array.from(mask), count = new Float32Array(mask.length).fill(1);
    for (let t = 0; t < index.count; t += 3) {
      for (let k = 0; k < 3; k++) {
        const a = index.getX(t + k), b = index.getX(t + ((k + 1) % 3));
        sum[a]! += mask[b]!; count[a]!++;
        sum[b]! += mask[a]!; count[b]!++;
      }
    }
    for (let i = 0; i < mask.length; i++) mask[i] = sum[i]! / count[i]!;
  }
}

/** How dark each vertex is for sitting in a crease (between muscles) rather than on a bulge: 1 = not at all. */
function creases(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const near = Array.from({ length: pos.count }, () => new Set<number>());
  const index = geo.index!;
  for (let t = 0; t < index.count; t += 3) {
    const tri = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    for (const a of tri) for (const b of tri) if (a !== b) near[a]!.add(b);
  }
  const p = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3();
  let bend = Float32Array.from({ length: pos.count }, (_, i) => {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    let sum = 0;
    for (const j of near[i]!) sum += q.fromBufferAttribute(pos, j).sub(p).normalize().dot(n);
    return near[i]!.size ? sum / near[i]!.size : 0; // positive in a hollow, negative on a bulge
  });
  for (let pass = 0; pass < 2; pass++) {
    bend = bend.map((v, i) => {
      let sum = 0;
      for (const j of near[i]!) sum += bend[j]!;
      return near[i]!.size ? (v + sum / near[i]!.size) / 2 : v;
    });
  }
  return bend.map((v) => Math.max(0.85, Math.min(1.08, 1 - (v + 0.04) * 0.9)));
}

interface Template {
  scene: THREE.Group;
  /** per-muscle vertex weights and crease shading, computed once on the shared mesh */
  weights: Map<string, Float32Array>;
  shade: Float32Array;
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
    const paint = m.geometry.attributes._muscle as THREE.BufferAttribute;
    const n = pos.count;
    const weights = new Map(MUSCLES.map((k) => [k, new Float32Array(n)]));
    const grooves = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const group = MUSCLES[paint.getX(i) - 1];
      if (group) weights.get(group)![i] = 1;
      grooves[i] = paint.getY(i) / 255;
    }
    soften(m.geometry, weights.values());
    const shade = creases(m.geometry).map((v, i) => v * grooves[i]!);
    return { scene: g.scene, weights, shade };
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
const CURL = { fist: [1.4, 1.7, 1.25], relaxed: [0.22, 0.35, 0.25], flat: [0, 0, 0] };

/** How far hanging arms are eased outward, to clear the lats and thighs. */
const ARM_CLEARANCE = 0.12;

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
  const mix = (f: number, a: number, p: number) => new THREE.Vector3().addScaledVector(fingers, f).addScaledVector(across, a).addScaledVector(palm, p);
  for (const f of FINGERS) {
    const joints = [1, 2, 3].map((n) => tb.get(`${f}0${n}${side}`)!);
    if (shape !== 'relaxed') aim(joints[0]!, joints[1], null, fingers, 1); // close the spread between the fingers
    if (shape === 'flat') { aim(joints[1]!, joints[2], null, fingers, 1); continue; }
    joints.forEach((j, n) => turnWorld(j, new THREE.Quaternion().setFromAxisAngle(bend, CURL[shape][n]!)));
  }
  const thumb = [1, 2, 3].map((n) => tb.get(`thumb0${n}${side}`)!);
  if (shape === 'fist') { // wrap the thumb across the outside of the index and middle fingers
    const over = worldPos(tb.get(`f_index02${side}`)!).lerp(worldPos(tb.get(`f_middle02${side}`)!), 0.5);
    const reach = worldPos(thumb[0]!).distanceTo(over);
    over.addScaledVector(palm, reach * 0.2);
    aim(thumb[0]!, thumb[1], null, worldPos(tb.get(`f_index01${side}`)!).addScaledVector(palm, reach * 0.55).sub(worldPos(thumb[0]!)), 1);
    aim(thumb[1]!, thumb[2], null, over.clone().sub(worldPos(thumb[1]!)), 1);
    const last = worldPos(thumb[2]!).sub(worldPos(thumb[1]!)).normalize();
    aim(thumb[2]!, undefined, last, over.sub(worldPos(thumb[2]!)), 0.7);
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

export function createHuman(tpl: Template, src: Map<string, THREE.Bone>, dark: boolean, load: MuscleLoad, resetSrc: () => void, hand: HandSpec, bar?: THREE.Vector3) {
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
  // bring the legs most of the way under the hips (the mesh rests with them spread), feet staying flat
  root.updateMatrixWorld(true);
  for (const s of ['L', 'R']) {
    const thigh = tb.get(`thigh${s}`)!, foot = tb.get(`foot${s}`)!;
    const flat = foot.getWorldQuaternion(new THREE.Quaternion());
    const dir = wp(foot).sub(wp(thigh)).normalize();
    const upright = new THREE.Quaternion().setFromUnitVectors(dir, new THREE.Vector3(0, -1, 0));
    turnWorld(thigh, new THREE.Quaternion().slerp(upright, 0.6)); // keep a little of the natural stance
    const now = foot.getWorldQuaternion(new THREE.Quaternion());
    turnWorld(foot, flat.multiply(now.invert()));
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
  const legRest = new Map(grip.map(({ side }) => {
    const upper = between(`thigh${side}`, `shin${side}`), lower = between(`shin${side}`, `foot${side}`);
    const hinge = new THREE.Vector3(1, 0, 0);
    return [side, { upper, lower, upperHinge: square(hinge, upper), lowerHinge: square(hinge, lower) }];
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
  const base = new THREE.Color(dark ? 0x52525b : 0xf4f4f5);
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
  const edge = new THREE.MeshBasicMaterial({ color: dark ? 0xa1a1aa : 0x18181b, side: THREE.BackSide });
  patch(fill, 0);
  patch(edge, 0.004);
  // light the fill from above the viewer's left shoulder (the view-space normal is there because the mesh is skinned)
  const swelling = fill.onBeforeCompile;
  fill.onBeforeCompile = (sh, renderer) => {
    swelling.call(fill, sh, renderer);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLit;')
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n vLit = transformedNormal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLit;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float lit = dot(normalize(vLit), normalize(vec3(-0.45, 0.6, 0.65))) * 0.5 + 0.5;
        diffuseColor.rgb *= ${dark ? '0.18 + 1.45 * lit * lit' : '0.42 + 0.68 * lit'};`);
  };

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
      c.multiplyScalar(tpl.shade[i]!);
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

  /** where something held in that hand sits: inside the curled fingers, or on the palm of an open hand */
  function holdPoint(side: 'L' | 'R', out: THREE.Vector3) {
    const knuckle = worldPos(tb.get(`f_middle01${side}`)!);
    if (hand.shape === 'fist') return out.copy(knuckle).lerp(worldPos(tb.get(`f_middle03${side}`)!), 0.5);
    return out.copy(worldPos(tb.get(`hand${side}`)!)).lerp(knuckle, 0.7);
  }

  /**
   * Which way the two bones of a limb must point for this body's own end joint to land on the source rig's, bending the
   * same way. The body's limbs differ a little in length and placement from the source's, so copying directions alone
   * leaves hands and feet short of what they should touch.
   */
  function reach(bones: [string, string, string], from: [string, string, string]) {
    const [a, b, c] = bones.map((n) => worldPos(tb.get(n)!)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const [root0, mid, end] = from.map((n) => worldPos(src.get(n)!)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
    const dir = end.clone().sub(a);
    const d = THREE.MathUtils.clamp(dir.length(), Math.abs(l1 - l2) + 0.005, l1 + l2 - 0.001);
    dir.normalize();
    const bend = square(mid.clone().sub(root0.clone().add(end).multiplyScalar(0.5)), dir);
    const cos = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const first = dir.clone().multiplyScalar(cos).addScaledVector(bend, Math.sqrt(1 - cos * cos)).normalize();
    const second = a.clone().addScaledVector(dir, d).sub(a.clone().addScaledVector(first, l1)).normalize();
    return { first, second, hinge: new THREE.Vector3().crossVectors(bend, first).normalize() };
  }

  /** keep the pelvis where the source rig's hips are */
  function seat() {
    root.updateMatrixWorld(true);
    const want = _v.copy(worldPos(src.get('legL')!)).add(worldPos(src.get('legR')!)).multiplyScalar(0.5);
    const have = _w.copy(worldPos(tb.get('thighL')!)).add(worldPos(tb.get('thighR')!)).multiplyScalar(0.5);
    root.position.add(want.sub(have));
    root.updateMatrixWorld(true);
  }

  return {
    root,
    /** world position of one of the human's bones, for things that attach to it (the band) */
    boneWorld(name: string, out: THREE.Vector3) {
      const b = tb.get(name.replace(/^knee/, 'shin'));
      if (!b) return null;
      b.getWorldPosition(out);
      return /^hand[LR]$/.test(name) ? holdPoint(name.slice(-1) as 'L' | 'R', out) : out; // held in the hand, not at the wrist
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
      seat(); // limbs that must reach something are solved from where this body's shoulders and hips are
      // Arms: the elbow only hinges, and the wrist only turns as far as a forearm can, so no joint is ever twisted
      // the wrong way round, whatever roll the source rig happens to have.
      for (const g of grip) {
        const { side, sign } = g;
        const from = (n: string) => worldPos(src.get(`${n}${side}`)!);
        const upper = from('elbow').sub(from('arm')).normalize();
        const along = from('hand').sub(from('elbow')).normalize();
        // a broad back holds hanging arms a little away from the sides
        for (const v of [upper, along]) {
          v.applyQuaternion(untorso);
          v.x += sign * ARM_CLEARANCE * Math.max(0, -v.y);
          v.normalize().applyQuaternion(torso);
        }
        const rest = armRest.get(side)!;

        const collar = tb.get(`shoulder${side}`)!;
        collar.quaternion.copy(collarRest.get(side)!);
        collar.updateMatrixWorld(true);
        const raised = upper.clone().applyQuaternion(untorso).angleTo(new THREE.Vector3(0, -1, 0));
        const lift = Math.min(0.3, Math.max(0, (raised - 1.2) * 0.2)); // the collarbone rises with a high arm
        turnWorld(collar, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1).applyQuaternion(torso), sign * lift));
        const aim = src.get(`hand${side}`)!.userData.aim as [number[], number[]] | undefined;
        if (aim) { // a pose that says where its hands go: put them exactly there
          const solved = reach([`upper_arm${side}`, `forearm${side}`, `hand${side}`], [`arm${side}`, `elbow${side}`, `hand${side}`]);
          upper.copy(solved.first);
          along.copy(solved.second);
        }

        // where the palm should face, and the fingers point
        const resting = !aim && hand.shape === 'flat' && from('hand').y < hand.support + 0.2;
        let fingers = along.clone(), palm: THREE.Vector3;
        if (aim) {
          fingers = new THREE.Vector3().fromArray(aim[0]).normalize();
          palm = square(new THREE.Vector3().fromArray(aim[1]), fingers);
        } else if (resting) {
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
        if (resting || aim) {
          const p = square(g.palm.clone().applyQuaternion(bone.getWorldQuaternion(_q)), fingers);
          const down = square(palm, fingers);
          turnWorld(bone, new THREE.Quaternion().setFromAxisAngle(fingers, Math.atan2(new THREE.Vector3().crossVectors(p, down).dot(fingers), p.dot(down))));
        }
      }
      // Legs that must reach something (a wall, a step, the floor) are solved the same way, the foot keeping its angle.
      seat();
      for (const { side } of grip) {
        if (!src.get(`foot${side}`)!.userData.aimed) continue;
        const foot = tb.get(`foot${side}`)!;
        const angle = foot.getWorldQuaternion(new THREE.Quaternion());
        const rest = legRest.get(side)!;
        const { first, second, hinge } = reach([`thigh${side}`, `shin${side}`, `foot${side}`], [`leg${side}`, `knee${side}`, `foot${side}`]);
        setWorld(tb.get(`thigh${side}`)!, frameTurn(rest.upper, rest.upperHinge, first, square(hinge, first)).multiply(restT.get(`thigh${side}`)!));
        setWorld(tb.get(`shin${side}`)!, frameTurn(rest.lower, rest.lowerHinge, second, square(hinge, second)).multiply(restT.get(`shin${side}`)!));
        setWorld(foot, angle);
      }
      seat();
      if (bar) { // hanging from, or pulling to, a fixed bar: the hands stay on it and the body follows
        const held = holdPoint('L', new THREE.Vector3()).add(holdPoint('R', new THREE.Vector3())).multiplyScalar(0.5);
        root.position.x += bar.x - held.x;
        root.position.y += bar.y - held.y;
        root.updateMatrixWorld(true);
      }
    },
  };
}
