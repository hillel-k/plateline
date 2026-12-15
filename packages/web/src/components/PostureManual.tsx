import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Camera as CameraIcon, Check, Layers, Play, RotateCcw, Square, Timer, Volume2 } from 'lucide-react';
import {
  cardsToCm,
  comparePostureAssessments,
  measurePostureBattery,
  postureFindings,
  type PostureAssessmentInput,
  type WallAngelScore,
} from '@plateline/engine';
import { Button } from '@/components/ui/button';
import { getProfile, updateProfile, type PostureRecord } from '@/lib/profile';
import { haptic } from '@/lib/haptics';
import { soundCues } from '@/lib/sound';
import { canvasToMirrorBlob, getMirrorPhotoBlob, saveMirrorPhoto } from '@/lib/postureMirror';
import { cn } from '@/lib/utils';

type Step = 'measures' | 'timers' | 'mirror' | 'review';
type ShoulderUnit = 'cm' | 'cards';

const WALL_ANGEL_LEVELS: { score: WallAngelScore; title: string; desc: string }[] = [
  { score: 0, title: '0 · Head off wall', desc: 'Back of head cannot rest comfortably on the wall without tipping your chin up.' },
  { score: 1, title: '1 · Head touches', desc: 'Head touches the wall, but elbows stay in front of the wall.' },
  { score: 2, title: '2 · Elbows touch', desc: 'Head + elbows touch, but wrists lift off or your lower back arches overhead.' },
  { score: 3, title: '3 · Full slide', desc: 'Head, elbows, and wrists stay touching overhead while ribs and low back stay quiet.' },
];

const numVal = (s: string): number | undefined => {
  const n = Number(s.trim().replace(',', '.'));
  return s.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : undefined;
};

