import { describeTrend, type TrendResult } from '@plateline/engine';
import { V3_NUMBERS, v3Series, v3Trend } from '@/lib/postureV3';
import type { PostureRecord } from '@/lib/profile';
import { cn } from '@/lib/utils';

const STATUS_STYLE: Record<string, string> = {
  improving: 'bg-emerald-500/15 text-emerald-500',
  worse: 'bg-amber-500/15 text-amber-500',
  no_change: 'bg-muted text-muted-foreground',
  building: 'bg-muted text-muted-foreground',
};

/** Sparkline of session values with a grey band = the noise around your baseline. */
function BandSpark({ values, baseline, noise }: { values: number[]; baseline: number | null; noise: number }) {
  if (values.length < 2) return null;
  const W = 100, H = 40, pad = 4;
  const lo = Math.min(...values, baseline !== null ? baseline - noise : Infinity);
  const hi = Math.max(...values, baseline !== null ? baseline + noise : -Infinity);
  const x = (i: number) => (i / (values.length - 1)) * W;
  const y = (v: number) => H - pad - ((v - lo) / (hi - lo || 1)) * (H - pad * 2);
  return (
    <div className="relative mt-3">
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-10 w-full overflow-visible text-foreground" role="img" aria-label="Trend with noise band">
      {baseline !== null && <rect x="0" width={W} y={y(baseline + noise)} height={Math.max(1, y(baseline - noise) - y(baseline + noise))} className="fill-muted-foreground/15" />}
      <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
    <span className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground ring-2 ring-background" style={{ left: '100%', top: `${(y(values.at(-1)!) / H) * 100}%` }} />
    </div>
  );
}

function TrendCard({ n, values, trend }: { n: (typeof V3_NUMBERS)[number]; values: number[]; trend: TrendResult }) {
  const words = describeTrend(n.name, n.unit, trend, n.digits);
  const latest = values.at(-1);
  return (
    <section className="rounded-xl border p-4" aria-label={n.area}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider text-muted-foreground">{n.area}{n.experimental ? ' · experimental' : ''}</div>
          <div className="mt-0.5 text-2xl font-semibold tabular-nums">{latest !== undefined ? `${latest.toFixed(n.digits)}${n.unit}` : '–'}</div>
        </div>
        <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium', STATUS_STYLE[trend.status])}>{words.label}</span>
      </div>
      <BandSpark values={values} baseline={trend.baseline} noise={trend.noise} />
      <p className="mt-2 text-sm">{words.sentence}</p>
      <p className="mt-1 text-xs text-muted-foreground">{n.hint}</p>
    </section>
  );
}

/** The three v3 posture cards (pelvis, neck, shoulders). Renders nothing for a number with no data. */
export function PostureTrendCards({ checks }: { checks: readonly PostureRecord[] }) {
  return (
    <>
      {V3_NUMBERS.map((n) => {
        const values = v3Series(checks, n.key);
        if (values.length === 0) return null;
        return <TrendCard key={n.key} n={n} values={values} trend={v3Trend(checks, n.key)} />;
      })}
    </>
  );
}

/** One-word headline across the three numbers, for summary tiles. */
export function postureHeadline(checks: readonly PostureRecord[]): { label: string; tone: 'good' | 'warn' | 'neutral'; sub: string } {
  const trends = V3_NUMBERS.filter((n) => v3Series(checks, n.key).length > 0).map((n) => v3Trend(checks, n.key));
  if (trends.length === 0) return { label: 'Not started', tone: 'neutral', sub: 'A 3-minute check' };
  const sessions = Math.max(...trends.map((t) => t.n));
  if (trends.every((t) => t.status === 'building')) return { label: 'Building baseline', tone: 'neutral', sub: `${sessions} of 3 checks` };
  const improving = trends.filter((t) => t.status === 'improving').length;
  const worse = trends.filter((t) => t.status === 'worse').length;
  if (improving > 0 && worse === 0) return { label: 'Improving', tone: 'good', sub: `${improving} of ${trends.length} areas` };
  if (worse > 0 && improving === 0) return { label: 'Needs a look', tone: 'warn', sub: `${worse} of ${trends.length} areas` };
  if (improving > 0 && worse > 0) return { label: 'Mixed', tone: 'neutral', sub: `${improving} up, ${worse} down` };
  return { label: 'No clear change', tone: 'neutral', sub: `${sessions} checks` };
}
