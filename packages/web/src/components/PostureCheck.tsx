import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { comparePosture, measurePosture, postureFindings, type Pt } from '@plateline/engine';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { haptic } from '@/lib/haptics';
import { getProfile, updateProfile, type PostureRecord } from '@/lib/profile';
import {
  evaluateFraming,
  getPoseLandmarker,
  landmarksToPostureGuess,
  OneEuro2D,
  soundCues,
  warmupPoseLandmarker,
  type FramingStatus,
  type PoseGuess,
} from '@/lib/posturePose';

type Step = 'intro' | 'camera' | 'mark' | 'result';
const STEPS = [
  { key: 'elbow', short: 'Elbow', label: 'Elbow tip', color: '#f59e0b', help: 'Bony tip at the back of your elbow (arm hanging straight down).' },
  { key: 'wrist', short: 'Wrist', color: '#eab308', label: 'Wrist bone', help: 'Bony bump on the outside of your wrist.' },
  { key: 'tragus', short: 'Ear', color: '#38bdf8', label: 'Ear', help: 'Small flap right in front of your ear opening.' },
  { key: 'c7', short: 'Neck', color: '#a78bfa', label: 'Base of neck', help: 'Bony bump at the back where your neck meets your upper back.' },
  { key: 'acromion', short: 'Shoulder', color: '#34d399', label: 'Shoulder tip', help: 'Bony point at the top outer edge of your shoulder.' },
  { key: 'hip', short: 'Hip', color: '#fb7185', label: 'Hip', help: 'Side of your hip, straight down from your waist.' },
] as const;
type Key = (typeof STEPS)[number]['key'];
const STEP_BY_KEY = Object.fromEntries(STEPS.map((s) => [s.key, s])) as Record<Key, (typeof STEPS)[number]>;
const PREVIEW_POS: Record<Key, [number, number]> = {
  tragus: [38, 21],
  c7: [32, 33],
  acromion: [38, 39],
  elbow: [36, 58],
  wrist: [36, 77],
  hip: [38, 82],
};
const MAX_SIDE = 1600;

async function toCanvas(blob: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c;
}
const wipe = (c: HTMLCanvasElement | null) => { if (c) { c.width = 0; c.height = 0; } };

export function PostureCheck({ onExit }: { onExit: () => void }) {
  const [step, setStep] = useState<Step>('intro');
  const [err, setErr] = useState<string | null>(null);
  const photo = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(false);
  const [pts, setPts] = useState<Partial<Record<Key, Pt>>>({});
  const lastRec = useMemo(() => getProfile().postureChecks.at(-1), []);
  const [facing, setFacing] = useState<1 | -1>(lastRec?.facing ?? 1);
  const [tiltDeg, setTiltDeg] = useState(0);
  const [pitchDeg, setPitchDeg] = useState(0);
  const [autoPlaced, setAutoPlaced] = useState(false);
  const [frame, setFrame] = useState<PostureRecord['frame']>(undefined);
  const [result, setResult] = useState<ReturnType<typeof measurePosture> | null>(null);

  useEffect(() => { warmupPoseLandmarker(); return () => wipe(photo.current); }, []);

  const load = useCallback(async (blob: Blob, roll = 0, pitch = 0, guess?: PoseGuess | null) => {
    try {
      wipe(photo.current);
      const c = await toCanvas(blob);
      photo.current = c;
      let resolved = guess ?? null;
      if (!resolved) {
        try {
          const lm = await getPoseLandmarker('IMAGE');
          const res = lm.detect(c);
          if (res.landmarks[0]) {
            resolved = landmarksToPostureGuess([res.landmarks[0]], c.width, c.height, false);
          }
        } catch { /* fallback to manual placement */ }
      }
      if (resolved) {
        setPts(resolved.pts);
        setFacing(resolved.facing);
        setAutoPlaced(true);
      } else {
        setPts({});
        setAutoPlaced(false);
      }
      setTiltDeg(roll);
      setPitchDeg(pitch);
      setReady(true); setErr(null); setStep('mark');
    } catch { setErr('That photo could not be opened.'); }
  }, []);

  const measure = () => {
    const p = pts;
    if (!STEPS.every((s) => p[s.key])) return;
    const m = measurePosture({
      elbow: p.elbow!,
      wrist: p.wrist!,
      tiltDeg,
      pitchDeg,
      facing,
      tragus: p.tragus!,
      c7: p.c7!,
      acromion: p.acromion!,
      hip: p.hip!,
    });
    const W = photo.current!.width, H = photo.current!.height;
    setFrame(Object.fromEntries(STEPS.map((st) => [st.key, { x: Math.round((p[st.key]!.x / W) * 1000) / 1000, y: Math.round((p[st.key]!.y / H) * 1000) / 1000 }])) as PostureRecord['frame']);
    setResult(m);
    wipe(photo.current); photo.current = null; setReady(false); // the image is gone once measured
    if (!Number.isNaN(m.cva)) haptic(40);
    setStep('result');
  };

  const save = () => {
    if (!result) return;
    haptic(40);
    updateProfile((pr) => ({
      postureChecks: [...pr.postureChecks, {
        date: new Date().toISOString(),
        cva: result.cva,
        headOverShoulderCm: result.headOverShoulderCm,
        shoulderOverHipCm: result.shoulderOverHipCm,
        headOverShoulderRatio: result.headOverShoulderRatio,
        shoulderOverHipRatio: result.shoulderOverHipRatio,
        facing,
        frame,
      }],
    }));
    onExit();
  };

  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-y-auto px-5 pb-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>Posture check</span>
          <button className="-mr-2 p-2" onClick={() => { wipe(photo.current); photo.current = null; onExit(); }}>Close</button>
        </div>
        {step === 'intro' && <Intro onFile={(b) => load(b, 0, 0)} onCamera={() => setStep('camera')} err={err} />}
        {step === 'camera' && <Camera onShot={(b, roll, pitch, guess) => load(b, roll, pitch, guess)} onBack={() => setStep('intro')} facing={facing} setFacing={setFacing} last={lastRec?.frame} />}
        {step === 'mark' && ready && photo.current && (
          <Mark photo={photo.current} pts={pts} setPts={setPts} autoPlaced={autoPlaced} tiltDeg={tiltDeg} facing={facing} setFacing={setFacing} onMeasure={measure} onBack={() => { wipe(photo.current); photo.current = null; setReady(false); setStep('intro'); }} />
        )}
        {step === 'result' && result && <Result m={result} onSave={save} onDiscard={onExit} />}
      </main>
    </div>
  );
}

