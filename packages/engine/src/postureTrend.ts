/**
 * Posture v3: solo, phone-only, trend-first. Pure functions, no I/O.
 * Every number is a within-person trend under one fixed setup, never a clinical angle.
 * See docs/POSTURE_REDESIGN.md for the evidence and the reasoning behind the floors.
 */

export interface Pt { x: number; y: number }

// ---------- small statistics ----------

export function median(nums: readonly number[]): number {
  if (nums.length === 0) return NaN;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** One session = several repeats. The value is their median, the spread is max - min (how repeatable you were). */
export function sessionValue(samples: readonly number[]): { value: number; spread: number } {
  const clean = samples.filter((n) => Number.isFinite(n));
  if (clean.length === 0) return { value: NaN, spread: NaN };
  return { value: median(clean), spread: Math.max(...clean) - Math.min(...clean) };
}

/** Theil-Sen slope (median of pairwise slopes): one bad day cannot flip it. x defaults to the index. */
export function theilSen(ys: readonly number[], xs?: readonly number[]): number {
  const slopes: number[] = [];
  for (let i = 0; i < ys.length; i++) {
    for (let j = i + 1; j < ys.length; j++) {
      const dx = (xs ? xs[j]! - xs[i]! : j - i);
      if (dx !== 0) slopes.push((ys[j]! - ys[i]!) / dx);
    }
  }
  return slopes.length ? median(slopes) : 0;
}

// ---------- the three numbers ----------

export type PostureNumber = 'sacralDeg' | 'headFwdDeg' | 'shoulderFwd';

/**
 * Smallest change that may count as real before we have your own noise.
 * sacralDeg: 4.5 deg MDC95 with an examiner (PMID 27843650), rounded up for self-placement.
 * headFwdDeg: image-rating MDC is 1.3-1.7 deg (PMID 37810069); widened for between-day habitual posture.
 * shoulderFwd: no literature; set from your own data. Experimental.
 */
export const POSTURE_V3_FLOORS: Record<PostureNumber, number> = {
  sacralDeg: 5,
  headFwdDeg: 4,
  shoulderFwd: 0.05,
};

/** All three: a lower number is better (less forward tilt / lean). */
export const POSTURE_V3_LOWER_IS_BETTER = true;

export type TrendStatus = 'building' | 'improving' | 'no_change' | 'worse';

export interface TrendResult {
  status: TrendStatus;
  /** sessions used */
  n: number;
  baseline: number | null;
  current: number | null;
  /** current - baseline */
  delta: number | null;
  /** change must exceed this to count as real */
  noise: number;
  /** Theil-Sen slope per check */
  slope: number;
  /** checks still needed before a call can be made */
  needed: number;
}

/** Residual SD around the Theil-Sen line: your own between-session noise with real drift removed. */
export function personalSd(series: readonly number[]): number {
  if (series.length < 3) return 0;
  const slope = theilSen(series);
  const intercept = median(series.map((v, i) => v - slope * i));
  const res = series.map((v, i) => v - (intercept + slope * i));
  const mean = res.reduce((a, b) => a + b, 0) / res.length;
  return Math.sqrt(res.reduce((a, r) => a + (r - mean) ** 2, 0) / (res.length - 1));
}

/** Noise band: never below the literature floor, widened to your own scatter once there are 3+ sessions. */
export function personalNoise(series: readonly number[], floor: number): number {
  const sd = personalSd(series);
  return Math.max(floor, 1.96 * Math.SQRT2 * sd);
}

export const MIN_SESSIONS_FOR_TREND = 3;

/**
 * series = session values, oldest first. A change is only called real when it is larger than the noise
 * AND the robust slope points the same way. Otherwise: "no clear change yet".
 */
export function trendStatus(series: readonly number[], floor: number, lowerIsBetter = true): TrendResult {
  const vals = series.filter((v) => Number.isFinite(v));
  const n = vals.length;
  const noise = personalNoise(vals, floor);
  if (n < MIN_SESSIONS_FOR_TREND) {
    return { status: 'building', n, baseline: n ? vals[0]! : null, current: n ? vals[n - 1]! : null, delta: null, noise, slope: theilSen(vals), needed: MIN_SESSIONS_FOR_TREND - n };
  }
  const k = Math.min(3, Math.floor(n / 2));
  const baseline = median(vals.slice(0, k));
  const current = median(vals.slice(-k));
  const delta = current - baseline;
  const slope = theilSen(vals);
  let status: TrendStatus = 'no_change';
  if (Math.abs(delta) >= noise && Math.sign(slope) === Math.sign(delta) && slope !== 0) {
    const better = lowerIsBetter ? delta < 0 : delta > 0;
    status = better ? 'improving' : 'worse';
  }
  return { status, n, baseline, current, delta, noise, slope, needed: 0 };
}

// ---------- pelvis: phone inclinometer ----------

/**
 * Tilt of the phone's long axis from vertical, from the accelerometer (accelerationIncludingGravity).
 * Convention (Android Chrome: a phone lying screen-up reads z = +9.8): phone held vertically, top up,
 * with its BACK against the sacrum so the screen faces away from you. Anterior pelvic tilt leans the
 * sacrum forward, so the screen turns upward (z > 0): positive = more anterior tilt.
 */
export function tiltFromGravity(gy: number, gz: number): number {
  return (Math.atan2(gz, gy) * 180) / Math.PI;
}

/** Roll of the screen about its normal, and pitch (lean) of the screen, in degrees, from the same reading. */
export function rollPitchFromGravity(gx: number, gy: number, gz: number): { rollDeg: number; pitchDeg: number } {
  return { rollDeg: (Math.atan2(gx, gy) * 180) / Math.PI, pitchDeg: (Math.atan2(gz, Math.hypot(gx, gy)) * 180) / Math.PI };
}

/** True when the last readings barely moved: range within maxRangeDeg. */
export function isStill(angles: readonly number[], maxRangeDeg = 0.5): boolean {
  if (angles.length < 2) return false;
  return Math.max(...angles) - Math.min(...angles) <= maxRangeDeg;
}

// ---------- neck + shoulders: side view geometry ----------

export interface SideLandmarks {
  ear: Pt;
  shoulder: Pt;
  hip: Pt;
  ankle?: Pt;
}

export interface SideMetrics {
  /** Ear forward of shoulder, degrees from vertical. CVA-like proxy (about 90 - CVA, to the shoulder not C7). Lower is better. */
  headFwdDeg: number;
  /** Shoulder forward of hip as a fraction of torso length. Lower is better. Experimental: confounded by trunk sway. */
  shoulderFwd: number;
  /** ear to ankle height along true vertical, same units as the input points. Used to catch a changed camera distance. */
  bodyHeight?: number;
  warnings: string[];
}

/**
 * Points are in PIXEL units (not normalized) with y growing downward.
 * facing: +1 if the person faces image-right, -1 if image-left.
 * rollDeg: angle by which true up is rotated clockwise in the image (0 = level). pitchDeg: phone lean, + = screen up.
 * Both metrics are scale-free, so camera distance does not matter.
 */
export function sideMetrics(p: SideLandmarks, rollDeg: number, pitchDeg: number, facing: 1 | -1): SideMetrics {
  const warnings: string[] = [];
  if (Math.abs(rollDeg) > 3) warnings.push(`Phone rolled ${Math.round(Math.abs(rollDeg))} degrees.`);
  if (Math.abs(pitchDeg) > 6) warnings.push(`Phone leaned ${Math.round(Math.abs(pitchDeg))} degrees.`);
  const cosPitch = Math.cos((Math.max(-35, Math.min(35, pitchDeg)) * Math.PI) / 180);
  const rad = (rollDeg * Math.PI) / 180;
  const u = { x: Math.sin(rad), y: -Math.cos(rad) }; // true up in the image
  const r = { x: -u.y, y: u.x }; // true right in the image
  const at = (q: Pt) => ({ up: (q.x * u.x + q.y * u.y) / cosPitch, fwd: q.x * r.x * facing + q.y * r.y * facing });
  const e = at(p.ear), s = at(p.shoulder), h = at(p.hip);
  const headFwdDeg = (Math.atan2(e.fwd - s.fwd, e.up - s.up) * 180) / Math.PI;
  const torso = Math.hypot(s.fwd - h.fwd, s.up - h.up);
  const shoulderFwd = torso > 0 ? (s.fwd - h.fwd) / torso : NaN;
  if (e.up <= s.up) warnings.push('Ear is not above the shoulder.');
  if (s.up <= h.up) warnings.push('Shoulder is not above the hip.');
  const out: SideMetrics = { headFwdDeg, shoulderFwd, warnings };
  if (p.ankle) out.bodyHeight = Math.abs(at(p.ear).up - at(p.ankle).up);
  return out;
}

/** Camera distance check: body height within tol of the baseline capture (same camera). */
export function bodyHeightOk(height: number, baseline: number | undefined, tol = 0.05): boolean {
  if (baseline === undefined || baseline <= 0) return true;
  return Math.abs(height - baseline) / baseline <= tol;
}

/** True side view: shoulders overlap horizontally. Separation as a fraction of torso length. */
export function sideViewRatio(leftShoulder: Pt, rightShoulder: Pt, shoulder: Pt, hip: Pt): number {
  const torso = Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y);
  return torso > 0 ? Math.abs(leftShoulder.x - rightShoulder.x) / torso : Infinity;
}