export function PostureManual({ onExit }: { onExit: () => void }) {
  const baselineV2 = useMemo(() => getProfile().postureChecks.find((c) => c.kind === 'battery_v2' || c.ttwNaturalCm !== undefined || c.plankSec !== undefined || c.wallAngelScore !== undefined), []);
  const latestMirrorId = useMemo(() => [...getProfile().postureChecks].reverse().find((c) => c.mirrorPhotoId)?.mirrorPhotoId, []);

  const [step, setStep] = useState<Step>('measures');

  // Step 1: Structural & Wall Angel state
  const [ttwNat, setTtwNat] = useState('');
  const [ttwRet, setTtwRet] = useState('');
  const [owd, setOwd] = useState('');
  const [shUnit, setShUnit] = useState<ShoulderUnit>('cm');
  const [shLeft, setShLeft] = useState('');
  const [shRight, setShRight] = useState('');
  const [wallAngel, setWallAngel] = useState<WallAngelScore | undefined>(undefined);

  // Step 2: Endurance holds (seconds)
  const [plankSec, setPlankSec] = useState<number | undefined>(undefined);
  const [scapHoldSec, setScapHoldSec] = useState<number | undefined>(undefined);
  const [dnftSec, setDnftSec] = useState<number | undefined>(undefined);

  // Step 3: Optional visual mirror snapshot
  const [cameraOpen, setCameraOpen] = useState(false);
  const [mirrorBlob, setMirrorBlob] = useState<Blob | null>(null);
  const [mirrorFacing, setMirrorFacing] = useState<1 | -1>(1);
  const mirrorUrl = useMemo(() => (mirrorBlob ? URL.createObjectURL(mirrorBlob) : null), [mirrorBlob]);
  useEffect(() => () => { if (mirrorUrl) URL.revokeObjectURL(mirrorUrl); }, [mirrorUrl]);

  const toShCm = (raw: string): number | undefined => {
    const v = numVal(raw);
    if (v === undefined) return undefined;
    return shUnit === 'cards' ? cardsToCm(v) : v;
  };

  const input: PostureAssessmentInput = useMemo(() => ({
    ttwNaturalCm: numVal(ttwNat),
    ttwRetractedCm: numVal(ttwRet),
    owdCm: numVal(owd),
    acromionFloorLeftCm: toShCm(shLeft),
    acromionFloorRightCm: toShCm(shRight),
    wallAngelScore: wallAngel,
    plankSec,
    scapHoldSec,
    dnftSec,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [ttwNat, ttwRet, owd, shLeft, shRight, shUnit, wallAngel, plankSec, scapHoldSec, dnftSec]);

  const summary = useMemo(() => measurePostureBattery(input), [input]);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving || (summary.completedCount === 0 && !mirrorBlob)) return;
    setSaving(true);
    try {
      let mirrorPhotoId: string | undefined;
      if (mirrorBlob) {
        mirrorPhotoId = await saveMirrorPhoto(mirrorBlob, mirrorFacing);
      }
      const rec: PostureRecord = {
        date: new Date().toISOString(),
        kind: 'battery_v2',
        ttwNaturalCm: summary.ttwNaturalCm,
        ttwRetractedCm: summary.ttwRetractedCm,
        owdCm: summary.owdCm,
        acromionFloorLeftCm: summary.acromionFloorLeftCm,
        acromionFloorRightCm: summary.acromionFloorRightCm,
        wallAngelScore: summary.wallAngelScore,
        plankSec: summary.plankSec,
        scapHoldSec: summary.scapHoldSec,
        dnftSec: summary.dnftSec,
        mirrorPhotoId,
      };
      updateProfile((pr) => ({ postureChecks: [...pr.postureChecks, rec] }));
      haptic(40);
      soundCues.shutter();
      onExit();
    } finally {
      setSaving(false);
    }
  };

  if (cameraOpen) {
    return (
      <VisualMirrorCamera
        baselinePhotoId={baselineV2?.mirrorPhotoId ?? latestMirrorId}
        facing={mirrorFacing}
        setFacing={setMirrorFacing}
        onBack={() => setCameraOpen(false)}
        onCapture={(blob) => {
          setMirrorBlob(blob);
          setCameraOpen(false);
          setStep('review');
        }}
      />
    );
  }

  const steps: { id: Step; label: string }[] = [
    { id: 'measures', label: '1 · Wall & Floor' },
    { id: 'timers', label: '2 · Holds' },
    { id: 'mirror', label: '3 · Mirror' },
    { id: 'review', label: '4 · Save' },
  ];

  const backAction = () => {
    if (step === 'measures') onExit();
    else if (step === 'timers') setStep('measures');
    else if (step === 'mirror') setStep('timers');
    else setStep('mirror');
  };

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-5 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between">
          <button onClick={backAction} className="-ml-2 flex items-center gap-1 p-2 text-sm text-muted-foreground">
            <ArrowLeft className="size-4" />{step === 'measures' ? 'Cancel' : 'Back'}
          </button>
          <span className="text-sm font-medium">Posture check</span>
          <span className="w-14 text-right text-xs tabular-nums text-muted-foreground">
            {summary.completedCount}/6 logged
          </span>
        </div>
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {steps.map((st) => (
            <button
              key={st.id}
              onClick={() => setStep(st.id)}
              className={cn(
                'rounded-md py-1.5 text-center text-xs font-medium transition-colors',
                step === st.id ? 'bg-foreground text-background' : 'bg-muted/60 text-muted-foreground',
              )}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      <main className="flex-1 overflow-y-auto px-5 py-5">
        {step === 'measures' && (
          <div className="space-y-6">
            <p className="text-sm text-muted-foreground">
              Real cm and mobility milestones beat noisy photo angles. Skip anything you don&apos;t have a prop for today.
            </p>

            {/* 1. Tragus-to-Wall + OWD */}
            <section className="space-y-3 rounded-lg border p-4">
              <div>
                <h2 className="text-base font-semibold">Head &amp; upper back vs. wall</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Stand with heels, glutes, and shoulder blades touching a wall, eyes level. Hold a flat book or box against the wall just below your ear tragus, step away, and measure cm.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs text-muted-foreground">Tragus-to-wall relaxed (cm)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="e.g. 14.0"
                    value={ttwNat}
                    onChange={(e) => setTtwNat(e.target.value)}
                    className="mt-1 h-11 w-full rounded-md border bg-background px-3 text-base tabular-nums outline-none focus:ring-2 focus:ring-ring"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-muted-foreground">Gentle chin-tuck (cm)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="e.g. 11.0"
                    value={ttwRet}
                    onChange={(e) => setTtwRet(e.target.value)}
                    className="mt-1 h-11 w-full rounded-md border bg-background px-3 text-base tabular-nums outline-none focus:ring-2 focus:ring-ring"
                  />
                </label>
              </div>
              {summary.ttwHabitGapCm !== undefined && (
                <p className="text-xs text-muted-foreground">
                  Active retraction gap: <strong className="text-foreground tabular-nums">{summary.ttwHabitGapCm > 0 ? `−${summary.ttwHabitGapCm.toFixed(1)}` : summary.ttwHabitGapCm.toFixed(1)} cm</strong>
                </p>
              )}
              <label className="block">
                <span className="text-xs text-muted-foreground">Back-of-head gap to wall (cm, 0 if touching)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  value={owd}
                  onChange={(e) => setOwd(e.target.value)}
                  className="mt-1 h-11 w-full rounded-md border bg-background px-3 text-base tabular-nums outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
            </section>

            {/* 2. Supine Acromion-to-Floor */}
            <section className="space-y-3 rounded-lg border p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">Rounded shoulders (on floor)</h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Lie flat on your back with knees bent and palms up. Slide a ruler or stacked playing cards under the back edge of each shoulder tip.
                  </p>
                </div>
                <div className="flex shrink-0 rounded-md border p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setShUnit('cm')}
                    className={cn('rounded px-2 py-1', shUnit === 'cm' && 'bg-foreground text-background')}
                  >
                    cm
                  </button>
                  <button
                    type="button"
                    onClick={() => setShUnit('cards')}
                    className={cn('rounded px-2 py-1', shUnit === 'cards' && 'bg-foreground text-background')}
                  >
                    Cards
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs text-muted-foreground">Left shoulder ({shUnit})</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={shUnit === 'cards' ? 'e.g. 90' : 'e.g. 2.9'}
                    value={shLeft}
                    onChange={(e) => setShLeft(e.target.value)}
                    className="mt-1 h-11 w-full rounded-md border bg-background px-3 text-base tabular-nums outline-none focus:ring-2 focus:ring-ring"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-muted-foreground">Right shoulder ({shUnit})</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={shUnit === 'cards' ? 'e.g. 85' : 'e.g. 2.7'}
                    value={shRight}
                    onChange={(e) => setShRight(e.target.value)}
                    className="mt-1 h-11 w-full rounded-md border bg-background px-3 text-base tabular-nums outline-none focus:ring-2 focus:ring-ring"
                  />
                </label>
              </div>
              {shUnit === 'cards' && summary.acromionMeanCm !== undefined && (
                <p className="text-xs text-muted-foreground">
                  Converted average (~0.32 mm/card): <strong className="text-foreground tabular-nums">{summary.acromionMeanCm.toFixed(1)} cm</strong>
                </p>
              )}
            </section>

            {/* 3. Wall Angel Contact Score */}
            <section className="space-y-3 rounded-lg border p-4">
              <div>
                <h2 className="text-base font-semibold">Wall Angel mobility &amp; rib control (0–3)</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Zero props. Stand with heels a step forward, glutes and upper back on the wall, and slide arms overhead without arching your lower back.
                </p>
              </div>
              <div className="space-y-2">
                {WALL_ANGEL_LEVELS.map((lvl) => {
                  const selected = wallAngel === lvl.score;
                  return (
                    <button
                      key={lvl.score}
                      type="button"
                      onClick={() => { haptic(10); setWallAngel(selected ? undefined : lvl.score); }}
                      className={cn(
                        'w-full rounded-lg border p-3 text-left transition-colors',
                        selected ? 'border-foreground bg-foreground/5' : 'hover:bg-muted/40',
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold">{lvl.title}</span>
                        {selected && <Check className="size-4" />}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{lvl.desc}</p>
                    </button>
                  );
                })}
              </div>
            </section>

            <Button size="lg" className="h-14 w-full text-base" onClick={() => setStep('timers')}>
              Next · Endurance holds
            </Button>
          </div>
        )}

        {step === 'timers' && (
          <div className="space-y-5">
            <div className="flex items-start gap-2 rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
              <Volume2 className="mt-0.5 size-4 shrink-0" />
              <span>Zero props. Press Start for a 3-second audio countdown so you can get into position hands-free. Chimes mark every 15s and 30s.</span>
            </div>

            <HoldTimerCard
              title="Posterior-tilt plank (APT & core)"
              cue="Tuck tailbone under, squeeze glutes, ribs down. Stop the second hips sag or lower back arches."
              seconds={plankSec}
              onChange={setPlankSec}
            />

            <HoldTimerCard
              title="Prone Y / wall scapular hold (Kyphosis)"
              cue="Lie face-down lifting arms in a thumbs-up Y (or hold 90°/90° forearms against wall). Stop when upper traps shrug or shoulders drop."
              seconds={scapHoldSec}
              onChange={setScapHoldSec}
            />

            <HoldTimerCard
              title="Supine chin-tuck hold (Neck · optional)"
              cue="On your back with knees bent: tuck chin gently and lift head ~2.5 cm off the floor. Stop when your chin pokes forward or head touches."
              seconds={dnftSec}
              onChange={setDnftSec}
            />

            <div className="flex gap-3 pt-1">
              <Button size="lg" variant="outline" className="h-14 flex-1 text-base" onClick={() => setStep('review')}>
                Skip photo
              </Button>
              <Button size="lg" className="h-14 flex-1 text-base" onClick={() => setStep('mirror')}>
                Next · Visual Mirror
              </Button>
            </div>
          </div>
        )}

        {step === 'mirror' && (
          <div className="space-y-5">
            <section className="rounded-lg border p-4">
              <h2 className="text-base font-semibold">Optional Visual Mirror photo</h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Saves one level-locked side photo privately on this phone (IndexedDB) so you can compare Day 1 vs. Month 3 visually side-by-side.
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                No AI landmarks, no fake angles, and photos never leave your device.
              </p>

              {mirrorUrl ? (
                <div className="mt-4 space-y-3">
                  <div className="overflow-hidden rounded-lg border bg-black">
                    <img src={mirrorUrl} alt="Visual mirror preview" className="mx-auto aspect-[3/4] max-h-72 object-contain" />
                  </div>
                  <div className="flex gap-3">
                    <Button variant="outline" className="h-12 flex-1" onClick={() => setCameraOpen(true)}>
                      <RotateCcw className="mr-2 size-4" />Retake
                    </Button>
                    <Button variant="outline" className="h-12 flex-1" onClick={() => setMirrorBlob(null)}>
                      Remove photo
                    </Button>
                  </div>
                </div>
              ) : (
                <Button size="lg" className="mt-4 h-14 w-full text-base" onClick={() => setCameraOpen(true)}>
                  <CameraIcon className="mr-2 size-5" />Take level-locked photo
                </Button>
              )}
            </section>

            <Button size="lg" variant={mirrorUrl ? 'default' : 'outline'} className="h-14 w-full text-base" onClick={() => setStep('review')}>
              {mirrorUrl ? 'Review & save check' : 'Skip photo & review'}
            </Button>
          </div>
        )}

        {step === 'review' && (
          <ReviewStep
            summary={summary}
            baseline={baselineV2}
            mirrorUrl={mirrorUrl}
            saving={saving}
            onSave={save}
            onEdit={() => setStep('measures')}
          />
        )}
      </main>
    </div>
  );
}

function HoldTimerCard({
  title,
  cue,
  seconds,
  onChange,
}: {
  title: string;
  cue: string;
  seconds: number | undefined;
  onChange: (sec: number | undefined) => void;
}) {
  const [phase, setPhase] = useState<'idle' | 'prep' | 'running'>('idle');
  const [prepLeft, setPrepLeft] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const startedAtRef = useRef(0);
  const lastCueRef = useRef(0);

  useEffect(() => {
    if (phase === 'idle') return;
    if (phase === 'prep') {
      const id = window.setInterval(() => {
        setPrepLeft((p) => {
          if (p <= 1) {
            window.clearInterval(id);
            startedAtRef.current = performance.now();
            lastCueRef.current = 0;
            setElapsed(0);
            setPhase('running');
            soundCues.milestone();
            haptic(50);
            return 0;
          }
          soundCues.tick();
          return p - 1;
        });
      }, 1000);
      return () => window.clearInterval(id);
    }
    const id = window.setInterval(() => {
      const s = Math.floor((performance.now() - startedAtRef.current) / 1000);
      setElapsed(s);
      if (s > 0 && s !== lastCueRef.current) {
        if (s % 30 === 0) {
          soundCues.milestone();
          haptic(35);
          lastCueRef.current = s;
        } else if (s % 15 === 0) {
          soundCues.tick();
          lastCueRef.current = s;
        }
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [phase]);

  const startPrep = () => {
    soundCues.unlock();
    soundCues.tick();
    haptic(15);
    setPrepLeft(3);
    setPhase('prep');
  };

  const stop = () => {
    const finalSec = phase === 'running' ? Math.max(1, Math.round((performance.now() - startedAtRef.current) / 1000)) : seconds;
    setPhase('idle');
    if (finalSec !== undefined) {
      onChange(finalSec);
      haptic(40);
      soundCues.shutter();
    }
  };

  return (
    <section className="space-y-3 rounded-lg border p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{cue}</p>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold tabular-nums">
            {phase === 'prep' ? `-${prepLeft}` : phase === 'running' ? `${elapsed}s` : seconds !== undefined ? `${seconds}s` : '—'}
          </div>
          {phase !== 'idle' && (
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
              {phase === 'prep' ? 'Get ready' : 'Holding'}
            </div>
          )}
        </div>
      </div>

      {phase === 'idle' ? (
        <div className="flex items-center gap-2">
          <Button type="button" className="h-12 flex-1" onClick={startPrep}>
            <Play className="mr-2 size-4" />{seconds !== undefined ? 'Retake hold (3s prep)' : 'Start hold (3s prep)'}
          </Button>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={600}
            placeholder="s"
            aria-label={`${title} seconds`}
            value={seconds ?? ''}
            onChange={(e) => {
              const raw = e.target.value.trim();
              if (raw === '') onChange(undefined);
              else {
                const n = Math.round(Number(raw));
                if (Number.isFinite(n) && n >= 0) onChange(n);
              }
            }}
            className="h-12 w-20 rounded-md border bg-background px-2 text-center text-base tabular-nums outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
      ) : (
        <Button type="button" size="lg" variant="destructive" className="h-12 w-full text-base" onClick={stop}>
          <Square className="mr-2 size-4" />{phase === 'prep' ? 'Cancel prep' : 'Stop & save time'}
        </Button>
      )}
    </section>
  );
}

function VisualMirrorCamera({
  baselinePhotoId,
  facing,
  setFacing,
  onBack,
  onCapture,
}: {
  baselinePhotoId?: string;
  facing: 1 | -1;
  setFacing: (f: 1 | -1) => void;
  onBack: () => void;
  onCapture: (b: Blob) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [rollDeg, setRollDeg] = useState(0);
  const [pitchDeg, setPitchDeg] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [ghostOn, setGhostOn] = useState(true);
  const [ghostUrl, setGhostUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!baselinePhotoId) return;
    let cancelled = false;
    let objUrl: string | null = null;
    getMirrorPhotoBlob(baselinePhotoId).then((blob) => {
      if (cancelled || !blob) return;
      objUrl = URL.createObjectURL(blob);
      setGhostUrl(objUrl);
    });
    return () => {
      cancelled = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [baselinePhotoId]);

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | undefined;
    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: 'user',
          aspectRatio: { ideal: 3 / 4 },
          width: { ideal: 1200 },
          height: { ideal: 1600 },
        },
        audio: false,
      })
      .then((s) => {
        if (cancelled) { s.getTracks().forEach((t) => t.stop()); return; }
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          videoRef.current.play().catch(() => {});
        }
      })
      .catch(() => setErr('Camera permission blocked. You can still skip the photo and save your measurements.'));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    const onOri = (e: DeviceOrientationEvent) => {
      const g = e.gamma ?? 0;
      const b = e.beta ?? 90;
      setRollDeg(Math.max(-35, Math.min(35, Math.round(g))));
      setPitchDeg(Math.max(-35, Math.min(35, Math.round(90 - Math.max(45, Math.min(135, b))))));
    };
    window.addEventListener('deviceorientation', onOri);
    return () => window.removeEventListener('deviceorientation', onOri);
  }, []);

  const snap = useCallback(async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth || !v.videoHeight) return;
    const vw = v.videoWidth;
    const vh = v.videoHeight;
    let sx = 0, sy = 0, sw = vw, sh = vh;
    if (vw / vh > 3 / 4 + 0.02) {
      sw = Math.round((vh * 3) / 4);
      sx = Math.round((vw - sw) / 2);
    } else if (vw / vh < 3 / 4 - 0.02) {
      sh = Math.round((vw * 4) / 3);
      sy = Math.round((vh - sh) / 2);
    }
    const maxH = 960;
    const scale = Math.min(1, maxH / sh);
    const c = document.createElement('canvas');
    c.width = Math.round(sw * scale);
    c.height = Math.round(sh * scale);
    const ctx = c.getContext('2d')!;
    // Un-mirror selfie so left/right match how others see you consistently
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const blob = await canvasToMirrorBlob(c);
    haptic(100);
    soundCues.shutter();
    onCapture(blob);
  }, [onCapture]);

  useEffect(() => {
    if (count === null) return;
    if (count === 0) {
      setCount(null);
      void snap();
      return;
    }
    soundCues.tick();
    const id = window.setTimeout(() => setCount((c) => (c === null ? null : c - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [count, snap]);

  const rollOk = Math.abs(rollDeg) <= 4;
  const pitchOk = Math.abs(pitchDeg) <= 18;
  const levelOk = rollOk && pitchOk;

  return (
    <div className="flex h-full flex-col bg-black text-white">
      <div className="flex items-center justify-between px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button onClick={onBack} className="-ml-2 p-2 text-sm text-white/80">Back</button>
        <div className="flex items-center gap-2 text-xs tabular-nums">
          <span className={cn('rounded-full px-2.5 py-1', levelOk ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-200')}>
            {levelOk ? 'Level OK' : !rollOk ? `Tilt ${rollDeg}°` : `Lean ${pitchDeg}°`}
          </span>
          {ghostUrl && (
            <button
              type="button"
              onClick={() => setGhostOn((v) => !v)}
              className={cn('flex items-center gap-1 rounded-full px-2.5 py-1', ghostOn ? 'bg-white text-black' : 'bg-white/15 text-white')}
            >
              <Layers className="size-3" />Ghost
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setFacing(facing === 1 ? -1 : 1)}
          className="rounded-full bg-white/15 px-3 py-1 text-xs"
        >
          Facing {facing === 1 ? 'right' : 'left'}
        </button>
      </div>

      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-3">
        <div className="relative aspect-[3/4] max-h-full w-full max-w-md overflow-hidden rounded-xl border border-white/15 bg-neutral-950">
          <video ref={videoRef} playsInline muted className="size-full scale-x-[-1] object-cover" />
          {ghostUrl && ghostOn && (
            <img src={ghostUrl} alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full scale-x-[-1] object-cover opacity-30" />
          )}
          {/* Simple vertical plumb line + shoulder grid for consistent visual framing */}
          <svg viewBox="0 0 75 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full">
            <line x1="37.5" y1="8" x2="37.5" y2="92" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" strokeDasharray="1.5 1.5" />
            <line x1="12" y1="22" x2="63" y2="22" stroke="rgba(255,255,255,0.2)" strokeWidth="0.4" />
            <line x1="12" y1="78" x2="63" y2="78" stroke="rgba(255,255,255,0.2)" strokeWidth="0.4" />
          </svg>
          {count !== null && count > 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
              <span className="text-7xl font-bold tabular-nums drop-shadow-lg">{count}</span>
            </div>
          )}
          {err && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/80 p-6 text-center text-sm text-white/90">
              {err}
            </div>
          )}
        </div>
      </div>

      <div className="flex gap-3 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2">
        <Button
          size="lg"
          variant="outline"
          className="h-14 flex-1 border-white/25 bg-transparent text-white hover:bg-white/10"
          disabled={!!err || count !== null}
          onClick={() => { soundCues.unlock(); setCount(3); }}
        >
          <Timer className="mr-2 size-4" />3s timer
        </Button>
        <Button
          size="lg"
          className="h-14 flex-1 bg-white text-black hover:bg-white/90"
          disabled={!!err || count !== null}
          onClick={() => { soundCues.unlock(); void snap(); }}
        >
          <CameraIcon className="mr-2 size-4" />Snap now
        </Button>
      </div>
    </div>
  );
}

function ReviewStep({
  summary,
  baseline,
  mirrorUrl,
  saving,
  onSave,
  onEdit,
}: {
  summary: ReturnType<typeof measurePostureBattery>;
  baseline?: PostureRecord;
  mirrorUrl: string | null;
  saving: boolean;
  onSave: () => void;
  onEdit: () => void;
}) {
  const baseSummary = useMemo(() => (baseline ? measurePostureBattery(baseline) : null), [baseline]);
  const deltas = useMemo(
    () => (baseSummary && baseSummary.completedCount > 0 ? comparePostureAssessments(baseSummary, summary) : []),
    [baseSummary, summary],
  );
  const findings = useMemo(() => postureFindings(summary), [summary]);

  const rows: { label: string; value: string; delta?: (typeof deltas)[number] }[] = [];
  if (summary.ttwNaturalCm !== undefined) rows.push({ label: 'Tragus-to-wall (relaxed)', value: `${summary.ttwNaturalCm.toFixed(1)} cm`, delta: deltas.find((d) => d.key === 'ttwNaturalCm') });
  if (summary.ttwRetractedCm !== undefined) rows.push({ label: 'Tragus-to-wall (tucked)', value: `${summary.ttwRetractedCm.toFixed(1)} cm`, delta: deltas.find((d) => d.key === 'ttwRetractedCm') });
  if (summary.owdCm !== undefined) rows.push({ label: 'Occiput-to-wall gap', value: `${summary.owdCm.toFixed(1)} cm`, delta: deltas.find((d) => d.key === 'owdCm') });
  if (summary.acromionMeanCm !== undefined) rows.push({ label: 'Shoulder-to-floor (avg)', value: `${summary.acromionMeanCm.toFixed(1)} cm`, delta: deltas.find((d) => d.key === 'acromionMeanCm') });
  if (summary.wallAngelScore !== undefined) rows.push({ label: 'Wall Angel level', value: `${summary.wallAngelScore}/3`, delta: deltas.find((d) => d.key === 'wallAngelScore') });
  if (summary.plankSec !== undefined) rows.push({ label: 'Plank hold', value: `${summary.plankSec} s`, delta: deltas.find((d) => d.key === 'plankSec') });
  if (summary.scapHoldSec !== undefined) rows.push({ label: 'Scapular / Y hold', value: `${summary.scapHoldSec} s`, delta: deltas.find((d) => d.key === 'scapHoldSec') });
  if (summary.dnftSec !== undefined) rows.push({ label: 'Chin-tuck hold', value: `${summary.dnftSec} s`, delta: deltas.find((d) => d.key === 'dnftSec') });

  return (
    <div className="space-y-5">
      {rows.length === 0 && !mirrorUrl ? (
        <div className="rounded-lg border p-4 text-sm text-muted-foreground">
          Enter at least one wall/floor measure, hold time, or Visual Mirror photo before saving.
          <Button variant="link" className="mt-2 block px-0" onClick={onEdit}>Go back to measurements</Button>
        </div>
      ) : (
        <>
          {rows.length > 0 && (
            <section className="divide-y rounded-lg border px-4">
              {rows.map((r) => (
                <div key={r.label} className="flex items-baseline justify-between gap-2 py-3">
                  <div>
                    <div className="text-sm">{r.label}</div>
                    {r.delta && (
                      <div className="text-xs text-muted-foreground">
                        vs baseline: {r.delta.delta > 0 ? `+${r.delta.delta}` : r.delta.delta} {r.delta.unit === 'pts' ? 'lvl' : r.delta.unit}{' '}
                        {r.delta.beyondNoise ? (r.delta.improved ? '· Real improvement' : '· Noticeable shift') : '· Within normal noise'}
                      </div>
                    )}
                  </div>
                  <span className="text-lg font-semibold tabular-nums">{r.value}</span>
                </div>
              ))}
            </section>
          )}

          {summary.warnings.length > 0 && (
            <section className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
              {summary.warnings.map((w, i) => <p key={i}>{w}</p>)}
            </section>
          )}

          {mirrorUrl && (
            <section className="overflow-hidden rounded-lg border bg-black">
              <img src={mirrorUrl} alt="Visual mirror snapshot" className="mx-auto aspect-[3/4] max-h-64 object-contain" />
            </section>
          )}

          {findings.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-medium text-muted-foreground">What this points to</h2>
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
            </section>
          )}

          <Button size="lg" className="h-14 w-full text-base" disabled={saving} onClick={onSave}>
            {saving ? 'Saving…' : 'Save posture check'}
          </Button>
        </>
      )}
    </div>
  );
}
