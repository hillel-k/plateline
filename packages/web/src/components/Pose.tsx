import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * Schematic side-view figure that moves between the start and end of an exercise.
 * Angles: 0 = pointing down, 90 = forward (right), 180 = up, measured clockwise. Drawn by hand, not traced from anyone's images.
 */
interface P { t: number; ua: number; fa: number; th: number; sh: number; ft?: number; pinX?: number; pinY?: number }
interface Family { a: P; b: P; pin: 'ankle' | 'wrist' | 'free'; /** fixed band end or bar */ anchor?: [number, number] | 'foot'; bar?: number; label: [string, string] }

const FL = 84;
const STAND = { t: 180, th: 0, sh: 0, ua: 0, fa: 0 };
export const FAMILIES: Record<string, Family> = {
  pushup: { pin: 'wrist', label: ['Top', 'Bottom'], a: { t: 113, th: 293, sh: 293, ua: 0, fa: 0, pinX: 84 }, b: { t: 99, th: 279, sh: 279, ua: -110, fa: 15, pinX: 84 } },
  squat: { pin: 'ankle', label: ['Stand', 'Sit back and down'], a: { ...STAND, ua: 90, fa: 90, pinX: 62, pinY: FL }, b: { t: 155, th: 80, sh: -30, ua: 90, fa: 90, pinX: 62, pinY: FL } },
  hinge: { pin: 'ankle', label: ['Stand tall', 'Hips back'], a: { ...STAND, pinX: 62, pinY: FL }, b: { t: 125, th: 350, sh: 0, ua: 0, fa: 0, pinX: 62, pinY: FL } },
  bridge: { pin: 'free', label: ['Lie down', 'Hips up'], a: { t: 270, th: 140, sh: 20, ua: 90, fa: 90 }, b: { t: 300, th: 100, sh: 10, ua: 90, fa: 90 } },
  row: { pin: 'ankle', anchor: [116, 34], label: ['Reach', 'Pull elbows back'], a: { ...STAND, ua: 90, fa: 90, pinX: 62, pinY: FL }, b: { ...STAND, ua: -75, fa: 80, pinX: 62, pinY: FL } },
  chest: { pin: 'ankle', anchor: [4, 34], label: ['Hands at chest', 'Press forward'], a: { ...STAND, ua: -95, fa: 85, pinX: 62, pinY: FL }, b: { ...STAND, ua: 90, fa: 90, pinX: 62, pinY: FL } },
  press: { pin: 'ankle', anchor: 'foot', label: ['Hands at shoulders', 'Press up'], a: { ...STAND, ua: 25, fa: 165, pinX: 62, pinY: FL }, b: { ...STAND, ua: 180, fa: 180, pinX: 62, pinY: FL } },
  pulldown: { pin: 'ankle', anchor: [74, 2], label: ['Arms up', 'Elbows down'], a: { ...STAND, ua: 180, fa: 180, pinX: 62, pinY: FL }, b: { ...STAND, ua: 10, fa: 170, pinX: 62, pinY: FL } },
  pullup: { pin: 'wrist', bar: 18, label: ['Hang', 'Chin over the bar'], a: { ...STAND, ua: 180, fa: 180, pinX: 60, pinY: 18 }, b: { ...STAND, ua: 10, fa: 170, pinX: 60, pinY: 18 } },
  curl: { pin: 'ankle', anchor: 'foot', label: ['Arms down', 'Curl up'], a: { ...STAND, ua: 12, pinX: 62, pinY: FL }, b: { ...STAND, ua: 12, fa: 155, pinX: 62, pinY: FL } },
  triext: { pin: 'ankle', anchor: [74, 2], label: ['Elbows bent', 'Straighten'], a: { ...STAND, ua: 12, fa: 160, pinX: 62, pinY: FL }, b: { ...STAND, ua: 12, fa: 10, pinX: 62, pinY: FL } },
  prone: { pin: 'free', label: ['Lie face down', 'Lift chest, arms, legs'], a: { t: 92, th: 268, sh: 268, ua: 90, fa: 90 }, b: { t: 118, th: 262, sh: 262, ua: 105, fa: 105 } },
  birddog: { pin: 'free', label: ['On all fours', 'Reach arm and leg'], a: { t: 92, th: 0, sh: -90, ua: 0, fa: 0 }, b: { t: 92, th: -90, sh: -90, ua: 90, fa: 90 } },
  calf: { pin: 'ankle', label: ['Down', 'Up on your toes'], a: { ...STAND, ft: 90, pinX: 62, pinY: FL }, b: { ...STAND, ft: 40, pinX: 62, pinY: FL - 6 } },
};
const MAP: Record<string, string[]> = {
  pushup: ['push_up', 'close_grip_push_up', 'diamond_push_up', 'archer_push_up'],
  squat: ['bodyweight_squat', 'band_squat', 'db_goblet_squat'],
  hinge: ['band_rdl', 'db_rdl', 'band_good_morning', 'db_good_morning', 'band_pull_through'],
  bridge: ['glute_bridge', 'frog_pump', 'single_leg_glute_bridge'],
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

const L = { trunk: 22, ua: 12, fa: 11, th: 15, sh: 15, foot: 6 };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);
const dir = (deg: number): [number, number] => [Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)];

