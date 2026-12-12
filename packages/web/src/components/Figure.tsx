import { useEffect, useRef, useState } from 'react';

/**
 * Side-view line figure. A pose is two absolute arm-segment angles in degrees
 * (0 = hanging straight down, positive = swinging forward). Everything else is fixed.
 */
interface Pose { upper: number; fore: number }
interface Motion { a: Pose; b: Pose; anchor?: [number, number] }

const MOTIONS: Record<string, Motion> = {
  band_chest_press: { a: { upper: -80, fore: 80 }, b: { upper: 90, fore: 90 }, anchor: [10, 30] },
};

const SH: [number, number] = [56, 30];
const UP = 20;
const FO = 19;
const seg = (p: [number, number], len: number, deg: number): [number, number] => [p[0] + len * Math.sin((deg * Math.PI) / 180), p[1] + len * Math.cos((deg * Math.PI) / 180)];
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export const hasFigure = (id: string) => id in MOTIONS;

export function Figure({ id }: { id: string }) {
  const m = MOTIONS[id];
  const reduce = useRef(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [t, setT] = useState(reduce.current ? 1 : 0);
  useEffect(() => {
    if (reduce.current) return;
    let raf = 0;
    const start = performance.now();
    const loop = (now: number) => {
      const c = ((now - start) / 3200) % 1; // 3.2 s loop: press out, hold, return, hold
      setT(c < 0.4 ? ease(c / 0.4) : c < 0.5 ? 1 : c < 0.9 ? 1 - ease((c - 0.5) / 0.4) : 0);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  if (!m) return null;

  const upper = m.a.upper + (m.b.upper - m.a.upper) * t;
  const fore = m.a.fore + (m.b.fore - m.a.fore) * t;
  const elbow = seg(SH, UP, upper);
  const hand = seg(elbow, FO, fore);
  const pts = (...p: [number, number][]) => p.map((q) => q.join(',')).join(' ');

  return (
    <svg viewBox="0 0 160 130" className="h-28 w-auto text-foreground" role="img" aria-label="Exercise preview" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <line x1="4" y1="122" x2="156" y2="122" className="text-border" stroke="currentColor" strokeWidth="1" />
      {m.anchor && <line x1={m.anchor[0]} y1={m.anchor[1] - 12} x2={m.anchor[0]} y2={m.anchor[1] + 12} className="text-muted-foreground" strokeWidth="3" />}
      {m.anchor && <line x1={m.anchor[0]} y1={m.anchor[1]} x2={hand[0]} y2={hand[1]} className="text-muted-foreground" strokeWidth="1.2" strokeDasharray="3 3" />}
      <polyline points={pts([56, 122], [59, 94], [56, 66])} className="text-muted-foreground" />
      <polyline points={pts([56, 122], [68, 122])} className="text-muted-foreground" />
      <polyline points={pts([56, 66], [56, 30])} />
      <circle cx="58" cy="17" r="7" />
      <polyline points={pts(SH, elbow, hand)} />
      {[SH, elbow, hand].map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="1.8" fill="currentColor" stroke="none" />)}
    </svg>
  );
}
