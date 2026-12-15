import { useEffect, useRef, useState } from 'react';
import { median, rollPitchFromGravity, sessionValue, sideMetrics } from '@plateline/engine';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useGravity } from '@/lib/gravity';
import { haptic } from '@/lib/haptics';
import { canvasToMirrorBlob, getMirrorPhotoBlob } from '@/lib/postureMirror';
import { checkSideFrame, getPoseLandmarker, readSideFrame } from '@/lib/posturePose';
import { soundCues } from '@/lib/sound';
import { tts } from '@/lib/tts';
import { cn } from '@/lib/utils';

export interface SideResult {
  headFwdDeg: number; headFwdSpread: number;
  shoulderFwd: number; shoulderFwdSpread: number;
  /** ear-to-ankle height as a fraction of the frame height */
  bodyHeight: number;
  cam: 'front' | 'rear';
  blob: Blob;
  captures: number;
  levelChecked: boolean;
}

const CAPTURES = 3;
const FRAMES_PER_CAPTURE = 15;
const STEADY_MS = 1000;
const START_DELAY_S = 8;
const REST_S = 5;

type Phase = 'intro' | 'loading' | 'countdown' | 'live' | 'done' | 'error';

/**
 * Hands-free side photo burst. Prop the phone on its mark, stand on your tape, and it does the rest:
 * it waits until you are framed and still for 1 s, grabs ~15 frames, asks you to step out and back in,
 * and repeats 3 times. Per capture = median of frames; per session = median of captures + spread.
 */
