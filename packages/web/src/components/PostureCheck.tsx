import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { comparePosture, measurePosture, postureFindings, RETAKE_NOISE, type Pt } from '@plateline/engine';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { getProfile, updateProfile, type PostureRecord } from '@/lib/profile';

type Step = 'intro' | 'camera' | 'mark' | 'result';
const STEPS = [
  { key: 'markerTop', label: 'Top of the door frame', help: 'Where the frame\'s inner edge meets the top. Any upright edge you measured works.' },
  { key: 'markerBottom', label: 'Floor, same edge', help: 'Where that same edge meets the floor.' },
  { key: 'tragus', label: 'Ear', help: 'The small flap in front of the ear opening.' },
  { key: 'c7', label: 'Base of the neck', help: 'The bump where the neck meets the upper back (C7). Tilt your view to find the most prominent one.' },
  { key: 'acromion', label: 'Shoulder tip', help: 'The bony point at the top of the shoulder.' },
  { key: 'ankle', label: 'Ankle bone', help: 'The bony bump on the outside of the ankle.' },
] as const;
type Key = (typeof STEPS)[number]['key'];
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
  const [prefilled, setPrefilled] = useState(false);
  const [confirmed, setConfirmed] = useState(true);
  const [pts, setPts] = useState<Partial<Record<Key, Pt>>>({});
  const lastRec = useMemo(() => getProfile().postureChecks.at(-1), []);
  const [markerCm, setMarkerCm] = useState(lastRec?.markerCm ?? 0);
  const [facing, setFacing] = useState<1 | -1>(lastRec?.facing ?? 1);
  const [frame, setFrame] = useState<PostureRecord['frame']>(undefined);
  const [result, setResult] = useState<ReturnType<typeof measurePosture> | null>(null);

  useEffect(() => () => wipe(photo.current), []);

  const load = useCallback(async (blob: Blob) => {
    try {
      wipe(photo.current);
      const c = await toCanvas(blob);
      photo.current = c;
      const f = lastRec?.frame;
      const carried = f?.markerTop && f?.markerBottom
        ? { markerTop: { x: f.markerTop.x * c.width, y: f.markerTop.y * c.height }, markerBottom: { x: f.markerBottom.x * c.width, y: f.markerBottom.y * c.height } }
        : null;
      setPts(carried ?? {}); setPrefilled(!!carried); setConfirmed(!carried);
      setReady(true); setErr(null); setStep('mark');
    } catch { setErr('That photo could not be opened.'); }
  }, [lastRec]);

  const measure = () => {
    const p = pts;
    if (!STEPS.every((s) => p[s.key])) return;
    const m = measurePosture({ markerTop: p.markerTop!, markerBottom: p.markerBottom!, markerCm, facing, tragus: p.tragus!, c7: p.c7!, acromion: p.acromion!, ankle: p.ankle! });
    const W = photo.current!.width, H = photo.current!.height;
    setFrame(Object.fromEntries(STEPS.map((st) => [st.key, { x: Math.round((p[st.key]!.x / W) * 1000) / 1000, y: Math.round((p[st.key]!.y / H) * 1000) / 1000 }])) as PostureRecord['frame']);
    setResult(m);
    wipe(photo.current); photo.current = null; setReady(false); // the image is gone once measured
    setStep('result');
  };

  const save = () => {
    if (!result) return;
    updateProfile((pr) => ({ postureChecks: [...pr.postureChecks, { date: new Date().toISOString(), cva: result.cva, headOverShoulderCm: result.headOverShoulderCm, shoulderOverAnkleCm: result.shoulderOverAnkleCm, facing, markerCm, frame }] }));
    onExit();
  };

  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-y-auto px-5 pb-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>Posture check</span>
          <button className="-mr-2 p-2" onClick={() => { wipe(photo.current); photo.current = null; onExit(); }}>Close</button>
        </div>
        {step === 'intro' && <Intro onFile={load} onCamera={() => setStep('camera')} err={err} />}
        {step === 'camera' && <Camera onShot={load} onBack={() => setStep('intro')} facing={facing} setFacing={setFacing} last={lastRec?.frame} />}
        {step === 'mark' && ready && photo.current && (
          <Mark prefilled={prefilled} confirmed={confirmed} setConfirmed={setConfirmed} photo={photo.current} pts={pts} setPts={setPts} markerCm={markerCm} setMarkerCm={setMarkerCm} facing={facing} setFacing={setFacing} onMeasure={measure} onBack={() => { wipe(photo.current); photo.current = null; setReady(false); setStep('intro'); }} />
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
      <p className="mt-1 text-muted-foreground">Measures where your head and shoulders sit. The photo is processed on this phone, never sent anywhere, and deleted once you have your numbers.</p>
      <ol className="mt-6 list-decimal space-y-3 pl-5 text-base">
        <li>Once, measure your door with a tape: floor to the top of the inside of the frame. You enter it in the app and it is remembered.</li>
        <li>Stand sideways in the open doorway, so you are in the same plane as the frame. Face along the wall.</li>
        <li>Put the phone level at chest height, 2 to 3 metres back, pointing straight at the doorway, with the door top and the floor both in view. Use the timer.</li>
        <li>Wear a fitted top, hair off the neck, shoes off. Stand as you normally do, look straight ahead, take three relaxed breaths. Do not correct your posture.</li>
      </ol>
      <p className="mt-4 text-sm text-muted-foreground">Nothing is stuck on you and nothing on your body sets the scale: the door frame does. This tracks head and shoulder position, not the curve of your spine. Compare month to month, in the same doorway with the same clothes.</p>
      {err && <p className="mt-3 text-sm text-destructive">{err}</p>}
      <div className="mt-6 space-y-3 pb-4">
        <Button size="lg" className="h-14 w-full text-base" onClick={onCamera}>Take photo with a timer</Button>
        <Button variant="outline" size="lg" className="h-14 w-full text-base" onClick={() => input.current?.click()}>Choose a photo</Button>
        <input ref={input} type="file" accept="image/*" className="hidden" aria-label="Choose a photo" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
      </div>
    </>
  );
}

