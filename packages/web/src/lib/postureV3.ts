import { POSTURE_V3_FLOORS, personalNoise, trendStatus, type PostureNumber, type TrendResult } from '@plateline/engine';
import type { PostureRecord } from './profile';

export const V3_NUMBERS: { key: PostureNumber; area: string; name: string; unit: string; digits: number; experimental?: boolean; hint: string }[] = [
  { key: 'sacralDeg', area: 'Pelvis', name: 'Pelvic forward tilt', unit: '°', digits: 1, hint: 'Phone on your lower back. Lower = less forward tilt.' },
  { key: 'headFwdDeg', area: 'Neck', name: 'Head forward lean', unit: '°', digits: 1, hint: 'Ear ahead of shoulder, from the side photo. Lower = better.' },
  { key: 'shoulderFwd', area: 'Shoulders', name: 'Shoulder forward position', unit: '', digits: 2, experimental: true, hint: 'Shoulder ahead of hip, as a share of torso. Experimental.' },
];

export const isV3 = (c: PostureRecord) => c.kind === 'v3';

/** Session values for one number, oldest first, without sessions flagged noisy for that number. */
export function v3Series(checks: readonly PostureRecord[], key: PostureNumber): number[] {
  return checks.filter(isV3).filter((c) => !c.noisy?.includes(key)).map((c) => c[key]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
}

export function v3Trend(checks: readonly PostureRecord[], key: PostureNumber): TrendResult {
  return trendStatus(v3Series(checks, key), POSTURE_V3_FLOORS[key], true);
}

/** A repeat spread above half the noise band means this session was too scattered to trust. */
export function isScattered(checks: readonly PostureRecord[], key: PostureNumber, spread: number | undefined): boolean {
  if (spread === undefined) return false;
  return spread > personalNoise(v3Series(checks, key), POSTURE_V3_FLOORS[key]) / 2;
}

export const firstV3WithCamera = (checks: readonly PostureRecord[]) => checks.find((c) => isV3(c) && c.bodyHeight !== undefined && c.cam);
