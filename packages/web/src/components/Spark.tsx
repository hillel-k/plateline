import { useRef, useState } from 'react';

/** Thin single-series line with a scrubbable point. Reports the scrubbed index to the parent. */
export function Spark({ values, onScrub }: { values: number[]; onScrub?: (i: number | null) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const W = 100, H = 36, pad = 4;
  const lo = Math.min(...values), hi = Math.max(...values);
  const x = (i: number) => (i / (values.length - 1)) * W;
  const y = (v: number) => H - pad - ((v - lo) / (hi - lo || 1)) * (H - pad * 2);
  const idx = hover ?? values.length - 1;
  const set = (i: number | null) => { setHover(i); onScrub?.(i); };
  const move = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    set(Math.max(0, Math.min(values.length - 1, Math.round(((e.clientX - r.left) / r.width) * (values.length - 1)))));
  };
  return (
    <div className="relative">
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-9 w-full touch-pan-y overflow-visible text-foreground"
      onPointerMove={move} onPointerDown={move} onPointerLeave={() => set(null)} onPointerUp={() => set(null)} role="img" aria-label="Strength trend">
      <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {hover !== null && <line x1={x(idx)} x2={x(idx)} y1="0" y2={H} stroke="currentColor" strokeOpacity="0.25" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
    </svg>
    <span className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground ring-2 ring-background" style={{ left: `${x(idx)}%`, top: `${(y(values[idx]!) / H) * 100}%` }} />
    </div>
  );
}