/** Guide drawn over the camera, in 0..1 frame coordinates. Same layout every week, or the last check's own points. */
function Guide({ facing, last }: { facing: 1 | -1; last?: PostureRecord['frame'] }) {
  const f = facing;
  const X = (x: number) => (f === 1 ? x : 1 - x);
  const n = (v: number) => (v * 100).toFixed(2);
  const line = 'rgba(255,255,255,0.75)';
  const g = last && last.ankle && last.markerTop && last.markerBottom ? last : null;
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full" aria-hidden>
      {/* level line: the camera horizon */}
      <line x1="0" x2="100" y1="50" y2="50" stroke="rgba(255,255,255,0.25)" strokeWidth="0.3" strokeDasharray="1.5 1.5" vectorEffect="non-scaling-stroke" />
      {g ? (
        <>
          <line x1={n(g.markerTop!.x)} y1={n(g.markerTop!.y)} x2={n(g.markerBottom!.x)} y2={n(g.markerBottom!.y)} stroke="#f5c542" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          <line x1={n(g.ankle!.x)} x2={n(g.ankle!.x)} y1="0" y2="100" stroke={line} strokeWidth="1" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          {(['tragus', 'c7', 'acromion', 'ankle'] as const).map((k) => g[k] && <circle key={k} cx={n(g[k]!.x)} cy={n(g[k]!.y)} r="1" fill="none" stroke="#7dd3fc" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />)}
        </>
      ) : (
        <>
          {/* the door frame edges, plumb line, and the four landmarks stacked on it */}
          <line x1="20" x2="20" y1="3" y2="97" stroke="#f5c542" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          <line x1="80" x2="80" y1="3" y2="97" stroke="#f5c542" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          <line x1="20" x2="80" y1="3" y2="3" stroke="#f5c542" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          <line x1="50" x2="50" y1="8" y2="96" stroke={line} strokeWidth="1" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          {[['ear', 0.24], ['shoulder', 0.36], ['hip', 0.58], ['ankle', 0.92]].map(([l, y]) => (
            <g key={l as string}>
              <circle cx="50" cy={n(y as number)} r="1.2" fill="none" stroke={line} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
              <text x={n(X(0.56))} y={n(y as number) + 1} fill={line} fontSize="3" textAnchor={f === 1 ? 'start' : 'end'}>{l as string}</text>
            </g>
          ))}
          {/* feet point the way you face */}
          <line x1="50" x2={n(X(0.62))} y1={n(0.93)} y2={n(0.93)} stroke={line} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </>
      )}
    </svg>
  );
}

