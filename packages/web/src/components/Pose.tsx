import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

/**
 * 3D rigged male mannequin (CC0 male_base_mesh.glb) driven by procedural
 * start/end joint poses for all 14 movement families.
 * Character space: +X = model's left, +Y = up, +Z = forward (facing +Z).
 * Pitch (+rx) rotates forward/down; roll (+rz) abducts left/right.
 */
type Vec3 = [number, number, number];
interface KeyPose {
  /** whole-body pitch (radians, + = lean forward / face down, - = lie back) */
  bodyPitch?: number;
  /** vertical hip offset in metres */
  hipY?: number;
  /** spine flex (+ = lean forward, - = arch back) */
  spine?: number;
  /** upper arm [pitchForward (- = up/fwd), unused, abductOut] */
  uaL?: Vec3;
  uaR?: Vec3;
  /** forearm flex (+ = bend elbow) */
  faL?: number;
  faR?: number;
  /** thigh [pitchForward (- = raise knee), unused, abduct] */
  thL?: Vec3;
  thR?: Vec3;
  /** shin flex (+ = bend knee back) */
  shL?: number;
  shR?: number;
  /** ankle plantarflexion (+ = point toes / calf raise) */
  ft?: number;
}
interface Family {
  a: KeyPose;
  b: KeyPose;
  /** camera direction [x, y, z] */
  cam?: Vec3;
  barY?: number;
  label: [string, string];
}

const STAND: KeyPose = { uaL: [0, 0, -0.35], uaR: [0, 0, 0.35], faL: 0.1, faR: 0.1 };
const ARMS_UP: Vec3 = [-2.75, 0, -0.15];
const ARMS_UP_R: Vec3 = [-2.75, 0, 0.15];

