import type { SetType } from './types';
import type { ExerciseMuscle } from './catalog';
import { cfgOf, type EngineConfig } from './config';

export interface VolumeSet {
  exerciseId: string;
  type: SetType;
  partial?: boolean;
  rir?: number | null;
  /** Drop / myo clusters share a groupId and count once. */
  groupId?: string;
}

export interface VolumeOptions {
  /** Opt-in secondary metric: sets logged at RIR >= 5 count half. Off by default. */
  effortWeighted?: boolean;
  cfg?: Partial<EngineConfig>;
}

/**
 * Hard sets per muscle. Primary = 1.0, secondary = 0.5 (configurable convention),
 * warm-ups = 0, a drop / myo cluster = one set, partial sets count half.
 */
export function weeklyVolume(
  sets: VolumeSet[],
  musclesOf: (exerciseId: string) => ExerciseMuscle[],
  opts: VolumeOptions = {},
): Record<string, number> {
  const c: EngineConfig = cfgOf(opts.cfg);
  const out: Record<string, number> = {};
  const seen = new Set<string>();
  for (const s of sets) {
    if (s.type === 'warmup') continue;
    if ((s.type === 'drop' || s.type === 'myo') && s.groupId) {
      const key = `${s.exerciseId}|${s.groupId}`;
      if (seen.has(key)) continue;
      seen.add(key);
    }
    let w = s.partial ? c.partialWeight : 1;
    if (opts.effortWeighted && s.rir != null && s.rir >= 5) w *= 0.5;
    for (const m of musclesOf(s.exerciseId)) {
      const mw = m.weight ?? (m.role === 'primary' ? c.primaryWeight : c.secondaryWeight);
      out[m.muscle] = Math.round(((out[m.muscle] ?? 0) + w * mw) * 1000) / 1000;
    }
  }
  return out;
}
