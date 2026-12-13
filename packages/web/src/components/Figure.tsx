import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/** Exercises that have an authored motion. */
const MOTIONS = new Set(['band_chest_press']);
export const hasFigure = (id: string) => MOTIONS.has(id);

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rad = (d: number) => (d * Math.PI) / 180;

type Mat = THREE.LineBasicMaterial;

/** Wireframe of a tapered limb hanging down from its origin. */
function limb(len: number, r0: number, r1: number, mat: Mat, seg = 8) {
  const g = new THREE.CylinderGeometry(r0, r1, len, seg, 1);
  g.translate(0, -len / 2, 0);
  return new THREE.LineSegments(new THREE.EdgesGeometry(g, 20), mat);
}
function ball(r: number, mat: Mat, w = 10, h = 7) {
  return new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(r, w, h)), mat);
}

function buildRig(mat: Mat, soft: Mat) {
  const root = new THREE.Group();

  // legs, standing
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.1, 0.95, 0);
    hip.rotation.z = side * -0.04;
    hip.add(limb(0.47, 0.085, 0.06, soft));
    const knee = new THREE.Group();
    knee.position.y = -0.47;
    knee.add(limb(0.46, 0.06, 0.04, soft));
    const foot = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.09, 0.05, 0.24)), soft);
    foot.position.set(0, -0.47, 0.06);
    knee.add(foot);
    hip.add(knee);
    knee.position.y = -0.47;
    root.add(hip);
  }

  // torso: pelvis to shoulders
  const torso = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.2, 0.15, 0.58, 10, 1), 20),
    mat,
  );
  torso.scale.z = 0.6;
  torso.position.y = 1.24;
  root.add(torso);
  const head = ball(0.105, mat);
  head.position.y = 1.7;
  root.add(head);
  const neck = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.04, 0.045, 0.08, 6)), mat);
  neck.position.y = 1.6;
  root.add(neck);

  // arms
  const arms = [-1, 1].map((side) => {
    const shoulder = new THREE.Group();
    shoulder.rotation.order = 'YXZ';
    shoulder.position.set(side * 0.24, 1.47, 0);
    shoulder.add(ball(0.045, mat, 6, 4));
    shoulder.add(limb(0.3, 0.05, 0.04, mat, 6));
    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    elbow.add(limb(0.27, 0.04, 0.03, mat, 6));
    const hand = new THREE.Group();
    hand.position.y = -0.27;
    hand.add(ball(0.035, mat, 6, 4));
    elbow.add(hand);
    shoulder.add(elbow);
    root.add(shoulder);
    return { side, shoulder, elbow, hand };
  });
  return { root, arms };
}

/** Chest press with a band anchored behind the lifter. t: 0 = hands at chest, 1 = arms extended. */
function poseChestPress(arms: ReturnType<typeof buildRig>['arms'], t: number) {
  const upper = lerp(-80, 90, t); // degrees forward of straight down
  const fore = lerp(80, 90, t);
  const splay = lerp(-0.5, 0, t); // elbows out at the chest, parallel at lockout
  for (const a of arms) {
    a.shoulder.rotation.set(-rad(upper), a.side * splay, 0);
    a.elbow.rotation.set(-rad(fore - upper), 0, 0);
  }
}

export function Figure({ id }: { id: string }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el || !MOTIONS.has(id)) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
    const mat = new THREE.LineBasicMaterial({ color: 0xffffff });
    const soft = new THREE.LineBasicMaterial({ color: 0x888888, transparent: true, opacity: 0.7 });
    const bandMat = new THREE.LineDashedMaterial({ color: 0x888888, dashSize: 0.05, gapSize: 0.04 });

    const { root, arms } = buildRig(mat, soft);
    scene.add(root);

    // floor ring
    const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 48 }, (_, i) => new THREE.Vector3(Math.cos((i / 48) * Math.PI * 2) * 0.7, 0, Math.sin((i / 48) * Math.PI * 2) * 0.7))), soft);
    scene.add(ring);
    // anchor post behind the lifter
    const post = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 1.1, -0.95), new THREE.Vector3(0, 1.85, -0.95)]), mat);
    scene.add(post);
    const anchor = new THREE.Vector3(0, 1.47, -0.95);
    const bands = arms.map(() => {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const l = new THREE.Line(g, bandMat);
      scene.add(l);
      return l;
    });

    const size = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);

    const v = new THREE.Vector3();
    let lastColor = '';
    let raf = 0;
    const start = performance.now();
    const frame = (now: number) => {
      const s = (now - start) / 1000;
      const c = (s / 3.4) % 1;
      const t = reduce ? 1 : c < 0.4 ? ease(c / 0.4) : c < 0.5 ? 1 : c < 0.9 ? 1 - ease((c - 0.5) / 0.4) : 0;
      poseChestPress(arms, t);

      // theme colour follows the page
      const col = getComputedStyle(el).color;
      if (col !== lastColor) {
        lastColor = col;
        mat.color.set(col);
        soft.color.set(col);
        bandMat.color.set(col);
      }

      root.updateMatrixWorld(true);
      arms.forEach((a, i) => {
        a.hand.getWorldPosition(v);
        const pts = [v.clone(), anchor.clone().setX(a.side * 0.02)];
        bands[i]!.geometry.setFromPoints(pts);
        bands[i]!.computeLineDistances();
      });

      // slow swing between a three-quarter and a side view
      const az = reduce ? rad(55) : rad(55 + 30 * Math.sin(s * 0.5));
      camera.position.set(Math.sin(az) * 4.3, 1.2, Math.cos(az) * 4.3);
      camera.lookAt(0, 0.85, -0.2);
      renderer.render(scene, camera);
      if (!reduce) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
      });
      [mat, soft, bandMat].forEach((m) => m.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [id]);

  return <div ref={host} className="h-36 w-full text-foreground" role="img" aria-label="Exercise preview" />;
}