function Camera({ onShot, onBack, facing, setFacing, last }: { onShot: (b: Blob) => void; onBack: () => void; facing: 1 | -1; setFacing: (f: 1 | -1) => void; last?: PostureRecord['frame'] }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [front, setFront] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const [dim, setDim] = useState({ w: 340, h: 453 });
  const [tilt, setTilt] = useState<number | null>(null);

  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  const fit = () => {
    const v = video.current; if (!v || !v.videoWidth) return;
    const W = Math.min(box.current?.clientWidth ?? 340, 390), H = Math.round(window.innerHeight * 0.55);
    const k = Math.min(W / v.videoWidth, H / v.videoHeight);
    setDim({ w: Math.round(v.videoWidth * k), h: Math.round(v.videoHeight * k) });
  };
  useEffect(() => {
    let dead = false;
    stop();
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: front ? 'user' : 'environment', width: { ideal: 1920 } }, audio: false });
        if (dead) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => {}); fit(); }
      } catch { setMsg('The camera is not available here. You can choose a photo instead.'); }
    })();
    return () => { dead = true; stop(); };
  }, [front]);

  // phone level, where the device reports it (portrait upright reads about 90 degrees)
  useEffect(() => {
    const on = (e: DeviceOrientationEvent) => { if (typeof e.beta === 'number') setTilt(Math.round(e.beta - 90)); };
    window.addEventListener('deviceorientation', on);
    return () => window.removeEventListener('deviceorientation', on);
  }, []);

  useEffect(() => {
    if (left === null) return;
    if (left <= 0) {
      const v = video.current;
      if (v && v.videoWidth) {
        const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
        c.getContext('2d')!.drawImage(v, 0, 0);
        try { navigator.vibrate?.(100); } catch { /* ignore */ }
        c.toBlob((b) => { stop(); if (b) onShot(b); }, 'image/jpeg', 0.92);
      }
      setLeft(null);
      return;
    }
    const t = setTimeout(() => setLeft((l) => (l === null ? null : l - 1)), 1000);
    return () => clearTimeout(t);
  }, [left, onShot]);

  return (
    <>
      <div className="mt-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Guide</h1>
        <div className="flex overflow-hidden rounded-lg border text-sm" role="radiogroup" aria-label="Facing">
          {([[-1, 'Facing left'], [1, 'Facing right']] as const).map(([v, l]) => (
            <button key={v} role="radio" aria-checked={facing === v} onClick={() => setFacing(v)} className={cn('px-3 py-2', facing === v && 'bg-foreground text-background')}>{l}</button>
          ))}
        </div>
      </div>
      <p className="min-h-10 text-sm text-muted-foreground">
        {last ? 'Yellow is the door edge from last time and the dashed line is your ankle. Line the door up with it, then step into the doorway.' : 'Fit the door frame to the yellow lines, top and floor in view. Stand in the doorway so ear, shoulder, hip and ankle stack over the dashed line, then use the timer.'}
      </p>
      <div ref={box} className="mt-2 flex justify-center">
        <div className="relative overflow-hidden rounded-lg border bg-black" style={{ width: dim.w, height: dim.h }}>
          <video ref={video} playsInline muted onLoadedMetadata={fit} className="size-full object-contain" />
          <Guide facing={facing} last={last} />
          {left !== null && <div className="absolute inset-0 flex items-center justify-center text-[6rem] font-bold text-white/90">{left}</div>}
        </div>
      </div>
      <p className={cn('mt-2 text-center text-sm', tilt !== null && Math.abs(tilt) <= 2 ? 'text-foreground' : 'text-muted-foreground')}>
        {tilt === null ? 'Keep the phone upright and level.' : Math.abs(tilt) <= 2 ? 'Phone is level.' : `Phone is tilted ${Math.abs(tilt)} degrees ${tilt > 0 ? 'back' : 'forward'}.`}
      </p>
      {msg && <p className="mt-2 text-sm text-destructive">{msg}</p>}
      <div className="mt-3 flex gap-3 pb-4">
        <Button variant="outline" size="lg" className="h-14 flex-1 text-base" onClick={() => { stop(); onBack(); }}>Back</Button>
        <Button variant="outline" size="lg" className="h-14 flex-1 text-base" onClick={() => setFront((f) => !f)}>Flip</Button>
        <Button size="lg" className="h-14 flex-[2] text-base" disabled={left !== null || !!msg} onClick={() => setLeft(10)}>Start 10 s</Button>
      </div>
    </>
  );
}