function Intro({ onFile, onCamera, err }: { onFile: (b: Blob) => void; onCamera: () => void; err: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <h1 className="mt-6 text-[2rem] font-bold leading-tight tracking-tight">Side photo</h1>
      <p className="mt-1 text-muted-foreground">Measures where your head and shoulders sit from a waist-up side photo. Processed on this phone, never sent anywhere, and deleted right away.</p>
      <ol className="mt-6 list-decimal space-y-3 pl-5 text-base">
        <li>Prop the phone upright and level at chest height, about 1.5 metres away.</li>
        <li>Wear short sleeves or a fitted top with hair off your neck, near arm hanging straight down.</li>
        <li>Turn sideways and look straight ahead — auto-capture will beep and snap once you’re framed and still.</li>
      </ol>
      <p className="mt-4 text-sm text-muted-foreground">Your forearm sets the scale so no doorway or tape measure is needed. This tracks head and shoulder position, not the curve of your spine.</p>
      {err && <p className="mt-3 text-sm text-destructive">{err}</p>}
      <div className="mt-6 space-y-3 pb-4">
        <Button size="lg" className="h-14 w-full text-base" onClick={onCamera}>Open camera</Button>
        <Button variant="outline" size="lg" className="h-14 w-full text-base" onClick={() => input.current?.click()}>Choose a photo</Button>
        <input ref={input} type="file" accept="image/*" className="hidden" aria-label="Choose a photo" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
      </div>
    </>
  );
}

// Clean waist-up side profile in 0..75 x 0..100 (3:4 portrait) coordinates, facing right (+1)
const SILHOUETTE_BODY =
  'M37,10 C43,10 46.5,14 46.5,18.5 L49,21.5 L47,23 L46.5,26.5 C46,28.5 44,29.5 42,29.5 L41.5,34.5 C46,36.5 49,42 48.5,51 C47.5,58 46.5,64 47,72 C47.5,79 48.5,85 48,92 L27,92 C25.5,84 25,77 26.5,68 C27.5,61 27,54 25.5,46 C24.5,39.5 27.5,35.5 32,34 L32.5,29.5 C30,27.5 29,23.5 29.5,18.5 C30,13.5 33,10 37,10 Z';
const SILHOUETTE_ARM = 'M37,40 C36,48.5 36,54 36,58.5 C36,65 36,71.5 36,77.5';