const FAMILIES: Record<string, Family> = {
  pushup: {
    label: ['Top', 'Bottom'],
    cam: [1.8, 0.4, 0.9],
    a: { bodyPitch: 1.28, hipY: -0.52, uaL: [-1.25, 0, -0.15], uaR: [-1.25, 0, 0.15], faL: 0.08, faR: 0.08 },
    b: { bodyPitch: 1.44, hipY: -0.72, uaL: [-0.45, 0, -0.55], uaR: [-0.45, 0, 0.55], faL: 1.55, faR: 1.55 },
  },
  squat: {
    label: ['Stand', 'Sit back and down'],
    cam: [1.7, 0.35, 1.3],
    a: { ...STAND, uaL: [-1.1, 0, -0.1], uaR: [-1.1, 0, 0.1], faL: 0.5, faR: 0.5 },
    b: { hipY: -0.36, spine: 0.32, uaL: [-1.4, 0, -0.1], uaR: [-1.4, 0, 0.1], faL: 0.4, faR: 0.4, thL: [-1.45, 0, -0.12], thR: [-1.45, 0, 0.12], shL: 1.75, shR: 1.75, ft: -0.3 },
  },
  hinge: {
    label: ['Stand tall', 'Hips back'],
    cam: [1.9, 0.3, 1.0],
    a: { ...STAND },
    b: { hipY: -0.12, spine: 1.05, uaL: [-0.15, 0, -0.15], uaR: [-0.15, 0, 0.15], faL: 0.1, faR: 0.1, thL: [-0.95, 0, 0], thR: [-0.95, 0, 0], shL: 0.25, shR: 0.25 },
  },
  bridge: {
    label: ['Lie down', 'Hips up'],
    cam: [1.8, 0.45, 1.0],
    a: { bodyPitch: -1.55, hipY: -0.82, uaL: [0.1, 0, -0.25], uaR: [0.1, 0, 0.25], thL: [-1.15, 0, 0], thR: [-1.15, 0, 0], shL: 1.85, shR: 1.85 },
    b: { bodyPitch: -1.15, hipY: -0.62, uaL: [0.1, 0, -0.25], uaR: [0.1, 0, 0.25], thL: [-0.45, 0, 0], thR: [-0.45, 0, 0], shL: 1.55, shR: 1.55 },
  },
  row: {
    label: ['Reach', 'Pull elbows back'],
    cam: [1.6, 0.35, 1.4],
    a: { ...STAND, spine: 0.15, uaL: [-1.45, 0, -0.1], uaR: [-1.45, 0, 0.1], faL: 0.15, faR: 0.15 },
    b: { ...STAND, spine: 0.1, uaL: [0.55, 0, -0.2], uaR: [0.55, 0, 0.2], faL: 1.45, faR: 1.45 },
  },
  chest: {
    label: ['Hands at chest', 'Press forward'],
    cam: [1.6, 0.35, 1.4],
    a: { ...STAND, uaL: [-0.35, 0, -0.55], uaR: [-0.35, 0, 0.55], faL: 1.55, faR: 1.55 },
    b: { ...STAND, uaL: [-1.45, 0, -0.1], uaR: [-1.45, 0, 0.1], faL: 0.12, faR: 0.12 },
  },
  press: {
    label: ['Hands at shoulders', 'Press up'],
    cam: [1.2, 0.35, 1.8],
    a: { ...STAND, uaL: [-0.8, 0, -0.45], uaR: [-0.8, 0, 0.45], faL: 1.75, faR: 1.75 },
    b: { ...STAND, uaL: ARMS_UP, uaR: ARMS_UP_R, faL: 0.1, faR: 0.1 },
  },
  pulldown: {
    label: ['Arms up', 'Elbows down'],
    cam: [1.2, 0.35, 1.8],
    a: { ...STAND, uaL: ARMS_UP, uaR: ARMS_UP_R, faL: 0.12, faR: 0.12 },
    b: { ...STAND, uaL: [-0.45, 0, -0.5], uaR: [-0.45, 0, 0.5], faL: 1.65, faR: 1.65 },
  },
  pullup: {
    label: ['Hang', 'Chin over bar'],
    cam: [1.2, 0.25, 1.9],
    barY: 2.05,
    a: { hipY: -0.05, uaL: ARMS_UP, uaR: ARMS_UP_R, faL: 0.1, faR: 0.1, shL: 0.3, shR: 0.3 },
    b: { hipY: 0.28, uaL: [-0.35, 0, -0.45], uaR: [-0.35, 0, 0.45], faL: 1.85, faR: 1.85, shL: 0.35, shR: 0.35 },
  },
  curl: {
    label: ['Arms down', 'Curl up'],
    cam: [1.6, 0.3, 1.4],
    a: { ...STAND, uaL: [-0.08, 0, -0.25], uaR: [-0.08, 0, 0.25], faL: 0.12, faR: 0.12 },
    b: { ...STAND, uaL: [-0.18, 0, -0.25], uaR: [-0.18, 0, 0.25], faL: 2.05, faR: 2.05 },
  },
  triext: {
    label: ['Elbows bent', 'Straighten'],
    cam: [1.6, 0.3, 1.4],
    a: { ...STAND, uaL: [-0.15, 0, -0.25], uaR: [-0.15, 0, 0.25], faL: 1.85, faR: 1.85 },
    b: { ...STAND, uaL: [0.05, 0, -0.25], uaR: [0.05, 0, 0.25], faL: 0.1, faR: 0.1 },
  },
  prone: {
    label: ['Lie face down', 'Lift chest and arms'],
    cam: [1.8, 0.45, 0.9],
    a: { bodyPitch: 1.55, hipY: -0.82, uaL: [-2.7, 0, -0.3], uaR: [-2.7, 0, 0.3], faL: 0.15, faR: 0.15 },
    b: { bodyPitch: 1.48, hipY: -0.8, spine: -0.45, uaL: [-2.95, 0, -0.45], uaR: [-2.95, 0, 0.45], faL: 0.15, faR: 0.15, thL: [0.25, 0, 0], thR: [0.25, 0, 0] },
  },
  birddog: {
    label: ['On all fours', 'Reach arm and leg'],
    cam: [1.8, 0.45, 1.0],
    a: { bodyPitch: 1.52, hipY: -0.35, uaL: [-1.45, 0, -0.1], uaR: [-1.45, 0, 0.1], thL: [-1.45, 0, 0], thR: [-1.45, 0, 0], shL: 1.55, shR: 1.55 },
    b: { bodyPitch: 1.52, hipY: -0.35, uaL: [-2.95, 0, -0.1], uaR: [-1.45, 0, 0.1], thL: [-1.45, 0, 0], thR: [0.05, 0, 0], shL: 1.55, shR: 0.1 },
  },
  calf: {
    label: ['Flat', 'Up on your toes'],
    cam: [1.7, 0.1, 1.2],
    a: { ...STAND },
    b: { ...STAND, hipY: 0.08, ft: 0.55 },
  },
};