// ---------- plain-language summary ----------

export interface TrendWords { label: string; sentence: string }

export function describeTrend(name: string, unit: string, t: TrendResult, digits = 0): TrendWords {
  const f = (v: number) => Math.abs(v).toFixed(digits);
  if (t.status === 'building') {
    return { label: 'Building baseline', sentence: `${name}: ${t.n} of ${MIN_SESSIONS_FOR_TREND} checks so far. ${t.needed} more before I can say if anything changed.` };
  }
  const d = t.delta ?? 0;
  const dir = d < 0 ? 'less' : 'more';
  const sign = d < 0 ? '-' : '+';
  if (t.status === 'improving') {
    return { label: 'Improving', sentence: `${name}: about ${f(d)}${unit} ${dir} than your baseline. That is bigger than the measurement noise (±${f(t.noise)}${unit}), so it looks real.` };
  }
  if (t.status === 'worse') {
    return { label: 'Worse', sentence: `${name}: about ${f(d)}${unit} ${dir} than your baseline, bigger than the noise (±${f(t.noise)}${unit}). Worth a look at your setup and sleep before you worry.` };
  }
  return { label: 'No clear change', sentence: `${name}: no clear change yet (${sign}${f(d)}${unit}, noise ±${f(t.noise)}${unit}).` };
}