function Mark({ prefilled, confirmed, setConfirmed, photo, pts, setPts, markerCm, setMarkerCm, facing, setFacing, onMeasure, onBack }: {
  prefilled: boolean; confirmed: boolean; setConfirmed: (v: boolean) => void;
  photo: HTMLCanvasElement; pts: Partial<Record<Key, Pt>>; setPts: (f: (p: Partial<Record<Key, Pt>>) => Partial<Record<Key, Pt>>) => void;
  markerCm: number; setMarkerCm: (n: number) => void; facing: 1 | -1; setFacing: (f: 1 | -1) => void; onMeasure: () => void; onBack: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const loupe = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 340, h: 450 });
  const drag = useRef<Key | null>(null);
  const [active, setActive] = useState<{ x: number; y: number; sx: number; sy: number } | null>(null);
  const placed = STEPS.filter((s) => pts[s.key]).length;
  const next = STEPS.find((s) => !pts[s.key]);

  useEffect(() => {
    const w = Math.min(wrap.current?.clientWidth ?? 340, 390);
    const maxH = Math.round(window.innerHeight * 0.52);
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
    const mt = P('markerTop'), mb = P('markerBottom');
    g.lineWidth = 2; g.strokeStyle = '#f5c542';
    if (mt && mb) { g.beginPath(); g.moveTo(mt.x, mt.y); g.lineTo(mb.x, mb.y); g.stroke(); }
    STEPS.forEach((s, i) => {
      const p = P(s.key); if (!p) return;
      g.strokeStyle = i < 2 ? '#f5c542' : '#7dd3fc'; g.fillStyle = g.strokeStyle; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(p.x - 9, p.y); g.lineTo(p.x + 9, p.y); g.moveTo(p.x, p.y - 9); g.lineTo(p.x, p.y + 9); g.stroke();
      g.beginPath(); g.arc(p.x, p.y, 2, 0, 7); g.fill();
    });
    // plumb line through the ankle, for orientation
    const an = P('ankle'), tp = P('markerTop'), bt = P('markerBottom');
    if (an && tp && bt) {
      const dx = tp.x - bt.x, dy = tp.y - bt.y;
      g.strokeStyle = 'rgba(255,255,255,0.45)'; g.setLineDash([4, 4]); g.beginPath();
      g.moveTo(an.x - dx * 5, an.y - dy * 5); g.lineTo(an.x + dx * 5, an.y + dy * 5); g.stroke(); g.setLineDash([]);
    }
  }, [pts, size, photo, k]);

  const toImg = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * photo.width, y = ((e.clientY - r.top) / r.height) * photo.height;
    return { x: Math.max(0, Math.min(photo.width, x)), y: Math.max(0, Math.min(photo.height, y)), sx: e.clientX - r.left, sy: e.clientY - r.top };
  };
  const drawLoupe = (p: { x: number; y: number }) => {
    const l = loupe.current; if (!l) return;
    const S = 96, Z = 3, src = S / Z / k * k; // source window in photo pixels: S/Z screen px -> photo px
    const win = (S / Z) / k;
    l.width = S; l.height = S;
    const g = l.getContext('2d')!;
    g.drawImage(photo, p.x - win / 2, p.y - win / 2, win, win, 0, 0, S, S);
    g.strokeStyle = '#f5c542'; g.lineWidth = 1; g.beginPath(); g.moveTo(S / 2, S / 2 - 10); g.lineTo(S / 2, S / 2 + 10); g.moveTo(S / 2 - 10, S / 2); g.lineTo(S / 2 + 10, S / 2); g.stroke();
    void src;
  };
  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const q = toImg(e);
    const near = STEPS.map((s) => ({ s, p: pts[s.key] })).filter((o) => o.p && Math.hypot((o.p.x - q.x) * k, (o.p.y - q.y) * k) < (next && confirmed ? 10 : 26)).sort((a, b) => Math.hypot((a.p!.x - q.x), (a.p!.y - q.y)) - Math.hypot((b.p!.x - q.x), (b.p!.y - q.y)))[0];
    if (near) drag.current = near.s.key;
    else if (next && confirmed) { drag.current = next.key; setPts((p) => ({ ...p, [next.key]: { x: q.x, y: q.y } })); }
    else return;
    setActive(q); drawLoupe(q);
  };
  const move = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const q = toImg(e); const key = drag.current;
    if (key === 'markerTop' || key === 'markerBottom') setConfirmed(true);
    setPts((p) => ({ ...p, [key]: { x: q.x, y: q.y } })); setActive(q); drawLoupe(q);
  };
  const up = () => { drag.current = null; setActive(null); };

  const ok = placed === STEPS.length && markerCm > 0 && confirmed;
  return (
    <>
      <div className="mt-4 flex items-baseline justify-between">
        <h1 className="text-xl font-semibold">{!confirmed ? 'Check the door edge' : next ? next.label : 'All points set'}</h1>
        <span className="text-sm text-muted-foreground">{placed} of {STEPS.length}</span>
      </div>
      <p className="min-h-10 text-sm text-muted-foreground">{!confirmed ? 'The yellow points are where the door edge was last time. Drag them onto the edge if they are off, then confirm.' : next ? next.help : 'Drag any point to fine-tune it. Zoom shows while you drag.'}</p>
      <div ref={wrap} className="relative mt-3 flex justify-center">
        <canvas ref={canvas} style={{ width: size.w, height: size.h, touchAction: 'none' }} className="rounded-lg border" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Photo for marking points" />
        {active && (
          <canvas ref={loupe} className="pointer-events-none absolute size-24 rounded-full border-2 border-white shadow-lg"
            style={{ left: Math.max(0, Math.min(size.w - 96, active.sx - 48)) + (wrap.current ? (wrap.current.clientWidth - size.w) / 2 : 0), top: Math.max(0, active.sy - 130) }} />
        )}
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">Door height
          <input inputMode="decimal" placeholder="cm" value={markerCm || ''} onChange={(e) => setMarkerCm(Number(e.target.value.replace(',', '.')) || 0)} className="w-20 rounded-lg border bg-background px-2 py-2 text-base tabular-nums" aria-label="Door height in centimetres" /> cm
        </label>
        <div className="flex overflow-hidden rounded-lg border text-sm" role="radiogroup" aria-label="Facing">
          {([[-1, 'Facing left'], [1, 'Facing right']] as const).map(([v, l]) => (
            <button key={v} role="radio" aria-checked={facing === v} onClick={() => setFacing(v)} className={cn('px-3 py-2', facing === v && 'bg-foreground text-background')}>{l}</button>
          ))}
        </div>
      </div>
      {!confirmed && <Button variant="outline" size="lg" className="mt-4 h-12 w-full text-base" onClick={() => setConfirmed(true)}>They sit on the edge</Button>}
      {markerCm <= 0 && <p className="mt-3 text-sm text-muted-foreground">Enter your door height in centimetres, measured once from the floor to the top of the inside of the frame.</p>}
      <div className="mt-4 flex gap-3 pb-4">
        <Button variant="outline" size="lg" className="h-14 flex-1 text-base" onClick={placed ? () => { const last = [...STEPS].reverse().find((s) => pts[s.key]); if (last) setPts((p) => { const q = { ...p }; delete q[last.key]; return q; }); } : onBack}>{placed ? 'Undo' : 'Back'}</Button>
        <Button size="lg" className="h-14 flex-[2] text-base" disabled={!ok} onClick={onMeasure}>Measure</Button>
      </div>
    </>
  );
}

