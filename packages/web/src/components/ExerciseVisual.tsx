import { useEffect, useState } from 'react';
import { ExerciseAnimationStage, Pose, hasPose } from '@/components/PoseLazy';
import { MEDIA_OF } from '@/lib/exerciseMedia';
import { cn } from '@/lib/utils';

const KEY = 'plateline.visual';
const read = (): 'photo' | '3d' => { try { return localStorage.getItem(KEY) === '3d' ? '3d' : 'photo'; } catch { return 'photo'; } };

/**
 * The exercise guide: a real photo (or GIF) when we have one, the 3D figure otherwise, with a toggle between the two.
 * The choice is remembered. The pictures come through the server's /media route (see server/server.mjs).
 */
export function ExerciseVisual({ id, name, compact = false }: { id: string; name: string; compact?: boolean }) {
  const media = MEDIA_OF[id];
  const has3d = hasPose(id);
  const [mode, setMode] = useState<'photo' | '3d'>(read);
  const [failed, setFailed] = useState(false);
  const [frame, setFrame] = useState(0);
  useEffect(() => setFailed(false), [id]);
  useEffect(() => {
    if (!media || media.s !== 'f' || mode !== 'photo') return;
    const t = setInterval(() => setFrame((f) => 1 - f), 1100);
    return () => clearInterval(t);
  }, [media, mode]);

  const photo = !!media && !failed && (mode === 'photo' || !has3d);
  const three = compact ? <ExerciseAnimationStage id={id} name={name} /> : <Pose id={id} />;
  if (!media || failed) return three;

  const pick = (m: 'photo' | '3d') => { setMode(m); try { localStorage.setItem(KEY, m); } catch { /* ignore */ } };
  return (
    <div className="flex w-full flex-col gap-1.5">
      {has3d && (
        <div className="flex justify-end">
          <div role="group" aria-label="Guide view" className="flex gap-0.5 rounded-lg border bg-background/80 p-0.5 text-[11px] font-medium">
            {(['photo', '3d'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={photo ? m === 'photo' : m === '3d'}
                onClick={() => pick(m)}
                className={cn('rounded-md px-2.5 py-1 transition-colors', (photo ? m === 'photo' : m === '3d') ? 'bg-foreground text-background' : 'text-muted-foreground')}
              >
                {m === 'photo' ? 'Photo' : '3D'}
              </button>
            ))}
          </div>
        </div>
      )}
      {photo ? (
        <div>
          <div className={cn('relative mx-auto isolate overflow-hidden rounded-xl bg-white', media.s === 'f' ? cn('aspect-[3/2] w-full', compact && '[@media(max-height:800px)]:aspect-auto [@media(max-height:800px)]:h-28') : cn('aspect-square w-52 max-w-full dark:bg-card', compact && '[@media(max-height:800px)]:w-28'))}>
            {media.s === 'f' ? (
              [0, 1].map((n) => (
                <img
                  key={n}
                  src={`/media/f/${media.k}/${n}.jpg`}
                  alt={n === 0 ? `${name}: start` : `${name}: end`}
                  loading="lazy"
                  decoding="async"
                  onError={() => setFailed(true)}
                  className={cn('absolute inset-0 size-full object-cover transition-opacity duration-500', frame === n ? 'opacity-100' : 'opacity-0')}
                />
              ))
            ) : (
              <img src={`/media/h/${media.k}.gif`} alt={name} loading="lazy" onError={() => setFailed(true)} className="size-full object-contain dark:invert dark:hue-rotate-180 dark:mix-blend-screen" />
            )}
          </div>
          <p className="mt-1.5 text-center text-[10px] leading-snug text-muted-foreground">
            {media.like && <span className="font-medium">Similar exercise: {media.like}. </span>}
            {media.s === 'f' ? 'Photos: Free Exercise DB (github.com/yuhonas/free-exercise-db)' : 'GIF: exercises-dataset (github.com/hasaneyldrm/exercises-dataset), © Gym visual'}
          </p>
        </div>
      ) : three}
    </div>
  );
}