const MAP: Record<string, string[]> = {
  pushup: ['push_up', 'close_grip_push_up', 'diamond_push_up', 'archer_push_up'],
  squat: ['bodyweight_squat', 'band_squat', 'db_goblet_squat'],
  hinge: ['band_rdl', 'db_rdl', 'band_good_morning', 'db_good_morning', 'band_pull_through'],
  bridge: ['glute_bridge', 'banded_glute_bridge', 'frog_pump', 'single_leg_glute_bridge'],
  row: ['band_row', 'band_single_arm_row', 'band_bent_over_row'],
  chest: ['band_chest_press'],
  press: ['band_overhead_press', 'band_single_arm_overhead_press', 'db_shoulder_press'],
  pulldown: ['band_pulldown'],
  pullup: ['pull_up', 'chin_up', 'assisted_pull_up', 'negative_pull_up'],
  curl: ['band_curl', 'band_hammer_curl', 'db_curl', 'db_hammer_curl'],
  triext: ['band_pushdown'],
  prone: ['back_extension_floor', 'prone_cobra', 'superman', 'prone_y_raise', 'prone_t_raise', 'prone_w_raise', 'prone_swimmer', 'reverse_snow_angel'],
  birddog: ['bird_dog'],
  calf: ['calf_raise', 'single_leg_calf_raise', 'band_calf_raise'],
};
const FAMILY_OF: Record<string, string> = Object.fromEntries(Object.entries(MAP).flatMap(([f, ids]) => ids.map((i) => [i, f])));
export const hasPose = (id: string) => id in FAMILY_OF;

let gltfPromise: Promise<THREE.Object3D> | null = null;
function loadBaseMesh(): Promise<THREE.Object3D> {
  if (!gltfPromise) {
    gltfPromise = new GLTFLoader().loadAsync('./male_base_mesh.glb').then((g) => g.scene);
  }
  return gltfPromise;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);
const lerpV3 = (a: Vec3 = [0, 0, 0], b: Vec3 = [0, 0, 0], k: number): Vec3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