function Result({ m, onSave, onDiscard }: { m: ReturnType<typeof measurePosture>; onSave: () => void; onDiscard: () => void }) {
  const prev = useMemo(() => getProfile().postureChecks.at(-1), []);
  const findings = postureFindings(m);
  const ch = prev ? comparePosture({ cva: prev.cva, headOverShoulderCm: prev.headOverShoulderCm, shoulderOverAnkleCm: prev.shoulderOverAnkleCm, warnings: [] }, m) : null;
  const sign = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;
  const bad = Number.isNaN(m.cva);
  return (
    <>
      <h1 className="mt-6 text-[2rem] font-bold leading-tight tracking-tight">Your numbers</h1>
      <p className="text-sm text-muted-foreground">The photo is already deleted. Only these numbers can be saved.</p>
      {bad ? <p className="mt-4">{m.warnings[0]}</p> : (
        <>
          <dl className="mt-5 divide-y border-y">
            {[
              ['Neck angle', `${m.cva.toFixed(1)}°`, ch ? `${sign(ch.cva)}°` : null, ch?.beyondNoise.cva],
              ['Ear in front of shoulder', `${m.headOverShoulderCm.toFixed(1)} cm`, ch ? `${sign(ch.headOverShoulderCm)} cm` : null, ch?.beyondNoise.head],
              ['Shoulder in front of ankle line', `${m.shoulderOverAnkleCm.toFixed(1)} cm`, ch ? `${sign(ch.shoulderOverAnkleCm)} cm` : null, ch?.beyondNoise.shoulder],
            ].map(([l, v, d, real]) => (
              <div key={l as string} className="flex items-baseline justify-between gap-3 py-3">
                <dt>{l}</dt>
                <dd className="text-right"><span className="text-xl font-semibold tabular-nums">{v}</span>{d && <span className={cn('ml-2 text-sm tabular-nums', real ? '' : 'text-muted-foreground')}>{d}{real ? '' : ' (within retake noise)'}</span>}</dd>
              </div>
            ))}
          </dl>
          {m.warnings.length > 0 && <ul className="mt-3 space-y-1 text-sm">{m.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
          <section className="mt-6">
            <h2 className="text-sm text-muted-foreground">What to work on</h2>
            <div className="mt-1 divide-y border-y">
              {findings.map((f) => (
                <div key={f.area} className="py-3">
                  <div className="font-medium">{f.area === 'head' ? 'Head' : 'Shoulders'}</div>
                  <p className="text-sm">{f.text}</p>
                  {f.actions.length > 0 && <p className="mt-1 text-sm text-muted-foreground">Related in the app: {f.actions.join(', ')}.</p>}
                </div>
              ))}
            </div>
          </section>
          <p className="mt-4 text-sm text-muted-foreground">The 50° and 3 cm marks are rough rules of thumb, not published cutoffs. Changes under about {RETAKE_NOISE.cva}° or {RETAKE_NOISE.cm} cm are probably just retake noise (my estimate). Standing in the doorway keeps scale errors small. Take two photos on one day once, to see your own noise. This does not measure the curve of the spine.</p>
        </>
      )}
      <div className="mt-6 flex gap-3 pb-4">
        <Button variant="outline" size="lg" className="h-14 flex-1 text-base" onClick={onDiscard}>Discard</Button>
        <Button size="lg" className="h-14 flex-[2] text-base" disabled={bad} onClick={onSave}>Save numbers</Button>
      </div>
    </>
  );
}
