import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { SEED_BY_ID } from '@plateline/engine';
import { createHuman, loadHuman } from '@/components/humanRig';
import { handSpec } from '@/components/handData';
import { buildBody, flattenFeet, type MuscleLoad } from '@/components/bodyRig';
import { cn } from '@/lib/utils';
import { type Aim, POSE_OF, hasPose, type Vec3, type IKPose, type IKFamily, type ClipEntry, type PoseSpec, IK_FAMILIES, CLIP_FAMILIES, BAND_OF, BAND_NOTE } from '@/components/poseData';


type Viewpoint = '3/4' | 'side' | 'front' | 'top';
const VIEWPOINTS: { id: Viewpoint; label: string; dir?: Vec3 }[] = [
  { id: '3/4', label: '3/4' },
  { id: 'side', label: 'Side', dir: [1, 0.2, 0.05] },
  { id: 'front', label: 'Front', dir: [0.05, 0.2, 1] },
  { id: 'top', label: 'Top', dir: [0.05, 1, 0.25] },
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

export function Pose({ id, compact = false }: { id: string; compact?: boolean }) {
  const band = BAND_OF[id];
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


    // Subtle floor line / grid and pull-up bar
    const lineMat = new THREE.LineBasicMaterial({ color: 0x71717a, transparent: true, opacity: 0.45 });
    const floor = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.7, 0, 0), new THREE.Vector3(0.7, 0, 0)]),
      lineMat,
    );
    scene.add(floor);

    if (spec.kind === 'ik' && spec.props) {
      const propMat = new THREE.LineBasicMaterial({ color: 0xa1a1aa });
      for (const [from, to] of spec.props) {
        scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...from), new THREE.Vector3(...to)]), propMat));
      }
    }

    let bodyTick: (phase: number) => void = () => {};
    let humanBone: ((name: string, out: THREE.Vector3) => THREE.Vector3 | null) | null = null;
    let model: THREE.Object3D | null = null;
    let mixer: THREE.AnimationMixer | null = null;
    // The mixer only writes a bone when its value changes between frames, so anything that resets the bones must restart
    // it. Otherwise poses that stay constant (lying face down, on all fours) are lost and the figure stands up.
    let restartClip = () => {};
    let clipDur = 2.8;
    let yaw = 0; // standing clips are authored turned to one side: the camera and band anchors turn with them
    const upAxis = new THREE.Vector3(0, 1, 0);
    const rest = new Map<string, { q: THREE.Quaternion; p: THREE.Vector3 }>();
    const bones = new Map<string, THREE.Bone>();

    loadExerciseRig().then(({ scene: srcScene, animations }) => {
      if (dead) return;
      model = SkeletonUtils.clone(srcScene);
      const flatMeshes: THREE.Mesh[] = [];
      model.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = o as THREE.Mesh;
          m.frustumCulled = false;
          flatMeshes.push(m);
        }
        if ((o as THREE.Bone).isBone) {
          const b = o as THREE.Bone;
          bones.set(b.name, b);
          rest.set(b.name, { q: b.quaternion.clone(), p: b.position.clone() });
        }
      });
      // Flat, outlined human on the rig's bones; the stock mannequin stays hidden. Falls back to a built-in figure if the body model can't load.
      for (const m of flatMeshes) m.visible = false;
      const exMuscles: MuscleLoad = new Map(
        (SEED_BY_ID[id]?.muscles ?? []).map((m) => [m.muscle, m.role === 'primary' ? 'primary' : 'secondary'] as const),
      );
      const isDark = document.documentElement.classList.contains('dark');
      loadHuman().then((tpl) => {
        if (dead) return;
        const h = createHuman(tpl, bones, isDark, exMuscles, () => {
          bones.forEach((bn, nm) => { const r = rest.get(nm); if (r) { bn.quaternion.copy(r.q); bn.position.copy(r.p); } });
          model?.updateMatrixWorld(true);
        }, handSpec(id), spec.kind === 'ik' && spec.onBar && spec.props
          ? new THREE.Vector3(...spec.props[0]![0]).add(new THREE.Vector3(...spec.props[0]![1])).multiplyScalar(0.5)
          : undefined);
        restartClip();
        scene.add(h.root);
        bodyTick = (p) => h.update(p);
        humanBone = h.boneWorld;
      }).catch(() => {
        if (!dead) bodyTick = buildBody(bones, isDark, exMuscles);
      });
      scene.add(model);

      if (spec.kind === 'clip') {
        const clip = THREE.AnimationClip.findByName(animations, spec.clip);
        if (clip) {
          mixer = new THREE.AnimationMixer(model);
          mixer.clipAction(clip).play();
          restartClip = () => {
            mixer!.stopAllAction();
            mixer!.uncacheRoot(model!);
            mixer!.clipAction(clip).play();
          };
          clipDur = Math.max(0.5, clip.duration);
        }
      }

      const hipsBone = bones.get('hips');
      if (mixer && hipsBone) {
        mixer.setTime(0);
        const q = hipsBone.quaternion;
        if (Math.hypot(q.x, q.z) < 0.05) yaw = 2 * Math.atan2(q.y, q.w);
      }

      setReady(true);

      // Resistance band: orange tubes drawn between the hands and wherever the band is anchored.
      const bandMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
      const tubes: THREE.Mesh[] = [];
      const tube = () => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 1, 8), bandMat);
        m.frustumCulled = false;
        m.visible = false;
        scene.add(m);
        tubes.push(m);
        return m;
      };
      const bandTubes = band ? [tube(), tube()] : [];
      const up = new THREE.Vector3(0, 1, 0);
      const span = (m: THREE.Mesh, p: THREE.Vector3, q: THREE.Vector3) => {
        const d = _dir.copy(q).sub(p);
        const len = d.length();
        m.visible = len > 0.02;
        if (!m.visible) return;
        m.position.copy(p).addScaledVector(d, 0.5);
        m.scale.set(1, len, 1);
        m.quaternion.setFromUnitVectors(up, d.normalize());
      };
      const wp = (name: string, out: THREE.Vector3) => humanBone?.(name, out) ?? (bones.get(name) ?? model!).getWorldPosition(out);
      const hL = new THREE.Vector3(), hR = new THREE.Vector3(), aL = new THREE.Vector3(), aR = new THREE.Vector3();
      const syncLines = () => {
        if (!band || !model) return;
        model.updateMatrixWorld(true);
        wp('handL', hL); wp('handR', hR);
        const [t0, t1] = bandTubes;
        if (band === 'hands') { span(t0!, hL, hR); t1!.visible = false; return; }
        if (band === 'knees') { wp('kneeL', aL); wp('kneeR', aR); span(t0!, aL, aR); t1!.visible = false; return; }
        if (band === 'feet') { wp('footL', aL); wp('footR', aR); }
        else {
          const y = band === 'high' ? 2.1 : (hL.y + hR.y) / 2;
          const z = band === 'behind' ? -0.9 : band === 'front' ? 0.9 : 0.3;
          // anchor relative to the way the figure faces
          const anchor = (h: THREE.Vector3, out: THREE.Vector3) => out.set((h.x * Math.cos(yaw) - h.z * Math.sin(yaw)) * 0.5, y, z).applyAxisAngle(upAxis, yaw);
          anchor(hL, aL); anchor(hR, aR);
        }
        span(t0!, hL, aL); span(t1!, hR, aR);
      };

      /** Turn a foot so its toes and sole face the given ways. */
      const aimFoot = (foot: THREE.Bone, a: Aim, b: Aim, k: number) => {
        const toe = new THREE.Vector3(...lerpV3(a[0], b[0], k)).normalize();
        const up = new THREE.Vector3(...lerpV3(a[1], b[1], k)).negate();
        up.addScaledVector(toe, -up.dot(toe)).normalize();
        const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, toe), up, toe));
        foot.parent!.updateWorldMatrix(true, false);
        foot.quaternion.copy(foot.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
        foot.userData.aimed = true;
      };
      const applyIK = (k: number) => {
        if (!model || spec.kind !== 'ik') return;
        bones.forEach((bn, nm) => {
          const r = rest.get(nm)!;
          bn.quaternion.copy(r.q);
          bn.position.copy(r.p);
          delete bn.userData.aim;
          delete bn.userData.aimed;
        });

        // with a halfway pose the motion runs a → m → b, so hands can follow an arc
        const second = spec.m !== undefined && k >= 0.5;
        const a = second ? spec.m! : spec.a;
        const b = spec.m !== undefined && !second ? spec.m : spec.b;
        if (spec.m) k = second ? (k - 0.5) * 2 : k * 2;
        const hips = bones.get('hips');
        const spine = bones.get('spine');
        if (hips) {
          const hp = lerpV3(a.hipPos, b.hipPos, k);
          hips.position.set(hp[0], hp[1], hp[2]);
          hips.rotation.set(lerp(a.hipPitch ?? 0, b.hipPitch ?? 0, k), 0, lerp(a.hipRoll ?? 0, b.hipRoll ?? 0, k));
        }
        if (spine) {
          spine.rotation.set(lerp(a.spinePitch ?? 0, b.spinePitch ?? 0, k), lerp(a.spineYaw ?? 0, b.spineYaw ?? 0, k), 0);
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

        const aimHand = (hand: THREE.Bone | undefined, x?: Aim, y?: Aim) => {
          if (hand && x && y) hand.userData.aim = [lerpV3(x[0], y[0], k), lerpV3(x[1], y[1], k)];
        };
        aimHand(handL, a.handDirL, b.handDirL);
        aimHand(handR, a.handDirR, b.handDirR);

        if (a.footL && b.footL && a.footR && b.footR) {
          const legL = bones.get('legL'), kneeL = bones.get('kneeL'), footL = bones.get('footL');
          const legR = bones.get('legR'), kneeR = bones.get('kneeR'), footR = bones.get('footR');
          if (legL && kneeL && footL) {
            solveTwoBoneIK(legL, kneeL, footL, lerpV3(a.footL, b.footL, k), lerpV3(a.kneePoleL ?? [0.2, 0.1, 1], b.kneePoleL ?? [0.2, 0.1, 1], k));
          }
          if (legR && kneeR && footR) {
            solveTwoBoneIK(legR, kneeR, footR, lerpV3(a.footR, b.footR, k), lerpV3(a.kneePoleR ?? [-0.2, 0.1, 1], b.kneePoleR ?? [-0.2, 0.1, 1], k));
          }
          if (footL && a.footDirL && b.footDirL) aimFoot(footL, a.footDirL, b.footDirL, k);
          if (footR && a.footDirR && b.footDirR) aimFoot(footR, a.footDirR, b.footDirR, k);
        }
      };

      const breath = spec.kind === 'ik' ? spec.breath : undefined;
      const period = breath?.seconds ?? 2.8;
      const turn = breath?.out ?? 0.5;

      const applyFrame = (tSec: number) => {
        if (spec.kind === 'clip' && mixer) {
          mixer.setTime(tSec);
        } else {
          const t = (tSec / period) % 1;
          applyIK(ease(t < turn ? t / turn : (1 - t) / (1 - turn)));
        }
        flattenFeet(bones);
        bodyTick(spec.kind === 'clip' ? (tSec % clipDur) / clipDur : (tSec / period) % 1);
        syncLines();
      };

      // Frame the whole motion: union of the joints over the full cycle, so raised hands or a deep squat never leave the frame.
      const computePoseBox = () => {
        const box = new THREE.Box3();
        const v = new THREE.Vector3();
        const dur = spec.kind === 'clip' ? clipDur : period;
        for (let i = 0; i < 8; i++) {
          applyFrame((dur * i) / 8);
          model!.updateMatrixWorld(true);
          SKELETON_JOINTS.forEach((nm) => {
            const bn = bones.get(nm);
            if (bn) { bn.getWorldPosition(v); box.expandByPoint(v); }
          });
          // the head sits past the neck joint, along whichever way the neck points (up standing, sideways lying)
          const neck = bones.get('neck');
          if (neck) box.expandByPoint(v.set(0, 0.3, 0).applyMatrix4(neck.matrixWorld));
        }
        box.expandByScalar(0.14);
        return box;
      };

      const box = computePoseBox();
      applyFrame(0);
      const center = box.getCenter(new THREE.Vector3());
      center.y += 0.09; // aim a little high: the camera looks down, and the view buttons cover the top of the stage
      const size = box.getSize(new THREE.Vector3());
      // the stage is wider than tall, so a lying figure can come closer than a standing one
      const maxDim = Math.max(size.y * 1.3, Math.hypot(size.x, size.z) / Math.min(cam.aspect, 1.7), 0.8);
      const dist = maxDim * (compact ? 2.1 : 2);
      const curDir = new THREE.Vector3(...cp).normalize().applyAxisAngle(upAxis, yaw);
      const syncCam = () => {
        cam.position.copy(center).addScaledVector(curDir, dist);
        cam.lookAt(center);
      };
      syncCam();
      camControlRef.current = {
        setDir: (d) => {
          curDir.set(d[0], d[1], d[2]).normalize().applyAxisAngle(upAxis, yaw);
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
      floor.position.set(center.x, box.min.y, center.z);
      floor.rotation.y = yaw;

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
        const frac = spec.kind === 'clip' ? (elapsedSec % clipDur) / clipDur : ((elapsedSec / period) % 1);
        // a breathing drill names the whole exhale and inhale; a rep names whichever end the figure is nearer
        setPhase(breath ? (frac < turn ? 1 : 0) : frac < 0.25 || frac >= 0.75 ? 0 : 1);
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
  }, [id, spec, band, compact]);

  return (
    <div className="flex w-full flex-col items-center gap-1.5">
      <div className={cn(
        'relative w-full overflow-hidden',
        compact ? 'h-36 [@media(max-height:800px)]:h-28 rounded-xl border bg-muted/20' : 'h-48 max-w-[280px]',
      )}>
        <canvas
          ref={canvasRef}
          className="size-full cursor-grab touch-none active:cursor-grabbing"
          aria-label={`3D demonstration: ${spec.label[0]} to ${spec.label[1]}`}
          onPointerDown={(e) => {
            dragRef.current = { x: e.clientX, y: e.clientY };
            (e.currentTarget as HTMLCanvasElement).setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!dragRef.current) return;
            const dx = e.clientX - dragRef.current.x;
            const dy = e.clientY - dragRef.current.y;
            dragRef.current = { x: e.clientX, y: e.clientY };
            camControlRef.current?.orbit(dx, dy);
          }}
          onPointerUp={() => { dragRef.current = null; }}
          onPointerCancel={() => { dragRef.current = null; }}
        />
        {(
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
      {band && <p className="text-xs font-medium text-orange-500">{BAND_NOTE[band]}</p>}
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
    return <Pose key={id} id={id} compact />;
  }

  return (
    <div className="flex w-full flex-col items-center gap-1.5">
      <div className="relative flex h-36 [@media(max-height:800px)]:h-28 w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed bg-muted/20 px-4 text-center">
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