export function SideBurstStep({ baseline, ghostPhotoId, onDone, onSkip }: {
  baseline?: { bodyHeight?: number; cam?: 'front' | 'rear' };
  ghostPhotoId?: string;
  onDone: (r: SideResult) => void;
  onSkip: () => void;
}) {
  const [cam, setCam] = useState<'front' | 'rear'>(baseline?.cam ?? 'rear');
  const [phase, setPhase] = useState<Phase>('intro');
  const [hint, setHint] = useState('');
  const [count, setCount] = useState(0);
  const [done, setDone] = useState(0);
  const [result, setResult] = useState<SideResult | null>(null);
  const [ghost, setGhost] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const { g, supported } = useGravity(phase !== 'intro');
  const lastSpoken = useRef({ text: '', at: 0 });
  const streamRef = useRef<MediaStream | null>(null);

  const say = (text: string, force = false) => {
    setHint(text);
    const now = Date.now();
    if (force || (lastSpoken.current.text !== text && now - lastSpoken.current.at > 4000)) {
      lastSpoken.current = { text, at: now };
      tts.speak(text);
    }
  };

  useEffect(() => {
    if (!ghostPhotoId) return;
    let url: string | null = null;
    void getMirrorPhotoBlob(ghostPhotoId).then((b) => { if (b) { url = URL.createObjectURL(b); setGhost(url); } });
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [ghostPhotoId]);

  // camera + model
  useEffect(() => {
    if (phase !== 'loading') return;
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: cam === 'rear' ? 'environment' : 'user', width: { ideal: 720 }, height: { ideal: 1280 } }, audio: false });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        await getPoseLandmarker();
        if (cancelled) return;
        say('Place the phone on its mark. Walk to your tape in a moment.', true);
        setCount(START_DELAY_S);
        setPhase('countdown');
      } catch (e) {
        if (!cancelled) { setHint(e instanceof Error && e.name === 'NotAllowedError' ? 'Camera permission was denied.' : 'Could not start the camera or the pose model.'); setPhase('error'); }
      }
    })();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase === 'loading', cam]);

  useEffect(() => () => { streamRef.current?.getTracks().forEach((t) => t.stop()); tts.stop(); }, []);

  useEffect(() => {
    if (phase !== 'countdown') return;
    if (count <= 0) { say('Stand on your marks and relax.', true); setPhase('live'); return; }
    const id = window.setTimeout(() => setCount(count - 1), 1000);
    return () => window.clearTimeout(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, count]);

  // detection loop
  useEffect(() => {
    if (phase !== 'live') return;
    let stop = false;
    let okSince = 0;
    let frames: { head: number; sh: number; bh: number }[] = [];
    let captures: { head: number; sh: number; bh: number }[] = [];
    let snapshot: HTMLCanvasElement | null = null;
    let restUntil = 0;
    let lastRun = 0;
    let levelChecked = supported;

    const loop = async () => {
      const lm = await getPoseLandmarker();
      const v = video.current!;
      const draw = overlay.current;
      const tick = () => {
        if (stop) return;
        const now = performance.now();
        if (now - lastRun < 66 || v.readyState < 2 || !v.videoWidth) { requestAnimationFrame(tick); return; }
        lastRun = now;
        const w = v.videoWidth, h = v.videoHeight;
        if (draw && (draw.width !== w || draw.height !== h)) { draw.width = w; draw.height = h; }
        const ctx = draw?.getContext('2d');
        ctx?.clearRect(0, 0, w, h);
        if (now < restUntil) { requestAnimationFrame(tick); return; }

        const res = lm.detectForVideo(v, now);
        const frame = readSideFrame(res.landmarks[0], w, h);
        const gv = g.current;
        const tilt = gv ? rollPitchFromGravity(cam === 'front' ? -gv.x : gv.x, gv.y, gv.z) : null;
        if (!gv) levelChecked = false;
        const bodyPx = frame ? Math.abs(frame.ankle.y - frame.ear.y) : undefined;
        const check = checkSideFrame(frame, w, h, tilt, baseline?.cam === cam ? baseline?.bodyHeight : undefined, bodyPx);

        if (ctx && frame) {
          ctx.strokeStyle = check.ok ? '#34d399' : '#f59e0b'; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = Math.max(2, w / 240);
          ctx.beginPath();
          [frame.ear, frame.shoulder, frame.hip, frame.ankle].forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          ctx.stroke();
          [frame.ear, frame.shoulder, frame.hip, frame.ankle].forEach((p) => { ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(4, w / 120), 0, 6.3); ctx.fill(); });
        }

        if (!check.ok || !frame) {
          okSince = 0; frames = [];
          say(check.hint);
        } else {
          if (!okSince) okSince = now;
          if (now - okSince < STEADY_MS) say('Hold still…');
          else {
            const m = sideMetrics(frame, tilt?.rollDeg ?? 0, tilt?.pitchDeg ?? 0, frame.facing);
            if (Number.isFinite(m.headFwdDeg) && Number.isFinite(m.shoulderFwd)) frames.push({ head: m.headFwdDeg, sh: m.shoulderFwd, bh: (m.bodyHeight ?? bodyPx!) / h });
            if (frames.length === Math.floor(FRAMES_PER_CAPTURE / 2)) {
              snapshot = document.createElement('canvas'); snapshot.width = w; snapshot.height = h;
              snapshot.getContext('2d')!.drawImage(v, 0, 0, w, h);
            }
            if (frames.length >= FRAMES_PER_CAPTURE) {
              captures.push({ head: median(frames.map((f) => f.head)), sh: median(frames.map((f) => f.sh)), bh: median(frames.map((f) => f.bh)) });
              frames = []; okSince = 0;
              setDone(captures.length);
              soundCues.shutter(); haptic(40);
              if (captures.length >= CAPTURES) {
                stop = true;
                const head = sessionValue(captures.map((c) => c.head));
                const sh = sessionValue(captures.map((c) => c.sh));
                void canvasToMirrorBlob(snapshot!).then((blob) => {
                  setResult({ headFwdDeg: head.value, headFwdSpread: head.spread, shoulderFwd: sh.value, shoulderFwdSpread: sh.spread, bodyHeight: median(captures.map((c) => c.bh)), cam, blob, captures: captures.length, levelChecked });
                  say('Done. You can relax.', true);
                  setPhase('done');
                });
                return;
              }
              say('Got it. Step out of the frame, then step back in.', true);
              restUntil = performance.now() + REST_S * 1000;
            }
          }
        }
        requestAnimationFrame(tick);
      };
      tick();
    };
    void loop();
    return () => { stop = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  if (phase === 'intro') {
    return (
      <div className="space-y-4">
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>Put the phone on its marked spot: upright, about 2 m away, at chest height, pointing at your tape marks.</li>
          <li>Tap Start, then walk to your marks. Stand side-on, arms hanging, and look at your eye-level dot.</li>
          <li>It takes the photos by itself and talks you through. Three rounds, step out and back in between.</li>
        </ol>
        <div className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
          <span>Camera</span>
          <div className="flex gap-1">
            {(['rear', 'front'] as const).map((c) => (
              <button key={c} onClick={() => setCam(c)} className={cn('rounded px-3 py-1', cam === c ? 'bg-foreground text-background' : 'text-muted-foreground')}>{c === 'rear' ? 'Rear' : 'Front'}</button>
            ))}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Keep the same camera every time. The rear camera is sharper; the front one lets you see yourself.</p>
        <Button className="w-full" onClick={() => { soundCues.unlock(); tts.unlock(); setPhase('loading'); }}>Start</Button>
        <Button variant="link" className="w-full" onClick={onSkip}>Skip photo</Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative mx-auto aspect-[9/16] max-h-[58vh] overflow-hidden rounded-xl bg-black">
        <video ref={video} playsInline muted className="absolute inset-0 size-full object-contain" />
        <canvas ref={overlay} className="absolute inset-0 size-full object-contain" />
        {ghost && phase === 'live' && <img src={ghost} alt="" className="pointer-events-none absolute inset-0 size-full object-contain opacity-25" />}
        {phase === 'loading' && <Skeleton className="absolute inset-0 rounded-none" />}
        {phase === 'countdown' && <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-8xl font-bold tabular-nums text-white">{count}</div>}
      </div>
      <div className="flex justify-center gap-2" aria-label="Captures">
        {Array.from({ length: CAPTURES }, (_, i) => <span key={i} className={cn('size-2.5 rounded-full', i < done ? 'bg-emerald-500' : 'bg-muted')} />)}
      </div>
      <p className="min-h-10 text-center text-sm text-muted-foreground" role="status" aria-live="polite">
        {phase === 'loading' ? 'Starting camera and loading the on-device model…' : hint}
      </p>
      {!supported && phase !== 'error' && <p className="text-center text-xs text-amber-500">No motion sensor: level is not checked, so this reading is less reliable.</p>}
      {phase === 'done' && result && <Button className="w-full" onClick={() => onDone(result)}>Continue</Button>}
      {phase === 'error' && <Button variant="outline" className="w-full" onClick={() => setPhase('intro')}>Back</Button>}
      {phase !== 'done' && <Button variant="link" className="w-full" onClick={onSkip}>Skip photo</Button>}
    </div>
  );
}