function joints(p: P, pin: Family['pin']) {
  const add = (o: [number, number], deg: number, len: number): [number, number] => { const [dx, dy] = dir(deg); return [o[0] + dx * len, o[1] + dy * len]; };
  const hip: [number, number] = [0, 0];
  const neck = add(hip, p.t, L.trunk);
  const head = add(neck, p.t, 7);
  const elbow = add(neck, p.ua, L.ua);
  const wrist = add(elbow, p.fa, L.fa);
  const knee = add(hip, p.th, L.th);
  const ankle = add(knee, p.sh, L.sh);
  const toe = add(ankle, p.ft ?? 90, L.foot);
  const j = { hip, neck, head, elbow, wrist, knee, ankle, toe };
  const names = Object.keys(j) as (keyof typeof j)[];
  const low = Math.max(...names.map((n) => j[n][1] + (n === 'head' ? 4.6 : 0)));
  const pinned = pin === 'ankle' ? j.ankle : pin === 'wrist' ? j.wrist : null;
  const dy = p.pinY !== undefined && pinned ? p.pinY - pinned[1] : FL - low;
  const xs = names.map((n) => j[n][0]);
  const dx = p.pinX !== undefined && pinned ? p.pinX - pinned[0] : 60 - (Math.min(...xs) + Math.max(...xs)) / 2;
  return Object.fromEntries(names.map((n) => [n, [j[n][0] + dx, j[n][1] + dy] as [number, number]])) as typeof j;
}
const mix = (a: P, b: P, k: number): P => ({
  t: lerp(a.t, b.t, k), ua: lerp(a.ua, b.ua, k), fa: lerp(a.fa, b.fa, k), th: lerp(a.th, b.th, k), sh: lerp(a.sh, b.sh, k),
  ft: lerp(a.ft ?? 90, b.ft ?? 90, k), pinX: a.pinX !== undefined && b.pinX !== undefined ? lerp(a.pinX, b.pinX, k) : undefined,
  pinY: a.pinY !== undefined && b.pinY !== undefined ? lerp(a.pinY, b.pinY, k) : undefined,
});

export function Figure({ fam, k }: { fam: Family; k: number }) {
  const j = useMemo(() => joints(mix(fam.a, fam.b, k), fam.pin), [fam, k]);
  const line = (pts: [number, number][]) => pts.map((p) => p.join(',')).join(' ');
  const anchor = fam.anchor === 'foot' ? ([j.ankle[0], FL] as [number, number]) : fam.anchor;
  return (
    <svg viewBox="0 0 120 96" className="h-full w-full text-foreground" role="img" aria-hidden="true">
      {fam.bar === undefined && <line x1="6" x2="114" y1={FL + 1} y2={FL + 1} stroke="currentColor" strokeOpacity="0.2" strokeWidth="1" />}
      {fam.bar !== undefined && <line x1="30" x2="90" y1={fam.bar} y2={fam.bar} stroke="currentColor" strokeOpacity="0.5" strokeWidth="2.5" strokeLinecap="round" />}
      {anchor && <line x1={anchor[0]} y1={anchor[1]} x2={j.wrist[0]} y2={j.wrist[1]} stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2" strokeDasharray="3 2.5" />}
      <g fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <polyline points={line([j.toe, j.ankle, j.knee, j.hip, j.neck])} />
        <polyline points={line([j.neck, j.elbow, j.wrist])} strokeOpacity="0.8" />
        <circle cx={j.head[0]} cy={j.head[1]} r="4.6" strokeWidth="2.4" />
      </g>
    </svg>
  );
}

export function Pose({ id }: { id: string }) {
  const fam = FAMILIES[FAMILY_OF[id]!]!;
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [k, setK] = useState(0);
  const raf = useRef(0);
  useEffect(() => {
    if (reduced) return;
    const t0 = performance.now();
    const tick = (now: number) => {
      const ph = ((now - t0) % 3600) / 3600; // 0..1
      const tri = ph < 0.5 ? ph * 2 : (1 - ph) * 2; // 0..1..0
      setK(ease(Math.min(1, Math.max(0, tri * 1.5 - 0.25)))); // brief holds at both ends
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [reduced, id]);
  if (reduced) {
    return (
      <div className="grid grid-cols-2 gap-2">
        {[0, 1].map((n) => <div key={n}><div className="h-28"><Figure fam={fam} k={n} /></div><p className="text-center text-xs text-muted-foreground">{fam.label[n]}</p></div>)}
      </div>
    );
  }
  return (
    <div>
      <div className="mx-auto h-36 max-w-[17rem]"><Figure fam={fam} k={k} /></div>
      <p className="text-center text-xs text-muted-foreground">{fam.label[0]} to {fam.label[1].toLowerCase()}</p>
    </div>
  );
}