/** Waist-up side silhouette guide in 3:4 (0..75 x 0..100) coordinates, flipped by facing. */
function Guide({ facing, last, live }: { facing: 1 | -1; last?: PostureRecord['frame']; live?: FramingStatus | null }) {
  const f = facing;
  const nx = (v: number) => (v * 75).toFixed(2);
  const ny = (v: number) => (v * 100).toFixed(2);
  const g = last && last.hip && last.elbow && last.wrist ? last : null;
  // Silhouette path authored facing right (+1), mirrored around x=37.5 when facing left (-1)
  const tx = f === -1 ? 'translate(75 0) scale(-1 1)' : undefined;
  const p = live?.preview;
  const dotCol = live?.ok ? '#34d399' : '#38bdf8';
  return (
    <svg viewBox="0 0 75 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full" aria-hidden>
      {/* level horizon */}
      <line x1="0" x2="75" y1="50" y2="50" stroke="rgba(255,255,255,0.16)" strokeWidth="0.4" strokeDasharray="1.5 1.5" vectorEffect="non-scaling-stroke" />
      {/* vertical plumb line */}
      <line x1="37.5" x2="37.5" y1="5" y2="96" stroke="rgba(255,255,255,0.4)" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      <g transform={tx} strokeLinecap="round" strokeLinejoin="round">
        {/* subtle filled waist-up side profile silhouette */}
        <path d={SILHOUETTE_BODY} fill="rgba(255,255,255,0.06)" stroke={live?.ok ? 'rgba(52,211,153,0.85)' : 'rgba(255,255,255,0.65)'} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
        {/* hanging near arm (forearm reference) */}
        <path d={SILHOUETTE_ARM} fill="none" stroke="#f5c542" strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
        <circle cx="36" cy="58.5" r="1.3" fill="#f5c542" />
        <circle cx="36" cy="77.5" r="1.3" fill="#f5c542" />
      </g>
      {g && (
        <>
          <line x1={nx(g.elbow!.x)} y1={ny(g.elbow!.y)} x2={nx(g.wrist!.x)} y2={ny(g.wrist!.y)} stroke="#f5c542" strokeWidth="2" strokeOpacity="0.6" vectorEffect="non-scaling-stroke" />
          {(['tragus', 'c7', 'acromion', 'hip'] as const).map((k) => g[k] && (
            <circle key={k} cx={nx(g[k]!.x)} cy={ny(g[k]!.y)} r="1.1" fill="none" stroke="#7dd3fc" strokeWidth="1.5" strokeOpacity="0.65" vectorEffect="non-scaling-stroke" />
          ))}
        </>
      )}
      {p && (
        <g stroke={dotCol} fill={dotCol} strokeOpacity="0.8" fillOpacity="0.9">
          <line x1={nx(p.ear.x)} y1={ny(p.ear.y)} x2={nx(p.shoulder.x)} y2={ny(p.shoulder.y)} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          <line x1={nx(p.shoulder.x)} y1={ny(p.shoulder.y)} x2={nx(p.hip.x)} y2={ny(p.hip.y)} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          <line x1={nx(p.shoulder.x)} y1={ny(p.shoulder.y)} x2={nx(p.elbow.x)} y2={ny(p.elbow.y)} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          <line x1={nx(p.elbow.x)} y1={ny(p.elbow.y)} x2={nx(p.wrist.x)} y2={ny(p.wrist.y)} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          {[p.ear, p.shoulder, p.elbow, p.wrist, p.hip].map((pt, i) => (
            <circle key={i} cx={nx(pt.x)} cy={ny(pt.y)} r="1.4" />
          ))}
        </g>
      )}
    </svg>
  );
}

