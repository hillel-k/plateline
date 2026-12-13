import { useEffect, useMemo, useState } from 'react';
import { comparePostureAssessments, measurePostureBattery, postureFindings, type PostureBatterySummary } from '@plateline/engine';
import { Button } from '@/components/ui/button';
import { Spark } from '@/components/Spark';
import { ArrowLeft, Camera, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { daysSincePostureCheck, POSTURE_INTERVAL_DAYS, updateProfile, type PostureRecord, type Profile } from '@/lib/profile';
import { deleteMirrorPhoto, getMirrorPhotoBlob } from '@/lib/postureMirror';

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

export function PosturePage({ profile, onBack, onNewCheck }: { profile: Profile; onBack?: () => void; onNewCheck: () => void }) {
  const checks = profile.postureChecks;
  const v2Checks = useMemo(() => checks.filter(isV2), [checks]);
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
            ? 'Measures wall/floor distances (cm), Wall Angel control (0–3), and hold endurance (s) — no noisy camera angles.'
            : days >= POSTURE_INTERVAL_DAYS
              ? `Last check ${days} days ago · new 4-week retest due.`
              : `Last check ${days === 0 ? 'today' : `${days} day${days === 1 ? '' : 's'} ago`} · next check in ${POSTURE_INTERVAL_DAYS - days} day${POSTURE_INTERVAL_DAYS - days === 1 ? '' : 's'}.`}
        </p>

        {!latest ? (
          <section className="mt-6 rounded-lg border p-5">
            <h2 className="text-lg font-semibold">Set your starting point</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Takes 2–4 minutes at home using a wall, an optional ruler or playing cards, and built-in audio endurance timers. You can also save an optional side-by-side Visual Mirror photo locally on your phone.
            </p>
            <div className="mt-4 space-y-2 border-t pt-3 text-sm text-muted-foreground">
              <div><strong className="text-foreground">Forward head:</strong> Tragus-to-wall &amp; occiput-to-wall (cm)</div>
              <div><strong className="text-foreground">Rounded shoulders:</strong> Supine shoulder-to-floor (cm / cards)</div>
              <div><strong className="text-foreground">Kyphosis &amp; core:</strong> Wall Angel (0–3), Plank &amp; Prone Y hold (s)</div>
            </div>
            <Button size="lg" className="mt-5 h-13 w-full text-base" onClick={onNewCheck}>
              <Plus className="mr-2 size-4" />Start posture check
            </Button>
          </section>
        ) : (
          <>
            <section className="mt-6" aria-label="Latest posture battery">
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

            <MirrorCompare first={firstMirror} latest={latestMirror} />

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
        )}

        {checks.length > 0 && (
          <section className="mt-7" aria-label="Check history">
            <h2 className="text-sm text-muted-foreground">History ({checks.length})</h2>
            <div className="mt-1 divide-y border-y">
              {[...checks].reverse().map((c, revIdx) => {
                const idx = checks.length - 1 - revIdx;
                const v2 = isV2(c);
                const bits: string[] = [];
                if (v2) {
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

        <button onClick={onNewCheck} className="mt-6 flex w-full items-center justify-between rounded-lg border p-4 text-left active:bg-muted/50">
          <div>
            <div className="text-sm font-medium">Track what training improves</div>
            <div className="text-xs text-muted-foreground">MDC-gated against clinical noise so small shifts aren&apos;t mistaken for setbacks</div>
          </div>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </main>
    </div>
  );
}
