import { useEffect, useMemo, useState } from 'react';
import { comparePostureAssessments, describeTrend, measurePostureBattery, postureFindings, type PostureBatterySummary, type TrendResult } from '@plateline/engine';
import { Button } from '@/components/ui/button';
import { Spark } from '@/components/Spark';
import { ArrowLeft, Camera, Plus, Trash2 } from 'lucide-react';
import { daysSincePostureCheck, POSTURE_INTERVAL_DAYS, updateProfile, type PostureRecord, type Profile } from '@/lib/profile';
import { deleteAllMirrorPhotos, deleteMirrorPhoto, getMirrorPhotoBlob } from '@/lib/postureMirror';
import { V3_NUMBERS, isV3, v3Series, v3Trend } from '@/lib/postureV3';
import { cn } from '@/lib/utils';

const isV2 = (c: PostureRecord) =>
  c.kind === 'battery_v2' ||
  c.ttwNaturalCm !== undefined ||
  c.ttwRetractedCm !== undefined ||
  c.owdCm !== undefined ||
  c.acromionFloorLeftCm !== undefined ||
  c.acromionFloorRightCm !== undefined ||
  c.wallAngelScore !== undefined ||
  c.plankSec !== undefined ||
  c.scapHoldSec !== undefined ||
  c.dnftSec !== undefined ||
  c.mirrorPhotoId !== undefined;

function useMirrorUrl(photoId?: string): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!photoId) { setUrl(null); return; }
    let cancelled = false;
    let obj: string | null = null;
    getMirrorPhotoBlob(photoId).then((b) => {
      if (cancelled || !b) return;
      obj = URL.createObjectURL(b);
      setUrl(obj);
    });
    return () => {
      cancelled = true;
      if (obj) URL.revokeObjectURL(obj);
    };
  }, [photoId]);
  return url;
}

function MirrorCompare({ first, latest }: { first?: PostureRecord; latest?: PostureRecord }) {
  const same = first && latest && first.mirrorPhotoId === latest.mirrorPhotoId;
  const firstUrl = useMirrorUrl(first?.mirrorPhotoId);
  const latestUrl = useMirrorUrl(same ? undefined : latest?.mirrorPhotoId);
  if (!first?.mirrorPhotoId) return null;
  return (
    <section className="mt-6" aria-label="Visual Mirror comparison">
      <h2 className="text-sm text-muted-foreground">Visual Mirror · on this phone only</h2>
      <div className={same ? 'mt-2' : 'mt-2 grid grid-cols-2 gap-3'}>
        <figure className="overflow-hidden rounded-lg border bg-black">
          {firstUrl && <img src={firstUrl} alt="First visual mirror snapshot" className="aspect-[3/4] w-full object-cover" />}
          <figcaption className="bg-background px-2.5 py-1.5 text-xs text-muted-foreground">
            {same ? 'Latest' : 'First'} · {new Date(first.date).toLocaleDateString()}
          </figcaption>
        </figure>
        {!same && latest && (
          <figure className="overflow-hidden rounded-lg border bg-black">
            {latestUrl && <img src={latestUrl} alt="Latest visual mirror snapshot" className="aspect-[3/4] w-full object-cover" />}
            <figcaption className="bg-background px-2.5 py-1.5 text-xs text-muted-foreground">
              Latest · {new Date(latest.date).toLocaleDateString()}
            </figcaption>
          </figure>
        )}
      </div>
    </section>
  );
}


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

