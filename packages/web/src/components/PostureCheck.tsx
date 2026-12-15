import { useMemo, useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PelvisTiltStep, type PelvisResult } from '@/components/PelvisTiltStep';
import { PostureManual } from '@/components/PostureManual';
import { SideBurstStep, type SideResult } from '@/components/SideBurstStep';
import { haptic } from '@/lib/haptics';
import { getProfile, updateProfile, type PostureRecord } from '@/lib/profile';
import { saveMirrorPhoto } from '@/lib/postureMirror';
import { V3_NUMBERS, firstV3WithCamera, isScattered } from '@/lib/postureV3';
import type { PostureNumber } from '@plateline/engine';

type Step = 'intro' | 'pelvis' | 'side' | 'review' | 'manual';

/** Posture check v3: pelvis (phone on the sacrum) then a hands-free side photo burst. About 3 minutes, alone. */
export function PostureCheck({ onExit }: { onExit: () => void }) {
  const checks = useMemo(() => getProfile().postureChecks, []);
  const first = useMemo(() => firstV3WithCamera(checks), [checks]);
  const ghostId = useMemo(() => [...checks].reverse().find((c) => c.mirrorPhotoId)?.mirrorPhotoId, [checks]);
  const [step, setStep] = useState<Step>('intro');
  const [pelvis, setPelvis] = useState<PelvisResult | null>(null);
  const [side, setSide] = useState<SideResult | null>(null);
  const [saving, setSaving] = useState(false);

  if (step === 'manual') return <PostureManual onExit={onExit} />;

  const back = () => (step === 'intro' ? onExit() : step === 'pelvis' ? setStep('intro') : step === 'side' ? setStep('pelvis') : setStep('side'));
  const title = { intro: 'Posture check', pelvis: '1 · Pelvis', side: '2 · Side photo', review: 'Review' }[step];

  const scatter: Partial<Record<PostureNumber, boolean>> = {
    sacralDeg: isScattered(checks, 'sacralDeg', pelvis?.spread),
    headFwdDeg: isScattered(checks, 'headFwdDeg', side?.headFwdSpread),
    shoulderFwd: isScattered(checks, 'shoulderFwd', side?.shoulderFwdSpread),
  };

  const save = async () => {
    if (saving || (!pelvis && !side)) return;
    setSaving(true);
    try {
      const mirrorPhotoId = side ? await saveMirrorPhoto(side.blob) : undefined;
      const noisy = (Object.keys(scatter) as PostureNumber[]).filter((k) => scatter[k]);
      const rec: PostureRecord = {
        date: new Date().toISOString(),
        kind: 'v3',
        ...(pelvis ? { sacralDeg: pelvis.value, sacralSpread: pelvis.spread } : {}),
        ...(side ? { headFwdDeg: side.headFwdDeg, headFwdSpread: side.headFwdSpread, shoulderFwd: side.shoulderFwd, shoulderFwdSpread: side.shoulderFwdSpread, bodyHeight: side.bodyHeight, cam: side.cam } : {}),
        ...(noisy.length ? { noisy } : {}),
        mirrorPhotoId,
      };
      updateProfile((p) => ({ postureChecks: [...p.postureChecks, rec] }));
      haptic(40);
      onExit();
    } finally { setSaving(false); }
  };

  const val = (k: PostureNumber) => (k === 'sacralDeg' ? pelvis?.value : k === 'headFwdDeg' ? side?.headFwdDeg : side?.shoulderFwd);
  const spr = (k: PostureNumber) => (k === 'sacralDeg' ? pelvis?.spread : k === 'headFwdDeg' ? side?.headFwdSpread : side?.shoulderFwdSpread);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-2 border-b px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button onClick={back} aria-label="Back" className="-ml-2 p-2 text-muted-foreground"><ArrowLeft className="size-5" /></button>
        <h1 className="text-lg font-semibold">{title}</h1>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        {step === 'intro' && (
          <div className="space-y-5">
            <p className="text-sm">Two quick steps, about 3 minutes, no helper needed. Same setup every time so your numbers can be compared with yourself.</p>
            <section className="space-y-2 rounded-xl border p-4 text-sm">
              <h2 className="font-medium">One-time setup</h2>
              <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
                <li>Trace your bare feet on the floor with tape, about 1.5 m from a plain wall, side-on to where the phone will stand.</li>
                <li>Mark a phone spot with tape (shelf, chair or books): upright, about 2 m away, chest height.</li>
                <li>Stick a dot on the wall at eye level to look at.</li>
                <li>Check at the same time of day (morning, before training), in a tight top or shirtless, barefoot.</li>
              </ul>
            </section>
            <Button className="w-full" onClick={() => setStep('pelvis')}>Start</Button>
            <Button variant="link" className="w-full" onClick={() => setStep('manual')}>Manual extras (old wall, floor and hold tests)</Button>
            <p className="text-xs text-muted-foreground">These are personal trends under one setup, not clinical angles. Real change needs a few weeks.</p>
          </div>
        )}
        {step === 'pelvis' && <PelvisTiltStep onDone={(r) => { setPelvis(r); setStep('side'); }} onSkip={() => setStep('side')} />}
        {step === 'side' && (
          <SideBurstStep
            baseline={first ? { bodyHeight: first.bodyHeight, cam: first.cam } : undefined}
            ghostPhotoId={ghostId}
            onDone={(r) => { setSide(r); setStep('review'); }}
            onSkip={() => setStep('review')}
          />
        )}
        {step === 'review' && (
          <div className="space-y-4">
            {!pelvis && !side && <p className="text-sm text-muted-foreground">Nothing measured yet. Go back and do at least one step.</p>}
            {V3_NUMBERS.map((n) => {
              const v = val(n.key);
              if (v === undefined) return null;
              return (
                <div key={n.key} className="flex items-center justify-between rounded-xl border px-4 py-3">
                  <div>
                    <div className="text-sm font-medium">{n.area}{n.experimental ? ' · experimental' : ''}</div>
                    <div className="text-xs text-muted-foreground">repeat spread {spr(n.key)?.toFixed(n.digits)}{n.unit}{scatter[n.key] ? ' · scattered, will not count toward the trend' : ''}</div>
                  </div>
                  <div className="text-xl font-semibold tabular-nums">{v.toFixed(n.digits)}{n.unit}</div>
                </div>
              );
            })}
            {side && !first && <p className="text-xs text-muted-foreground">This check sets your baseline for the camera distance. Next time, keep the phone on the same mark.</p>}
            {side && !side.levelChecked && <p className="text-xs text-amber-500">The phone level was not checked on this device, so the photo numbers are less reliable.</p>}
            <Button className="w-full" disabled={saving || (!pelvis && !side)} onClick={() => void save()}><Check className="size-4" /> Save check</Button>
            <Button variant="link" className="w-full" onClick={() => setStep('pelvis')}>Redo</Button>
          </div>
        )}
      </main>
    </div>
  );
}