function Camera({ onShot, onBack, facing, setFacing, last }: { onShot: (b: Blob, roll: number, pitch: number, guess: PoseGuess | null) => void; onBack: () => void; facing: 1 | -1; setFacing: (f: 1 | -1) => void; last?: PostureRecord['frame'] }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [autoState, setAutoState] = useState<'idle' | 'armed' | 'countdown'>('idle');
  const [autoCount, setAutoCount] = useState<number | null>(null);
  const [mlReady, setMlReady] = useState(false);
  const [framing, setFraming] = useState<FramingStatus | null>(null);
  const [dim, setDim] = useState({ w: 340, h: 453 });
  const [tilt, setTilt] = useState<{ pitch: number; roll: number } | null>(null);
  const tiltRef = useRef<{ pitch: number; roll: number } | null>(null);
  const burstRef = useRef<import('@mediapipe/tasks-vision').NormalizedLandmark[][]>([]);
  const anchorFilter = useRef(new OneEuro2D());
  const prevAnchor = useRef<Pt | null>(null);
  const stillStreak = useRef(0);
  const autoStateRef = useRef(autoState);
  autoStateRef.current = autoState;

  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  const fit = useCallback(() => {
    const v = video.current; if (!v || !v.videoWidth || !v.videoHeight) return;
    const W = Math.min(box.current?.clientWidth ?? 340, 390);
    const H = Math.round(window.innerHeight * 0.56);
    // Use the stream's aspect ratio when portrait; if a device returns landscape, frame a 3:4 portrait crop
    const streamRatio = v.videoWidth / v.videoHeight;
    const targetRatio = streamRatio <= 1 ? streamRatio : 3 / 4;
    if (W / H > targetRatio) {
      setDim({ w: Math.round(H * targetRatio), h: H });
    } else {
      setDim({ w: W, h: Math.round(W / targetRatio) });
    }
  }, []);

  useEffect(() => {
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [fit]);

  useEffect(() => {
    let dead = false;
    stop();
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 1200 },
            height: { ideal: 1600 },
            aspectRatio: { ideal: 3 / 4 },
          },
          audio: false,
        });
        if (dead) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => {}); fit(); }
      } catch { setMsg('The camera is not available here. You can choose a photo instead.'); }
    })();
    return () => { dead = true; stop(); };
  }, [fit]);

  // Phone level: pitch (beta - 90) and in-plane roll (gamma)
  useEffect(() => {
    const on = (e: DeviceOrientationEvent) => {
      if (typeof e.beta === 'number') {
        const next = { pitch: Math.round(e.beta - 90), roll: Math.round(e.gamma ?? 0) };
        tiltRef.current = next;
        setTilt(next);
      }
    };
    window.addEventListener('deviceorientation', on);
    return () => window.removeEventListener('deviceorientation', on);
  }, []);

  const snapPhoto = useCallback(() => {
    const v = video.current;
    if (!v || !v.videoWidth || !v.videoHeight) return;
    // Match the portrait preview crop if the stream is landscape
    const streamRatio = v.videoWidth / v.videoHeight;
    const targetRatio = streamRatio <= 1 ? streamRatio : 3 / 4;
    const sx = streamRatio > targetRatio ? Math.round((v.videoWidth - v.videoHeight * targetRatio) / 2) : 0;
    const sw = streamRatio > targetRatio ? Math.round(v.videoHeight * targetRatio) : v.videoWidth;
    const sh = v.videoHeight;

    const c = document.createElement('canvas'); c.width = sw; c.height = sh;
    const g = c.getContext('2d')!;
    // Mirror horizontally to match the natural front-facing preview
    g.translate(c.width, 0);
    g.scale(-1, 1);
    g.drawImage(v, sx, 0, sw, sh, 0, 0, sw, sh);
    soundCues.shutter();
    haptic(100);
    const roll = tiltRef.current?.roll ?? 0;
    const pitch = tiltRef.current?.pitch ?? 0;
    // If cropped, re-run detection on the cropped canvas in IMAGE mode for exact alignment, else use burst median
    const guess = sx === 0 ? landmarksToPostureGuess(burstRef.current, c.width, c.height, true) : null;
    c.toBlob((b) => { stop(); if (b) onShot(b, roll, pitch, guess); }, 'image/jpeg', 0.92);
  }, [onShot]);

  // Live MediaPipe PoseLandmarker framing loop (~12 FPS)
  useEffect(() => {
    let dead = false;
    let raf = 0;
    let lastInfer = 0;
    let landmarker: Awaited<ReturnType<typeof getPoseLandmarker>> | null = null;

    getPoseLandmarker('VIDEO')
      .then((lm) => { if (!dead) { landmarker = lm; setMlReady(true); } })
      .catch(() => { if (!dead) setMlReady(false); });

    const tick = (now: number) => {
      if (dead) return;
      raf = requestAnimationFrame(tick);
      const v = video.current;
      if (!landmarker || !v || v.readyState < 2 || !v.videoWidth || now - lastInfer < 80) return;
      lastInfer = now;
      try {
        const res = landmarker.detectForVideo(v, now);
        const lms = res.landmarks[0];
        if (lms && lms.length >= 25) {
          burstRef.current.push(lms);
          if (burstRef.current.length > 5) burstRef.current.shift();
        }
        // Smooth anchor for stillness check
        let anchor: Pt | null = null;
        if (lms && lms[11] && lms[12]) {
          const rawX = 1 - (lms[11].x + lms[12].x) / 2;
          const rawY = (lms[11].y + lms[12].y) / 2;
          anchor = anchorFilter.current.filter(rawX, rawY, now);
        } else {
          anchorFilter.current.reset();
        }
        const status = evaluateFraming(lms, true, tiltRef.current, prevAnchor.current);
        prevAnchor.current = anchor;
        setFraming(status);
        if (status.facing) setFacing(status.facing);

        if (autoStateRef.current === 'armed') {
          if (status.ok && status.still) {
            stillStreak.current += 1;
            if (stillStreak.current >= 5) {
              stillStreak.current = 0;
              soundCues.locked();
              setAutoState('countdown');
              setAutoCount(3);
            }
          } else {
            stillStreak.current = 0;
          }
        } else if (autoStateRef.current === 'countdown' && !status.ok) {
          // User stepped out of frame during countdown — pause back to armed
          setAutoState('armed');
          setAutoCount(null);
        }
      } catch { /* ignore transient video frame error */ }
    };

    raf = requestAnimationFrame(tick);
    return () => { dead = true; cancelAnimationFrame(raf); };
  }, [setFacing]);

  // Auto-capture 3-2-1 audio countdown
  useEffect(() => {
    if (autoState !== 'countdown' || autoCount === null) return;
    if (autoCount <= 0) {
      setAutoState('idle');
      setAutoCount(null);
      snapPhoto();
      return;
    }
    soundCues.tick();
    const t = setTimeout(() => setAutoCount((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(t);
  }, [autoState, autoCount, snapPhoto]);

  // Manual 10s fallback timer
  useEffect(() => {
    if (left === null) return;
    if (left <= 0) {
      setLeft(null);
      snapPhoto();
      return;
    }
    if (left <= 3) soundCues.tick();
    const t = setTimeout(() => setLeft((l) => (l === null ? null : l - 1)), 1000);
    return () => clearTimeout(t);
  }, [left, snapPhoto]);

  const isLevel = tilt !== null && Math.abs(tilt.pitch) <= 18 && Math.abs(tilt.roll) <= 4;
  const activeCount = autoCount ?? left;

  return (
    <>
      <div className="mt-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Side guide</h1>
        <div className="flex overflow-hidden rounded-lg border text-sm" role="radiogroup" aria-label="Facing">
          {([[-1, 'Facing left'], [1, 'Facing right']] as const).map(([v, l]) => (
            <button key={v} role="radio" aria-checked={facing === v} onClick={() => setFacing(v)} className={cn('px-3 py-2', facing === v && 'bg-foreground text-background')}>{l}</button>
          ))}
        </div>
      </div>
      <p className="min-h-10 text-sm text-muted-foreground">
        {autoState === 'armed'
          ? 'Step back into the outline and hold still — it will beep and snap automatically.'
          : 'Fit your head to hips inside the outline with your near arm hanging straight down.'}
      </p>
      <div ref={box} className="mt-2 flex justify-center">
        <div className="relative overflow-hidden rounded-lg border bg-black" style={{ width: dim.w, height: dim.h }}>
          <video ref={video} playsInline muted onLoadedMetadata={fit} onCanPlay={fit} onResize={fit} className="size-full -scale-x-100 object-cover" />
          <Guide facing={facing} last={last} live={framing} />
          {framing && (
            <div className={cn(
              'pointer-events-none absolute inset-x-2 top-2 rounded-md px-2.5 py-1 text-center text-xs font-medium backdrop-blur-sm',
              framing.ok ? 'bg-emerald-500/80 text-white' : 'bg-black/65 text-white/90',
            )}>
              {framing.hint}
            </div>
          )}
          {activeCount !== null && <div className="absolute inset-0 flex items-center justify-center text-[6rem] font-bold text-white/90 drop-shadow">{activeCount}</div>}
        </div>
      </div>
      <p className={cn('mt-2 text-center text-sm', isLevel ? 'text-foreground' : 'text-muted-foreground')}>
        {tilt === null
          ? 'Keep the phone upright and level.'
          : isLevel
            ? Math.abs(tilt.pitch) > 4
              ? `Phone leaned ${Math.abs(tilt.pitch)}° (compensated).`
              : 'Phone is level.'
            : `Tilt: ${Math.abs(tilt.pitch) > 18 ? `${Math.abs(tilt.pitch)}° ${tilt.pitch > 0 ? 'back' : 'forward'}` : `${Math.abs(tilt.roll)}° sideways`}.`}
      </p>
      {msg && <p className="mt-2 text-sm text-destructive">{msg}</p>}
      <div className="mt-3 flex gap-2 pb-4">
        <Button variant="outline" size="lg" className="h-14 px-4 text-base" onClick={() => { stop(); onBack(); }}>Back</Button>
        {mlReady && (
          <Button
            size="lg"
            variant={autoState !== 'idle' ? 'secondary' : 'default'}
            className="h-14 flex-[2] text-base"
            disabled={left !== null || !!msg}
            onClick={() => {
              soundCues.unlock();
              if (autoState === 'idle') { stillStreak.current = 0; setAutoState('armed'); }
              else { setAutoState('idle'); setAutoCount(null); }
            }}
          >
            {autoState === 'idle' ? 'Auto-capture' : 'Cancel auto'}
          </Button>
        )}
        <Button
          size="lg"
          variant={mlReady ? 'outline' : 'default'}
          className={cn('h-14 text-base', mlReady ? 'px-4' : 'flex-[2]')}
          disabled={left !== null || autoState !== 'idle' || !!msg}
          onClick={() => { soundCues.unlock(); setLeft(10); }}
        >
          10s timer
        </Button>
      </div>
    </>
  );
}

function LandmarkPreview({ active, facing }: { active: Key; facing: 1 | -1 }) {
  const s = STEP_BY_KEY[active];
  const [px, py] = PREVIEW_POS[active];
  const tx = facing === -1 ? 'translate(75 0) scale(-1 1)' : undefined;
  return (
    <div className="shrink-0 rounded-lg border bg-card/60 p-1.5" aria-hidden="true">
      <svg viewBox="0 0 75 100" className="h-16 w-12">
        <g transform={tx} strokeLinecap="round" strokeLinejoin="round">
          <path d={SILHOUETTE_BODY} fill="currentColor" fillOpacity="0.06" stroke="currentColor" strokeOpacity="0.35" strokeWidth="2.5" />
          <path d={SILHOUETTE_ARM} fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="2.5" />
          <circle cx={px} cy={py} r="10" fill={s.color} fillOpacity="0.25" stroke={s.color} strokeWidth="2" />
          <circle cx={px} cy={py} r="4" fill={s.color} />
        </g>
      </svg>
    </div>
  );
}

function Mark({ photo, pts, setPts, autoPlaced, tiltDeg, facing, setFacing, onMeasure, onBack }: {
  photo: HTMLCanvasElement; pts: Partial<Record<Key, Pt>>; setPts: (f: (p: Partial<Record<Key, Pt>>) => Partial<Record<Key, Pt>>) => void;
  autoPlaced: boolean; tiltDeg: number; facing: 1 | -1; setFacing: (f: 1 | -1) => void; onMeasure: () => void; onBack: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const loupe = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 340, h: 450 });
  const [selected, setSelected] = useState<Key>(autoPlaced ? 'c7' : 'elbow');
  const drag = useRef<Key | null>(null);
  const advanceOnUp = useRef(false);
  const [active, setActive] = useState<{ x: number; y: number; sx: number; sy: number; color: string } | null>(null);
  const placed = STEPS.filter((s) => pts[s.key]).length;
  const curStep = STEP_BY_KEY[selected];

  useEffect(() => {
    const w = Math.min(wrap.current?.clientWidth ?? 340, 390);
    const maxH = Math.round(window.innerHeight * 0.46);
    const k = Math.min(w / photo.width, maxH / photo.height);
    setSize({ w: Math.round(photo.width * k), h: Math.round(photo.height * k) });
  }, [photo]);

  const k = size.w / photo.width;
  useEffect(() => {
    const c = canvas.current!; const dpr = window.devicePixelRatio || 1;
    c.width = size.w * dpr; c.height = size.h * dpr;
    const g = c.getContext('2d')!; g.scale(dpr, dpr);
    g.drawImage(photo, 0, 0, size.w, size.h);
    const P = (key: Key) => pts[key] && { x: pts[key]!.x * k, y: pts[key]!.y * k };
    const el = P('elbow'), wr = P('wrist'), tr = P('tragus'), c7 = P('c7'), ac = P('acromion'), hp = P('hip');
    // Faint skeleton connecting locked joints so user can verify alignment looks natural
    const seg = (a: { x: number; y: number } | undefined, b: { x: number; y: number } | undefined, col = 'rgba(255,255,255,0.45)') => {
      if (!a || !b) return;
      g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    };
    seg(tr, c7, 'rgba(56,189,248,0.55)');
    seg(c7, ac);
    seg(ac, hp);
    seg(ac, el);
    if (c7 && tr) {
      g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 1; g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(c7.x - 28, c7.y); g.lineTo(c7.x + 28, c7.y); g.stroke(); g.setLineDash([]);
    }
    if (el && wr) {
      g.lineWidth = 2.5; g.strokeStyle = '#f59e0b';
      g.beginPath(); g.moveTo(el.x, el.y); g.lineTo(wr.x, wr.y); g.stroke();
    }
    if (hp) {
      const rad = (tiltDeg * Math.PI) / 180;
      const dx = Math.sin(rad) * size.h, dy = -Math.cos(rad) * size.h;
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.25; g.setLineDash([4, 4]); g.beginPath();
      g.moveTo(hp.x - dx, hp.y - dy); g.lineTo(hp.x + dx, hp.y + dy); g.stroke(); g.setLineDash([]);
    }
    STEPS.forEach((s) => {
      const p = P(s.key); if (!p) return;
      const isSel = s.key === selected;
      // Halo + crosshair
      g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = 3.5;
      g.beginPath(); g.arc(p.x, p.y, isSel ? 11 : 7, 0, 7); g.stroke();
      g.strokeStyle = s.color; g.fillStyle = s.color; g.lineWidth = 2;
      g.beginPath(); g.arc(p.x, p.y, isSel ? 11 : 7, 0, 7); g.stroke();
      g.beginPath(); g.arc(p.x, p.y, 2.5, 0, 7); g.fill();
      // Pill label next to pin
      g.font = '600 10px system-ui, sans-serif';
      const tw = g.measureText(s.short).width;
      const lx = p.x + 12 + tw + 8 > size.w ? p.x - tw - 18 : p.x + 11;
      const ly = Math.max(12, Math.min(size.h - 8, p.y - 8));
      g.fillStyle = isSel ? s.color : 'rgba(10,10,10,0.78)';
      g.beginPath(); g.roundRect(lx, ly - 9, tw + 8, 15, 4); g.fill();
      g.fillStyle = isSel ? '#0a0a0a' : s.color;
      g.fillText(s.short, lx + 4, ly + 2);
    });
  }, [pts, size, photo, k, tiltDeg, selected]);

  const toImg = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * photo.width, y = ((e.clientY - r.top) / r.height) * photo.height;
    return { x: Math.max(0, Math.min(photo.width, x)), y: Math.max(0, Math.min(photo.height, y)), sx: e.clientX - r.left, sy: e.clientY - r.top };
  };
  const drawLoupe = (p: { x: number; y: number }, color: string) => {
    const l = loupe.current; if (!l) return;
    const S = 96, Z = 3;
    const win = (S / Z) / k;
    l.width = S; l.height = S;
    const g = l.getContext('2d')!;
    g.drawImage(photo, p.x - win / 2, p.y - win / 2, win, win, 0, 0, S, S);
    g.strokeStyle = color; g.lineWidth = 1.5; g.beginPath(); g.moveTo(S / 2, S / 2 - 10); g.lineTo(S / 2, S / 2 + 10); g.moveTo(S / 2 - 10, S / 2); g.lineTo(S / 2 + 10, S / 2); g.stroke();
  };
  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const q = toImg(e);
    const near = STEPS.map((s) => ({ s, p: pts[s.key] }))
      .filter((o) => o.p && Math.hypot((o.p.x - q.x) * k, (o.p.y - q.y) * k) < 30)
      .sort((a, b) => Math.hypot(a.p!.x - q.x, a.p!.y - q.y) - Math.hypot(b.p!.x - q.x, b.p!.y - q.y))[0];
    if (near) {
      drag.current = near.s.key;
      setSelected(near.s.key);
      advanceOnUp.current = false;
    } else {
      drag.current = selected;
      advanceOnUp.current = !pts[selected];
      setPts((p) => ({ ...p, [selected]: { x: q.x, y: q.y } }));
    }
    const col = STEP_BY_KEY[drag.current].color;
    setActive({ ...q, color: col }); drawLoupe(q, col);
  };
  const move = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const q = toImg(e); const key = drag.current;
    const col = STEP_BY_KEY[key].color;
    setPts((p) => ({ ...p, [key]: { x: q.x, y: q.y } })); setActive({ ...q, color: col }); drawLoupe(q, col);
  };
  const up = () => {
    if (advanceOnUp.current) {
      const nextUnplaced = STEPS.find((s) => s.key !== drag.current && !pts[s.key]);
      if (nextUnplaced) setSelected(nextUnplaced.key);
    }
    advanceOnUp.current = false;
    drag.current = null;
    setActive(null);
  };

  const ok = placed === STEPS.length;
  return (
    <>
      <div className="mt-3 flex items-center gap-3">
        <LandmarkPreview active={selected} facing={facing} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="flex items-center gap-2 text-lg font-semibold">
              <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: curStep.color }} />
              {curStep.label}
            </h1>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{placed} / {STEPS.length}</span>
          </div>
          <p className="mt-0.5 text-sm leading-snug text-muted-foreground">
            {autoPlaced && selected === 'c7'
              ? 'Pins auto-placed. Drag Base of neck to your neck bump, or tap Measure.'
              : pts[selected]
                ? `Tap photo or drag pin to move ${curStep.short.toLowerCase()}.`
                : curStep.help}
          </p>
        </div>
      </div>

      <div ref={wrap} className="relative mt-2.5 flex justify-center">
        <canvas ref={canvas} style={{ width: size.w, height: size.h, touchAction: 'none' }} className="rounded-lg border" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Photo for marking points" />
        {active && (
          <canvas ref={loupe} className="pointer-events-none absolute size-24 rounded-full border-2 shadow-lg"
            style={{ borderColor: active.color, left: Math.max(0, Math.min(size.w - 96, active.sx - 48)) + (wrap.current ? (wrap.current.clientWidth - size.w) / 2 : 0), top: Math.max(0, active.sy - 130) }} />
        )}
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Select landmark to place or edit">
        {STEPS.map((s, i) => {
          const isPlaced = !!pts[s.key];
          const isSel = selected === s.key;
          return (
            <button
              key={s.key}
              type="button"
              role="radio"
              aria-checked={isSel}
              onClick={() => setSelected(s.key)}
              className={cn(
                'flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors',
                isSel ? 'border-foreground bg-foreground/10 text-foreground' : 'border-border text-muted-foreground',
              )}
            >
              <span className="flex items-center gap-1.5 truncate">
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                {i + 1}. {s.short}
              </span>
              {isPlaced && <span className="text-[10px]" style={{ color: s.color }}>✓</span>}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">Tap any pin above to edit it</span>
        <div className="flex overflow-hidden rounded-lg border text-xs" role="radiogroup" aria-label="Facing">
          {([[-1, 'Facing left'], [1, 'Facing right']] as const).map(([v, l]) => (
            <button key={v} role="radio" aria-checked={facing === v} onClick={() => setFacing(v)} className={cn('px-2.5 py-1.5', facing === v && 'bg-foreground text-background')}>{l}</button>
          ))}
        </div>
      </div>
      <div className="mt-3 flex gap-3 pb-4">
        <Button variant="outline" size="lg" className="h-12 flex-1 text-base" onClick={onBack}>Back</Button>
        <Button size="lg" className="h-12 flex-[2] text-base" disabled={!ok} onClick={onMeasure}>Measure</Button>
      </div>
    </>
  );
}

function Result({ m, onSave, onDiscard }: { m: ReturnType<typeof measurePosture>; onSave: () => void; onDiscard: () => void }) {
  const prev = useMemo(() => getProfile().postureChecks.at(-1), []);
  const findings = postureFindings(m);
  const prevSh = prev ? (prev.shoulderOverHipCm ?? prev.shoulderOverAnkleCm ?? 0) : null;
  const ch = prev && prevSh !== null
    ? comparePosture({ cva: prev.cva, headOverShoulderCm: prev.headOverShoulderCm, shoulderOverHipCm: prevSh }, m)
    : null;
  const sign = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;
  const bad = Number.isNaN(m.cva);
  const metrics = [
    {
      label: 'Neck angle',
      value: `${m.cva.toFixed(0)}°`,
      healthy: m.cva >= 50,
      target: 'Healthy: 50°+',
      delta: ch ? `${sign(ch.cva)}°` : null,
      real: ch?.beyondNoise.cva,
    },
    {
      label: 'Head over shoulder',
      value: `${m.headOverShoulderCm.toFixed(1)} cm`,
      healthy: m.headOverShoulderCm <= 3,
      target: 'Healthy: 0–3 cm',
      delta: ch ? `${sign(ch.headOverShoulderCm)} cm` : null,
      real: ch?.beyondNoise.head,
    },
    {
      label: 'Shoulder over hip',
      value: `${m.shoulderOverHipCm.toFixed(1)} cm`,
      healthy: m.shoulderOverHipCm <= 3,
      target: 'Healthy: 0–3 cm',
      delta: ch ? `${sign(ch.shoulderOverHipCm)} cm` : null,
      real: ch?.beyondNoise.shoulder,
    },
  ];
  return (
    <>
      <h1 className="mt-6 text-[2rem] font-bold leading-tight tracking-tight">Your check</h1>
      <p className="text-sm text-muted-foreground">Photo deleted. Watch the multi-week trend rather than one exact number.</p>
      {bad ? <p className="mt-4">{m.warnings[0]}</p> : (
        <>
          <div className="mt-5 divide-y border-y">
            {metrics.map((x) => (
              <div key={x.label} className="flex items-center justify-between gap-3 py-3.5">
                <div>
                  <div className="font-medium">{x.label}</div>
                  <div className="text-xs text-muted-foreground">{x.target}</div>
                </div>
                <div className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    <span className="text-xl font-semibold tabular-nums">{x.value}</span>
                    <Badge variant={x.healthy ? 'secondary' : 'outline'} className={x.healthy ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                      {x.healthy ? 'Healthy' : 'Forward'}
                    </Badge>
                  </div>
                  {x.delta && (
                    <div className="text-xs tabular-nums text-muted-foreground">
                      {x.delta}{x.real ? ' vs last' : ' (within tap noise)'}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          {m.warnings.length > 0 && <ul className="mt-3 space-y-1 text-sm text-warning">{m.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
          <section className="mt-6">
            <h2 className="text-sm text-muted-foreground">What to work on</h2>
            <div className="mt-1 divide-y border-y">
              {findings.map((f) => (
                <div key={f.area} className="py-3">
                  <div className="font-medium">{f.area === 'head' ? 'Head' : 'Shoulders'}</div>
                  <p className="text-sm">{f.text}</p>
                  {f.actions.length > 0 && <p className="mt-1 text-sm text-muted-foreground">In the app: {f.actions.join(', ')}.</p>}
                </div>
              ))}
            </div>
          </section>
        </>
      )}
      <div className="mt-6 flex gap-3 pb-4">
        <Button variant="outline" size="lg" className="h-14 flex-1 text-base" onClick={onDiscard}>Discard</Button>
        <Button size="lg" className="h-14 flex-[2] text-base" disabled={bad} onClick={onSave}>Save check</Button>
      </div>
    </>
  );
}