export function PosturePage({ profile, onBack, onNewCheck }: { profile: Profile; onBack?: () => void; onNewCheck: () => void }) {
  const checks = profile.postureChecks;
  const hasV3 = useMemo(() => checks.some(isV3), [checks]);
  const v2Checks = useMemo(() => checks.filter((c) => !isV3(c) && isV2(c)), [checks]);
  const v2Summaries = useMemo(() => v2Checks.map((c) => ({ rec: c, sum: measurePostureBattery(c) })), [v2Checks]);
  const baseline = v2Summaries[0]?.sum;
  const latestEntry = v2Summaries.at(-1);
  const latest = latestEntry?.sum;

  const days = daysSincePostureCheck(profile);
  const due = days === null || days >= POSTURE_INTERVAL_DAYS;
  const [confirm, setConfirm] = useState<number | null>(null);
  const [scrub, setScrub] = useState<{ key: string; idx: number } | null>(null);

  const findings = useMemo(() => (latest ? postureFindings(latest) : []), [latest]);
  const deltas = useMemo(
    () => (baseline && latest && v2Summaries.length >= 2 ? comparePostureAssessments(baseline, latest) : []),
    [baseline, latest, v2Summaries.length],
  );

  const mirrorChecks = useMemo(() => checks.filter((c) => !!c.mirrorPhotoId), [checks]);
  const [confirmPhotos, setConfirmPhotos] = useState(false);
  const purgePhotos = async () => {
    await deleteAllMirrorPhotos();
    updateProfile((p) => ({ postureChecks: p.postureChecks.map(({ mirrorPhotoId: _drop, ...rest }) => rest) }));
    setConfirmPhotos(false);
  };
  const firstMirror = mirrorChecks[0];
  const latestMirror = mirrorChecks.at(-1);

  const remove = (idx: number) => {
    const rec = checks[idx];
    if (rec?.mirrorPhotoId) void deleteMirrorPhoto(rec.mirrorPhotoId);
    updateProfile((p) => ({ postureChecks: p.postureChecks.filter((_, i) => i !== idx) }));
    setConfirm(null);
  };

  const statRows: {
    key: string;
    label: string;
    value: string;
    unit: 'cm' | 's' | 'pts';
    series: number[];
    formatVal: (v: number) => string;
  }[] = useMemo(() => {
    if (!latest) return [];
    const pickSeries = (fn: (s: PostureBatterySummary) => number | undefined) =>
      v2Summaries.map((e) => fn(e.sum)).filter((v): v is number => typeof v === 'number');

    const rows: {
      key: string;
      label: string;
      value: string;
      unit: 'cm' | 's' | 'pts';
      series: number[];
      formatVal: (v: number) => string;
    }[] = [];

    if (latest.ttwNaturalCm !== undefined) {
      rows.push({
        key: 'ttwNaturalCm',
        label: 'Tragus-to-wall (relaxed)',
        value: `${latest.ttwNaturalCm.toFixed(1)} cm`,
        unit: 'cm',
        series: pickSeries((s) => s.ttwNaturalCm),
        formatVal: (v) => `${v.toFixed(1)} cm`,
      });
    }
    if (latest.ttwRetractedCm !== undefined) {
      rows.push({
        key: 'ttwRetractedCm',
        label: 'Tragus-to-wall (chin-tuck)',
        value: `${latest.ttwRetractedCm.toFixed(1)} cm`,
        unit: 'cm',
        series: pickSeries((s) => s.ttwRetractedCm),
        formatVal: (v) => `${v.toFixed(1)} cm`,
      });
    }
    if (latest.acromionMeanCm !== undefined) {
      rows.push({
        key: 'acromionMeanCm',
        label: 'Shoulder-to-floor (avg)',
        value: `${latest.acromionMeanCm.toFixed(1)} cm`,
        unit: 'cm',
        series: pickSeries((s) => s.acromionMeanCm),
        formatVal: (v) => `${v.toFixed(1)} cm`,
      });
    }
    if (latest.wallAngelScore !== undefined) {
      rows.push({
        key: 'wallAngelScore',
        label: 'Wall Angel mobility',
        value: `${latest.wallAngelScore}/3`,
        unit: 'pts',
        series: pickSeries((s) => s.wallAngelScore),
        formatVal: (v) => `${Math.round(v)}/3`,
      });
    }
    if (latest.plankSec !== undefined) {
      rows.push({
        key: 'plankSec',
        label: 'Posterior-tilt plank',
        value: `${latest.plankSec} s`,
        unit: 's',
        series: pickSeries((s) => s.plankSec),
        formatVal: (v) => `${Math.round(v)} s`,
      });
    }
    if (latest.scapHoldSec !== undefined) {
      rows.push({
        key: 'scapHoldSec',
        label: 'Scapular / Y hold',
        value: `${latest.scapHoldSec} s`,
        unit: 's',
        series: pickSeries((s) => s.scapHoldSec),
        formatVal: (v) => `${Math.round(v)} s`,
      });
    }
    if (latest.dnftSec !== undefined) {
      rows.push({
        key: 'dnftSec',
        label: 'Chin-tuck hold',
        value: `${latest.dnftSec} s`,
        unit: 's',
        series: pickSeries((s) => s.dnftSec),
        formatVal: (v) => `${Math.round(v)} s`,
      });
    }
    return rows;
  }, [latest, v2Summaries]);

  return (
    <div className="flex h-full flex-col">
      {onBack && (
        <div className="px-5 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <button onClick={onBack} className="-ml-2 flex items-center gap-1 p-2 text-sm text-muted-foreground"><ArrowLeft className="size-4" />Back</button>
        </div>
      )}
      <main className={`flex-1 overflow-y-auto px-5 pb-10 ${onBack ? '' : 'pt-[max(0.75rem,env(safe-area-inset-top))]'}`}>
        <div className="mt-1 flex items-baseline justify-between">
          <h1 className="text-2xl font-bold tracking-tight">Posture</h1>
          <Button size="sm" variant={due ? 'default' : 'outline'} onClick={onNewCheck}>
            <Plus className="mr-1 size-4" />New check
          </Button>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {days === null
            ? 'Track pelvis, neck and shoulders alone with your phone. Trends against yourself, not clinical angles.'
            : days >= POSTURE_INTERVAL_DAYS
              ? `Last check ${days} days ago · new 4-week retest due.`
              : `Last check ${days === 0 ? 'today' : `${days} day${days === 1 ? '' : 's'} ago`} · next check in ${POSTURE_INTERVAL_DAYS - days} day${POSTURE_INTERVAL_DAYS - days === 1 ? '' : 's'}.`}
        </p>

        {hasV3 && (
          <div className="mt-5 space-y-3">
            {V3_NUMBERS.map((n) => {
              const values = v3Series(checks, n.key);
              if (values.length === 0) return null;
              return <TrendCard key={n.key} n={n} values={values} trend={v3Trend(checks, n.key)} />;
            })}
            <p className="text-xs text-muted-foreground">This compares you with yourself under the same setup. It is not a diagnosis. A change only counts once it is bigger than your own measurement noise (the grey band).</p>
          </div>
        )}

        {hasV3 && <MirrorCompare first={firstMirror} latest={latestMirror} />}

        {mirrorChecks.length > 0 && (
          <section className="mt-6 rounded-lg border p-4 text-sm" aria-label="Saved photos">
            <p>{mirrorChecks.length} old progress photo{mirrorChecks.length === 1 ? ' is' : 's are'} stored on this phone. New checks never save photos.</p>
            {confirmPhotos ? (
              <div className="mt-2 flex items-center gap-3 text-xs">
                <button onClick={() => void purgePhotos()} className="font-medium text-destructive underline underline-offset-4">Delete all photos for good</button>
                <button onClick={() => setConfirmPhotos(false)} className="text-muted-foreground">Cancel</button>
              </div>
            ) : (
              <button onClick={() => setConfirmPhotos(true)} className="mt-2 text-xs underline underline-offset-4">Delete saved photos</button>
            )}
          </section>
        )}

        {!hasV3 && !latest && (
          <section className="mt-6 rounded-lg border p-5">
            <h2 className="text-lg font-semibold">Set your starting point</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              About 3 minutes, alone. Phone on your lower back for the pelvis, then a hands-free side scan for neck and shoulders. Repeated three times so one bad reading cannot fool you. No photos are saved.
            </p>
            <Button size="lg" className="mt-5 h-13 w-full text-base" onClick={onNewCheck}>
              <Plus className="mr-2 size-4" />Start posture check
            </Button>
          </section>
        )}

        {latest && (
          <details className="mt-7" open={!hasV3}>
            <summary className="cursor-pointer text-sm text-muted-foreground">Older checks: wall, floor and holds</summary>
          <>
            <section className="mt-3" aria-label="Latest posture battery">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm text-muted-foreground">Latest · {new Date(latestEntry!.rec.date).toLocaleDateString()}</h2>
                {v2Summaries.length >= 2 && <span className="text-xs text-muted-foreground">vs. baseline ({new Date(v2Summaries[0]!.rec.date).toLocaleDateString()})</span>}
              </div>
              <div className="mt-1 divide-y border-y">
                {statRows.map((row) => {
                  const delta = deltas.find((d) => d.key === row.key);
                  const activeIdx = scrub?.key === row.key ? scrub.idx : null;
                  const displayed = activeIdx !== null && row.series[activeIdx] !== undefined ? row.formatVal(row.series[activeIdx]!) : row.value;
                  return (
                    <div key={row.key} className="py-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <div className="text-sm">{row.label}</div>
                          {delta && (
                            <div className="text-xs text-muted-foreground">
                              {delta.delta > 0 ? `+${delta.delta}` : delta.delta} {delta.unit === 'pts' ? 'lvl' : delta.unit}{' '}
                              {delta.beyondNoise ? (delta.improved ? '· Real gain' : '· Shifted') : '· Within noise'}
                            </div>
                          )}
                        </div>
                        <span className="text-lg font-semibold tabular-nums">{displayed}</span>
                      </div>
                      {row.series.length >= 3 && (
                        <div className="mt-2">
                          <Spark
                            values={row.series}
                            onScrub={(i) => setScrub(i === null ? null : { key: row.key, idx: i })}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {!hasV3 && <MirrorCompare first={firstMirror} latest={latestMirror} />}

            {findings.length > 0 && (
              <section className="mt-6" aria-label="What it points to">
                <h2 className="text-sm text-muted-foreground">What this points to</h2>
                <div className="mt-2 space-y-2.5">
                  {findings.map((f) => (
                    <div key={f.area} className="rounded-lg border p-3.5">
                      <div className="flex items-center justify-between text-xs uppercase tracking-wider text-muted-foreground">
                        <span>{f.area}</span>
                        <span>{f.status === 'caution' ? 'Screen flag' : f.status === 'focus' ? 'Priority' : 'Steady'}</span>
                      </div>
                      <p className="mt-1 text-sm">{f.text}</p>
                      {f.actions.length > 0 && (
                        <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                          {f.actions.map((a) => <li key={a}>{a}</li>)}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
          </details>
        )}

        {checks.length > 0 && (
          <section className="mt-7" aria-label="Check history">
            <h2 className="text-sm text-muted-foreground">History ({checks.length})</h2>
            <div className="mt-1 divide-y border-y">
              {[...checks].reverse().map((c, revIdx) => {
                const idx = checks.length - 1 - revIdx;
                const v2 = isV2(c);
                const bits: string[] = [];
                if (isV3(c)) {
                  if (c.sacralDeg !== undefined) bits.push(`Pelvis ${c.sacralDeg.toFixed(1)}°`);
                  if (c.headFwdDeg !== undefined) bits.push(`Neck ${c.headFwdDeg.toFixed(1)}°`);
                  if (c.shoulderFwd !== undefined) bits.push(`Shoulders ${c.shoulderFwd.toFixed(2)}`);
                  if (c.noisy?.length) bits.push('some scattered');
                } else if (v2) {
                  if (c.ttwNaturalCm !== undefined) bits.push(`TTW ${c.ttwNaturalCm.toFixed(1)} cm`);
                  if (c.acromionFloorLeftCm !== undefined || c.acromionFloorRightCm !== undefined) {
                    const m = measurePostureBattery(c).acromionMeanCm;
                    if (m !== undefined) bits.push(`Sh ${m.toFixed(1)} cm`);
                  }
                  if (c.wallAngelScore !== undefined) bits.push(`Angel ${c.wallAngelScore}/3`);
                  if (c.plankSec !== undefined) bits.push(`Plank ${c.plankSec}s`);
                  if (c.scapHoldSec !== undefined) bits.push(`Scap ${c.scapHoldSec}s`);
                } else {
                  if (c.cva !== undefined) bits.push(`Legacy photo · ${c.cva.toFixed(0)}°`);
                }
                return (
                  <div key={`${c.date}-${idx}`} className="flex items-center justify-between gap-2 py-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-sm font-medium">
                        {new Date(c.date).toLocaleDateString()}
                        {c.mirrorPhotoId && <Camera className="size-3.5 text-muted-foreground" aria-label="Has mirror photo" />}
                      </div>
                      <div className="text-xs tabular-nums text-muted-foreground">
                        {bits.length > 0 ? bits.join(' · ') : 'Visual Mirror snapshot'}
                      </div>
                    </div>
                    {confirm === idx ? (
                      <div className="flex items-center gap-2 text-xs">
                        <button onClick={() => remove(idx)} className="font-medium text-destructive underline underline-offset-4">Delete</button>
                        <button onClick={() => setConfirm(null)} className="text-muted-foreground">Cancel</button>
                      </div>
                    ) : (
                      <button onClick={() => setConfirm(idx)} aria-label="Delete check" className="-mr-2 p-2 text-muted-foreground hover:text-foreground">
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

      </main>
    </div>
  );
}
