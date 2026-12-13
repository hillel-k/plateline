import { Camera, ChevronLeft, Trash2 } from 'lucide-react';
import { postureFindings } from '@plateline/engine';
import { Spark } from '@/components/Spark';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { daysSincePostureCheck, POSTURE_INTERVAL_DAYS, updateProfile, type Profile } from '@/lib/profile';
import { cn } from '@/lib/utils';

export function PosturePage({
  profile,
  onNewCheck,
  onPelvicRoutine,
  onBack,
}: {
  profile: Profile;
  onNewCheck: () => void;
  onPelvicRoutine?: () => void;
  onBack?: () => void;
}) {
  const checks = profile.postureChecks;
  const last = checks.at(-1);
  const prev = checks.length >= 2 ? checks[checks.length - 2] : undefined;
  const days = daysSincePostureCheck(profile);

  const lastSh = last ? (last.shoulderOverHipCm ?? last.shoulderOverAnkleCm ?? 0) : 0;
  const prevSh = prev ? (prev.shoulderOverHipCm ?? prev.shoulderOverAnkleCm) : undefined;
  const delta = (a: number, b: number | undefined, u: string) =>
    b === undefined ? '' : ` (${a - b > 0 ? '+' : a - b < 0 ? '−' : ''}${Math.abs(Math.round((a - b) * 10) / 10)}${u})`;

  const findings = last
    ? postureFindings({
        cva: last.cva,
        headOverShoulderCm: last.headOverShoulderCm,
        shoulderOverHipCm: lastSh,
        headOverShoulderRatio: last.headOverShoulderRatio ?? 0,
        shoulderOverHipRatio: last.shoulderOverHipRatio ?? 0,
        warnings: [],
      })
    : [];

  const removeCheck = (idx: number) => {
    updateProfile((p) => ({
      postureChecks: p.postureChecks.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div className="flex h-full flex-col">
      <main className={cn('flex-1 overflow-y-auto px-5 pb-8', onBack ? 'pt-[max(0.75rem,env(safe-area-inset-top))]' : 'pt-[max(1.25rem,env(safe-area-inset-top))]')}>
        {onBack && (
          <button
            onClick={onBack}
            className="-ml-2 flex items-center gap-1 py-2 pr-3 text-sm text-muted-foreground active:text-foreground"
          >
            <ChevronLeft className="size-4" />
            Back
          </button>
        )}

        <div className="mt-2 flex items-baseline justify-between gap-3">
          <h1 className="text-[2rem] font-bold leading-tight tracking-tight">Posture</h1>
          <span className="text-sm text-muted-foreground">
            {days === null ? 'No checks yet' : days === 0 ? 'Checked today' : `${days}d ago`}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          {days === null
            ? 'Take a quick waist-up side photo to set your baseline.'
            : days >= POSTURE_INTERVAL_DAYS
              ? 'A weekly check is due.'
              : `Next check in ${POSTURE_INTERVAL_DAYS - days} day${POSTURE_INTERVAL_DAYS - days === 1 ? '' : 's'}.`}
        </p>

        <Button size="lg" className="mt-4 h-12 w-full gap-2 text-base" onClick={onNewCheck}>
          <Camera className="size-4" />
          {last ? 'New posture check' : 'Start posture check'}
        </Button>

        {last ? (
          <>
            <section className="mt-6" aria-label="Latest posture metrics">
              <h2 className="mb-1 text-sm text-muted-foreground">Latest check · {new Date(last.date).toLocaleDateString()}</h2>
              <div className="divide-y border-y">
                {[
                  { label: 'Neck angle', val: `${last.cva.toFixed(0)}°`, healthy: last.cva >= 50, target: 'Healthy: 50°+', d: delta(last.cva, prev?.cva, '°') },
                  { label: 'Head over shoulder', val: `${last.headOverShoulderCm.toFixed(1)} cm`, healthy: last.headOverShoulderCm <= 3, target: 'Healthy: 0–3 cm', d: delta(last.headOverShoulderCm, prev?.headOverShoulderCm, ' cm') },
                  { label: last.shoulderOverHipCm !== undefined ? 'Shoulder over hip' : 'Shoulder over ankle', val: `${lastSh.toFixed(1)} cm`, healthy: lastSh <= 3, target: 'Healthy: 0–3 cm', d: delta(lastSh, prevSh, ' cm') },
                ].map((m) => (
                  <div key={m.label} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <div className="font-medium">{m.label}</div>
                      <div className="text-xs text-muted-foreground">{m.target}</div>
                    </div>
                    <div className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <span className="text-lg font-semibold tabular-nums">{m.val}</span>
                        <Badge variant={m.healthy ? 'secondary' : 'outline'} className={m.healthy ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                          {m.healthy ? 'Healthy' : 'Forward'}
                        </Badge>
                      </div>
                      {m.d && <div className="text-xs tabular-nums text-muted-foreground">{m.d.trim()} vs prev</div>}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {checks.length >= 2 && (
              <section className="mt-6" aria-label="Posture trends">
                <h2 className="mb-2 text-sm text-muted-foreground">Trends ({checks.length} checks)</h2>
                <div className="space-y-4 rounded-lg border p-3.5">
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                      <span>Neck angle (higher is better)</span>
                      <span className="tabular-nums">{checks[0]!.cva.toFixed(0)}° → {last.cva.toFixed(0)}°</span>
                    </div>
                    <Spark values={checks.map((c) => c.cva)} />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                      <span>Head over shoulder (lower is better)</span>
                      <span className="tabular-nums">{checks[0]!.headOverShoulderCm.toFixed(1)} → {last.headOverShoulderCm.toFixed(1)} cm</span>
                    </div>
                    <Spark values={checks.map((c) => c.headOverShoulderCm)} />
                  </div>
                </div>
              </section>
            )}

            <section className="mt-6" aria-label="What to focus on">
              <h2 className="mb-1 text-sm text-muted-foreground">What to work on</h2>
              <div className="divide-y border-y">
                {findings.map((f) => (
                  <div key={f.area} className="py-3">
                    <div className="font-medium">{f.area === 'head' ? 'Head' : 'Shoulders'}</div>
                    <p className="text-sm">{f.text}</p>
                    {f.actions.length > 0 && <p className="mt-1 text-sm text-muted-foreground">In the app: {f.actions.join(', ')}.</p>}
                  </div>
                ))}
              </div>
            </section>

            <section className="mt-6" aria-label="Check history">
              <h2 className="mb-1 text-sm text-muted-foreground">History</h2>
              <ul className="divide-y border-y text-sm">
                {[...checks].reverse().map((c, revIdx) => {
                  const origIdx = checks.length - 1 - revIdx;
                  const sh = c.shoulderOverHipCm ?? c.shoulderOverAnkleCm ?? 0;
                  return (
                    <li key={`${c.date}-${origIdx}`} className="flex items-center justify-between gap-3 py-3">
                      <div>
                        <div className="font-medium">{new Date(c.date).toLocaleDateString()}</div>
                        <div className="text-xs tabular-nums text-muted-foreground">
                          Neck {c.cva.toFixed(0)}° · Head {c.headOverShoulderCm.toFixed(1)} cm · Shoulder {sh.toFixed(1)} cm
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeCheck(origIdx)}
                        aria-label="Delete check"
                        className="-mr-2 p-2 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          </>
        ) : (
          <div className="mt-6 rounded-lg border p-4 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Healthy targets</p>
            <ul className="mt-2 space-y-1">
              <li>• Neck angle (CVA): 50° or higher</li>
              <li>• Head over shoulder: 0–3 cm</li>
              <li>• Shoulder over hip: 0–3 cm</li>
            </ul>
          </div>
        )}

        {onPelvicRoutine && (
          <section className="mt-6 rounded-lg border p-4" aria-label="Anterior pelvic tilt routine">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-medium">Anterior pelvic tilt routine</h2>
              <span className="text-xs text-muted-foreground">~5 min · 3×/wk</span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Pelvic tilt isn’t measured by the camera because clothes hide hip landmarks. This optional routine pairs posterior-tilt hip flexor stretching with banded glute and deep-core control.
            </p>
            <Button variant="outline" size="sm" className="mt-3 w-full" onClick={onPelvicRoutine}>
              Start pelvic tilt routine
            </Button>
          </section>
        )}
      </main>
    </div>
  );
}