export function Pose({ id }: { id: string }) {
  const fam = FAMILIES[FAMILY_OF[id]!]!;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let dead = false;
    let raf = 0;
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const w = canvas.clientWidth || 320;
    const h = canvas.clientHeight || 192;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, w / h, 0.1, 20);
    const cp = fam.cam ?? [1.6, 0.35, 1.4];
    cam.position.set(cp[0], cp[1] + 0.9, cp[2]);
    cam.lookAt(0, 0.9, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const key = new THREE.DirectionalLight(0xffffff, 1.8);
    key.position.set(2, 4, 3);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rim.position.set(-2, 2, -2);
    scene.add(rim);

    // Subtle floor line or pull-up bar
    const lineMat = new THREE.LineBasicMaterial({ color: 0x71717a, transparent: true, opacity: 0.45 });
    const floor = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.7, 0, 0), new THREE.Vector3(0.7, 0, 0)]),
      lineMat,
    );
    scene.add(floor);
    if (fam.barY !== undefined) {
      const bar = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.55, fam.barY, 0), new THREE.Vector3(0.55, fam.barY, 0)]),
        new THREE.LineBasicMaterial({ color: 0xd4d4d8 }),
      );
      scene.add(bar);
    }

    let model: THREE.Object3D | null = null;
    const rest = new Map<string, { q: THREE.Quaternion; p: THREE.Vector3 }>();
    const bones = new Map<string, THREE.Bone>();

    const qTmp = new THREE.Quaternion();
    const qParent = new THREE.Quaternion();
    const eTmp = new THREE.Euler();

    const applyWorldRot = (name: string, rx: number, ry: number, rz: number) => {
      const b = bones.get(name);
      const r = rest.get(name);
      if (!b || !r) return;
      b.quaternion.copy(r.q);
      if (rx === 0 && ry === 0 && rz === 0) return;
      eTmp.set(rx, ry, rz, 'XYZ');
      qTmp.setFromEuler(eTmp);
      if (b.parent) {
        b.parent.updateWorldMatrix(true, false);
        b.parent.getWorldQuaternion(qParent);
        b.quaternion.premultiply(qParent).premultiply(qTmp).premultiply(qParent.invert());
      }
      b.updateMatrixWorld(true);
    };

    loadBaseMesh().then((src) => {
      if (dead) return;
      model = SkeletonUtils.clone(src);
      model.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = o as THREE.Mesh;
          m.material = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.65, metalness: 0.05 });
        }
        if ((o as THREE.Bone).isBone) {
          const b = o as THREE.Bone;
          bones.set(b.name, b);
          rest.set(b.name, { q: b.quaternion.clone(), p: b.position.clone() });
        }
      });
      scene.add(model);
      setReady(true);

      const applyPose = (k: number) => {
        if (!model) return;
        const a = fam.a, b = fam.b;
        // Reset all bones to rest before applying hierarchical world rotations
        bones.forEach((bn, nm) => {
          const r = rest.get(nm)!;
          bn.quaternion.copy(r.q);
          bn.position.copy(r.p);
        });
        model.rotation.set(lerp(a.bodyPitch ?? 0, b.bodyPitch ?? 0, k), 0, 0);
        model.position.set(0, lerp(a.hipY ?? 0, b.hipY ?? 0, k), 0);
        model.updateMatrixWorld(true);

        const sp = lerp(a.spine ?? 0, b.spine ?? 0, k) * 0.45;
        applyWorldRot('spine001', sp, 0, 0);
        applyWorldRot('spine002', sp, 0, 0);

        const uaL = lerpV3(a.uaL, b.uaL, k);
        const uaR = lerpV3(a.uaR, b.uaR, k);
        applyWorldRot('upper_armL', uaL[0], uaL[1], uaL[2]);
        applyWorldRot('upper_armR', uaR[0], uaR[1], uaR[2]);
        applyWorldRot('forearmL', -lerp(a.faL ?? 0, b.faL ?? 0, k), 0, 0);
        applyWorldRot('forearmR', -lerp(a.faR ?? 0, b.faR ?? 0, k), 0, 0);

        const thL = lerpV3(a.thL, b.thL, k);
        const thR = lerpV3(a.thR, b.thR, k);
        applyWorldRot('thighL', thL[0], thL[1], thL[2]);
        applyWorldRot('thighR', thR[0], thR[1], thR[2]);
        applyWorldRot('shinL', lerp(a.shL ?? 0, b.shL ?? 0, k), 0, 0);
        applyWorldRot('shinR', lerp(a.shR ?? 0, b.shR ?? 0, k), 0, 0);
        const ft = lerp(a.ft ?? 0, b.ft ?? 0, k);
        applyWorldRot('footL', ft, 0, 0);
        applyWorldRot('footR', ft, 0, 0);
      };

      // Auto-frame camera around the mid-pose bounding box so lying/standing poses are always centered
      applyPose(0.5);
      const box = new THREE.Box3().setFromObject(model);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.8);
      const dir = new THREE.Vector3(...cp).normalize();
      cam.position.copy(center).addScaledVector(dir, maxDim * 2.05);
      cam.lookAt(center);
      floor.position.set(center.x, box.min.y, center.z);

      const renderFrame = (k: number) => {
        applyPose(k);
        renderer.render(scene, cam);
      };

      if (reduced) {
        renderFrame(0.5);
        return;
      }

      const start = performance.now();
      const tick = (now: number) => {
        if (dead) return;
        const t = ((now - start) / 2800) % 1;
        const k = ease(t < 0.5 ? t * 2 : (1 - t) * 2);
        renderFrame(k);
        setPhase(k < 0.5 ? 0 : 1);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      renderer.dispose();
    };
  }, [fam]);

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative h-48 w-full max-w-[280px]">
        <canvas ref={canvasRef} className="size-full" aria-label={`3D demonstration: ${fam.label[0]} to ${fam.label[1]}`} />
        {!ready && (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">
            Loading 3D guide…
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        <span className={phase === 0 ? 'font-medium text-foreground' : undefined}>{fam.label[0]}</span>
        {' ↔ '}
        <span className={phase === 1 ? 'font-medium text-foreground' : undefined}>{fam.label[1]}</span>
      </p>
    </div>
  );
}
