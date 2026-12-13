import { cn } from '@/lib/utils';

export type MuscleRole = 'primary' | 'secondary';
export interface MuscleUse { muscle: string; role: MuscleRole }

type Shape =
  | { t: 'e'; cx: number; cy: number; rx: number; ry: number; rot?: number }
  | { t: 'r'; x: number; y: number; w: number; h: number; rx: number }
  | { t: 'p'; d: string };

const e = (cx: number, cy: number, rx: number, ry: number, rot = 0): Shape => ({ t: 'e', cx, cy, rx, ry, rot });
/** left and right copy of a shape centred on x = 50 */
const pair = (cx: number, cy: number, rx: number, ry: number, rot = 0): Shape[] => [e(cx, cy, rx, ry, rot), e(100 - cx, cy, rx, ry, -rot)];

/** Simple geometric figure, 100 x 200. Order matters: later shapes draw on top. */
const FRONT: [string, Shape[]][] = [
  ['side_delts', pair(26, 42, 4.5, 7)],
  ['front_delts', pair(34, 43, 5, 6)],
  ['chest', pair(43, 52, 9, 7)],
  ['serratus', pair(35, 66, 3, 6)],
  ['abs', [{ t: 'r', x: 44, y: 60, w: 12, h: 28, rx: 4 }]],
  ['obliques', pair(37, 78, 4, 10)],
  ['biceps', pair(22, 58, 4, 9)],
  ['quads', pair(41, 120, 8, 22)],
  ['adductors', pair(47.5, 118, 2.5, 14)],
  ['calves', pair(40, 166, 5, 14)],
];
const BACK: [string, Shape[]][] = [
  ['rear_delts', pair(32, 43, 5, 6)],
  ['upper_back', [{ t: 'p', d: 'M50 31 L63 41 L58 56 L50 64 L42 56 L37 41 Z' }]],
  ['lower_traps', [e(50, 67, 5, 5)]],
  ['rotator_cuff', pair(39, 48, 3.5, 3.5)],
  ['lats', pair(38, 74, 6, 12, 8)],
  ['triceps', pair(22, 58, 4, 9)],
  ['lower_back', [{ t: 'r', x: 44, y: 78, w: 12, h: 14, rx: 4 }]],
  ['glutes', pair(43, 101, 8, 8)],
  ['hamstrings', pair(41, 127, 7, 20)],
  ['calves', pair(40, 166, 5, 14)],
];

/** body outline, drawn first so untrained muscles still read as a person */
const BASE: Shape[] = [
  e(50, 13, 8.5, 9.5),
  { t: 'r', x: 46, y: 21, w: 8, h: 9, rx: 3 },
  { t: 'r', x: 33, y: 32, w: 34, h: 62, rx: 12 },
  ...pair(21, 84, 3.5, 11),
  ...pair(41, 120, 8.5, 24),
  ...pair(40, 166, 5.5, 16),
];

function Draw({ s, className }: { s: Shape; className: string }) {
  if (s.t === 'e') return <ellipse cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} transform={s.rot ? `rotate(${s.rot} ${s.cx} ${s.cy})` : undefined} className={className} />;
  if (s.t === 'r') return <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} className={className} />;
  return <path d={s.d} className={className} />;
}

function Body({ regions, use, label }: { regions: [string, Shape[]][]; use: Map<string, MuscleRole>; label: string }) {
  return (
    <figure className="flex flex-col items-center gap-1">
      <svg viewBox="0 0 100 190" role="img" aria-label={`${label} view of the muscles worked`} className="h-36 w-auto">
        {BASE.map((s, i) => <Draw key={i} s={s} className="fill-muted-foreground/15" />)}
        {regions.map(([m, shapes]) => {
          const role = use.get(m);
          const cls = role === 'primary' ? 'fill-foreground' : role === 'secondary' ? 'fill-foreground/45' : 'fill-muted-foreground/25';
          return <g key={m} className={cn('transition-colors duration-500')}>{shapes.map((s, i) => <Draw key={i} s={s} className={cls} />)}</g>;
        })}
      </svg>
      <figcaption className="text-xs text-muted-foreground">{label}</figcaption>
    </figure>
  );
}

/** Front and back figure; bright = main muscles worked, dim = helped. */
export function MuscleMap({ exercises, className }: { exercises: { muscles: MuscleUse[] }[]; className?: string }) {
  const use = new Map<string, MuscleRole>();
  for (const ex of exercises) for (const m of ex.muscles) if (use.get(m.muscle) !== 'primary') use.set(m.muscle, m.role);
  return (
    <div className={cn('flex justify-center gap-10', className)}>
      <Body regions={FRONT} use={use} label="Front" />
      <Body regions={BACK} use={use} label="Back" />
    </div>
  );
}
