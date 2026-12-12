import type { LatticeEntry } from './types';
import { floorEntry } from './lattice';

export interface WarmupStep {
  entry: LatticeEntry;
  reps: number;
}

/**
 * Ramp for compound lifts with a working load of at least `minLoad` kg:
 * 50% x8, 70% x5, 85% x3, snapped down to what the equipment can load. Never counted as volume.
 */
export function warmupLadder(
  workingExt: number,
  lattice: LatticeEntry[],
  opts: { compound: boolean; minLoad?: number; steps?: [number, number][] } = { compound: true },
): WarmupStep[] {
  const min = opts.minLoad ?? 20;
  if (!opts.compound || workingExt < min) return [];
  const steps = opts.steps ?? [
    [0.5, 8],
    [0.7, 5],
    [0.85, 3],
  ];
  const out: WarmupStep[] = [];
  for (const [frac, reps] of steps) {
    const entry = floorEntry(lattice, frac * workingExt);
    if (!entry || entry.ext >= workingExt - 1e-9 || entry.ext <= 0) continue;
    if (out.length && out[out.length - 1]!.entry.ext === entry.ext) continue;
    out.push({ entry, reps });
  }
  return out;
}
