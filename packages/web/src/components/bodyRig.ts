import * as THREE from 'three';

export type MuscleLoad = Map<string, 'primary' | 'secondary'>;

/**
 * A muscular male figure built from rigid parts parented to the rig's bones (so every clip and IK pose drives it), drawn flat
 * with an outline. Each muscle group is its own part: the ones the exercise trains are tinted and swell with the rep.
 * Bone axes: -y runs down the limb, +z is forward, +x is the figure's left.
 */
export function buildBody(bones: Map<string, THREE.Bone>, dark: boolean, load: MuscleLoad) {
  const fill = new THREE.MeshBasicMaterial({ color: dark ? 0x27272a : 0xf4f4f5 });
  const prime = new THREE.MeshBasicMaterial({ color: dark ? 0x0369a1 : 0x7dd3fc });
  const second = new THREE.MeshBasicMaterial({ color: dark ? 0x1e3a56 : 0xbae6fd });
  const edge = new THREE.MeshBasicMaterial({ color: dark ? 0xe4e4e7 : 0x18181b, side: THREE.BackSide });
  edge.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normalize(normal) * 0.007;');
  };

  const swell: { g: THREE.Group; amount: number }[] = [];
  /** Ellipsoid at (x, y, z), radii (rx, ry, rz); built around its own centre so a muscle can swell in place. */
  const ball = (bone: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, muscle?: string) => {
    const b = bones.get(bone);
    if (!b) return;
    const role = muscle ? load.get(muscle) : undefined;
    const geo = new THREE.SphereGeometry(1, 20, 14);
    geo.scale(rx, ry, rz);
    geo.computeVertexNormals();
    const g = new THREE.Group();
    g.position.set(x, y, z);
    for (const mat of [role === 'primary' ? prime : role === 'secondary' ? second : fill, edge]) {
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      g.add(m);
    }
    b.add(g);
    if (role) swell.push({ g, amount: role === 'primary' ? 0.1 : 0.05 });
  };
  const limb = (bone: string, len: number, r0: number, r1: number) => {
    const b = bones.get(bone);
    if (!b) return;
    const geo = new THREE.CylinderGeometry(r0, r1, len, 18, 1, false);
    geo.translate(0, -len / 2, 0);
    for (const mat of [fill, edge]) {
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      b.add(m);
    }
  };

  // pelvis and trunk: broad chest tapering to a narrow waist
  ball('hips', 0, 0.02, 0, 0.15, 0.1, 0.1);
  ball('spine', 0, 0.09, 0, 0.12, 0.12, 0.08);
  ball('spine', 0, 0.27, 0, 0.17, 0.14, 0.09);
  ball('spine', 0, 0.12, 0.065, 0.065, 0.11, 0.035, 'abs');
  ball('spine', 0, 0.07, -0.065, 0.065, 0.09, 0.035, 'lower_back');
  ball('spine', 0, 0.33, -0.055, 0.12, 0.09, 0.04, 'upper_back');
  ball('spine', 0, 0.25, -0.072, 0.055, 0.07, 0.03, 'lower_traps');
  // neck and head
  ball('neck', 0, 0.04, 0, 0.05, 0.07, 0.05);
  ball('neck', 0, 0.2, 0.012, 0.078, 0.102, 0.092);

  for (const [s, side] of [[1, 'L'], [-1, 'R']] as const) {
    // trunk muscles come in pairs
    ball('spine', s * 0.088, 0.27, 0.075, 0.09, 0.072, 0.052, 'chest');
    ball('spine', s * 0.115, 0.12, 0.025, 0.04, 0.1, 0.06, 'obliques');
    ball('spine', s * 0.158, 0.22, 0.03, 0.028, 0.07, 0.055, 'serratus');
    ball('spine', s * 0.105, 0.2, -0.062, 0.095, 0.12, 0.042, 'lats');
    ball('spine', s * 0.145, 0.335, -0.06, 0.05, 0.04, 0.03, 'rotator_cuff');
    ball('hips', s * 0.082, -0.04, -0.07, 0.09, 0.085, 0.07, 'glutes');
    // arm: shoulder cap, upper arm, elbow, forearm, hand
    ball(`arm${side}`, 0, 0, 0, 0.05);
    limb(`arm${side}`, 0.29, 0.042, 0.034);
    ball(`arm${side}`, 0, -0.03, 0.04, 0.052, 0.075, 0.05, 'front_delts');
    ball(`arm${side}`, s * 0.038, -0.03, 0, 0.046, 0.085, 0.052, 'side_delts');
    ball(`arm${side}`, 0, -0.03, -0.042, 0.05, 0.07, 0.046, 'rear_delts');
    ball(`arm${side}`, 0, -0.14, 0.034, 0.044, 0.095, 0.042, 'biceps');
    ball(`arm${side}`, 0, -0.14, -0.036, 0.046, 0.1, 0.044, 'triceps');
    ball(`elbow${side}`, 0, 0, 0, 0.036);
    limb(`elbow${side}`, 0.25, 0.04, 0.026);
    ball(`elbow${side}`, 0, -0.08, 0.004, 0.046, 0.1, 0.042); // forearm
    ball(`hand${side}`, 0, -0.07, 0, 0.033, 0.075, 0.019);
    // leg: hip, thigh, knee, shin, foot
    ball(`leg${side}`, 0, 0, 0, 0.085);
    limb(`leg${side}`, 0.42, 0.075, 0.052);
    ball(`leg${side}`, 0, -0.2, 0.03, 0.078, 0.17, 0.072, 'quads');
    ball(`leg${side}`, 0, -0.2, -0.04, 0.072, 0.16, 0.062, 'hamstrings');
    ball(`leg${side}`, -s * 0.045, -0.17, 0, 0.034, 0.13, 0.042, 'adductors');
    ball(`knee${side}`, 0, 0, 0, 0.055);
    limb(`knee${side}`, 0.4, 0.05, 0.034);
    ball(`knee${side}`, 0, -0.12, -0.014, 0.058, 0.11, 0.06, 'calves');
    ball(`foot${side}`, 0, -0.03, 0.065, 0.046, 0.036, 0.125);
    ball(`foot${side}`, 0, 0, 0, 0.038);
  }

  /** phase 0..1 through the rep: muscles swell to a peak mid-rep and relax again. */
  return (phase: number) => {
    const k = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
    for (const { g, amount } of swell) g.scale.setScalar(1 + amount * k);
  };
}

const _q = new THREE.Quaternion();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
/** Standing-style poses: keep the sole flat on the floor instead of tilting with the shin. */
export function flattenFeet(bones: Map<string, THREE.Bone>) {
  for (const s of ['L', 'R']) {
    const foot = bones.get(`foot${s}`), knee = bones.get(`knee${s}`);
    if (!foot || !knee || !foot.parent || foot.userData.aimed) continue;
    foot.getWorldPosition(_a);
    knee.getWorldPosition(_b);
    const shinUp = Math.abs(_b.y - _a.y) / Math.max(0.01, _b.distanceTo(_a));
    if (shinUp < 0.55) continue; // lying or kneeling: leave the foot alone
    foot.parent.getWorldQuaternion(_q).invert();
    foot.quaternion.copy(_q);
  }
}
