/**
 * Non-invasive home posture check logic using validated physical field measures,
 * ordinal mobility screening, and postural muscle endurance timers.
 * Replaces 2D clothed camera angles (whose ±4-5° retake noise exceeds ~3° 8-week gains)
 * with wall/floor distance metrics (cm), Wall Angel contact scoring (0-3), and hold timers (s).
 */

export type WallAngelScore = 0 | 1 | 2 | 3;

export interface PostureAssessmentInput {
  /** Tragus-to-wall distance in relaxed tall stance against wall (cm). */
  ttwNaturalCm?: number;
  /** Tragus-to-wall distance with gentle active chin-tuck (cm). */
  ttwRetractedCm?: number;
  /** Occiput-to-wall gap (cm; 0 when back of head touches wall comfortably). */
  owdCm?: number;
  /** Supine posterior acromion-to-floor distance, left shoulder (cm). */
  acromionFloorLeftCm?: number;
  /** Supine posterior acromion-to-floor distance, right shoulder (cm). */
  acromionFloorRightCm?: number;
  /** Wall Angel ordinal contact score (0..3). */
  wallAngelScore?: WallAngelScore;
  /** Forearm front plank hold with posterior pelvic tilt until form break (s). */
  plankSec?: number;
  /** Prone Y / wall scapular endurance hold until form break (s). */
  scapHoldSec?: number;
  /** Optional supine deep neck flexor chin-tuck hold (s). */
  dnftSec?: number;
}

export interface PostureBatterySummary extends PostureAssessmentInput {
  /** Difference between natural and chin-tucked TTW (cm): separates habit vs stiffness. */
  ttwHabitGapCm?: number;
  /** Mean of entered left/right supine acromion-to-floor distances (cm). */
  acromionMeanCm?: number;
  /** Side-to-side difference in supine acromion height (cm), if both entered. */
  acromionAsymCm?: number;
  /** Number of domains completed in this check (structural, mobility, endurance). */
  completedCount: number;
  warnings: string[];
}

/** Minimum Detectable Change (MDC / LoA) & screening gates from clinical literature. */
export const POSTURE_THRESHOLDS = {
  /** Tudini et al. (2022, PMID 32466740): TTW test-retest LoA ~ +/-2.4-2.6 cm. */
  ttwMdcCm: 2.5,
  /** Amatachaya et al. (2016, PMID 30931535): OWD/C7WD MDC95 ~ 1.9-2.1 cm. */
  owdMdcCm: 2.0,
  /** Wiyanad et al. (2018, PMID 30278361): OWD >= 6.5 cm hyperkyphosis screen cutoff. */
  owdScreenFlagCm: 6.5,
  /** Borrowed floor: Rosa et al. (2016, PMID 26982455) report ~1.13-1.14 cm MDC for pec minor length, not for acromion-to-floor, so treat this as a rough floor only. */
  acromionMdcCm: 1.2,
  /** Edmondston et al. (2008, PMID 18558277): Scapular muscle endurance MDC = 30.1 s. */
  scapHoldMdcSec: 30,
  /** Lourenco et al. (2016, PMID 27368756): Deep neck flexor endurance MDC95 = 19.15 s. */
  dnftMdcSec: 19,
  /** Forearm plank (De Blaiser 2018, PMID 28658472): require >= 15% and >= 8 s to beat noise. */
  plankMinPct: 0.15,
  plankMinFloorSec: 8,
} as const;

const round1 = (n: number) => Math.round(n * 10) / 10;
const validNonNeg = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const validIntNonNeg = (v: unknown): v is number => validNonNeg(v) && Math.round(v) >= 0;

/** Convert a count of stacked uniform playing cards under the shoulder tip (~0.32 mm/card) to cm. */
export function cardsToCm(cards: number, cardThicknessMm = 0.32): number {
  if (!Number.isFinite(cards) || cards <= 0) return 0;
  return round1((cards * cardThicknessMm) / 10);
}

export function measurePostureBattery(input: PostureAssessmentInput): PostureBatterySummary {
  const warnings: string[] = [];
  const ttwNaturalCm = validNonNeg(input.ttwNaturalCm) ? round1(input.ttwNaturalCm) : undefined;
  const ttwRetractedCm = validNonNeg(input.ttwRetractedCm) ? round1(input.ttwRetractedCm) : undefined;
  const owdCm = validNonNeg(input.owdCm) ? round1(input.owdCm) : undefined;
  const acromionFloorLeftCm = validNonNeg(input.acromionFloorLeftCm) ? round1(input.acromionFloorLeftCm) : undefined;
  const acromionFloorRightCm = validNonNeg(input.acromionFloorRightCm) ? round1(input.acromionFloorRightCm) : undefined;
  const wallAngelScore =
    input.wallAngelScore === 0 || input.wallAngelScore === 1 || input.wallAngelScore === 2 || input.wallAngelScore === 3
      ? input.wallAngelScore
      : undefined;
  const plankSec = validIntNonNeg(input.plankSec) && input.plankSec > 0 ? Math.round(input.plankSec) : undefined;
  const scapHoldSec = validIntNonNeg(input.scapHoldSec) && input.scapHoldSec > 0 ? Math.round(input.scapHoldSec) : undefined;
  const dnftSec = validIntNonNeg(input.dnftSec) && input.dnftSec > 0 ? Math.round(input.dnftSec) : undefined;

  let ttwHabitGapCm: number | undefined;
  if (ttwNaturalCm !== undefined && ttwRetractedCm !== undefined) {
    ttwHabitGapCm = round1(ttwNaturalCm - ttwRetractedCm);
    if (ttwRetractedCm > ttwNaturalCm + 0.5) {
      warnings.push('Chin-tucked Tragus-to-Wall is larger than relaxed standing. Pull straight back without tipping your chin up.');
    }
  }

  let acromionMeanCm: number | undefined;
  let acromionAsymCm: number | undefined;
  if (acromionFloorLeftCm !== undefined && acromionFloorRightCm !== undefined) {
    acromionMeanCm = round1((acromionFloorLeftCm + acromionFloorRightCm) / 2);
    acromionAsymCm = round1(Math.abs(acromionFloorLeftCm - acromionFloorRightCm));
  } else if (acromionFloorLeftCm !== undefined) {
    acromionMeanCm = acromionFloorLeftCm;
  } else if (acromionFloorRightCm !== undefined) {
    acromionMeanCm = acromionFloorRightCm;
  }

  if (owdCm !== undefined && owdCm >= POSTURE_THRESHOLDS.owdScreenFlagCm) {
    warnings.push(`Occiput-to-wall gap is ${owdCm.toFixed(1)} cm (>= 6.5 cm screening cutoff). Focus on thoracic extension, and consult a physiotherapist if rigid or painful.`);
  }

  const completedCount = [
    ttwNaturalCm !== undefined || ttwRetractedCm !== undefined || owdCm !== undefined,
    acromionMeanCm !== undefined,
    wallAngelScore !== undefined,
    plankSec !== undefined,
    scapHoldSec !== undefined,
    dnftSec !== undefined,
  ].filter(Boolean).length;

  return {
    ttwNaturalCm,
    ttwRetractedCm,
    owdCm,
    acromionFloorLeftCm,
    acromionFloorRightCm,
    wallAngelScore,
    plankSec,
    scapHoldSec,
    dnftSec,
    ttwHabitGapCm,
    acromionMeanCm,
    acromionAsymCm,
    completedCount,
    warnings,
  };
}

export interface PostureFinding {
  area: 'neck' | 'shoulders' | 'thoracic' | 'core';
  status: 'ok' | 'focus' | 'caution';
  text: string;
  actions: string[];
}

export function postureFindings(s: PostureBatterySummary): PostureFinding[] {
  const out: PostureFinding[] = [];

  if (s.ttwNaturalCm !== undefined || s.dnftSec !== undefined) {
    const habitGap = s.ttwHabitGapCm;
    const lowDnft = s.dnftSec !== undefined && s.dnftSec < 25;
    if (habitGap !== undefined && habitGap >= 2.0) {
      out.push({
        area: 'neck',
        status: 'focus',
        text: `Tragus-to-wall drops ${habitGap.toFixed(1)} cm when you gently tuck your chin (${s.ttwNaturalCm?.toFixed(1)} → ${s.ttwRetractedCm?.toFixed(1)} cm) — mobility is there, so the gap is mainly postural habit and neck endurance.`,
        actions: ['Chin tuck holds (5 min mobility)', 'Prone Y / Cobra upper-back work', 'Seated external rotation & rows'],
      });
    } else if (s.ttwNaturalCm !== undefined && s.ttwRetractedCm !== undefined && s.ttwRetractedCm > 13 && habitGap !== undefined && habitGap < 1.5) {
      out.push({
        area: 'neck',
        status: 'focus',
        text: `Tragus stays ${s.ttwRetractedCm.toFixed(1)} cm from the wall even tucked — upper thoracic stiffness is limiting head retraction.`,
        actions: ['Thoracic extension over foam roll/bench', 'Wall Angels overhead', 'Chin tucks & deep neck flexor holds'],
      });
    } else if (lowDnft) {
      out.push({
        area: 'neck',
        status: 'focus',
        text: `Chin-tuck endurance is ${s.dnftSec} s (adult norm ~30–40 s).`,
        actions: ['Add supine chin-tuck holds to warm-ups'],
      });
    } else {
      out.push({
        area: 'neck',
        status: 'ok',
        text: s.ttwNaturalCm !== undefined
          ? `Tragus-to-wall is ${s.ttwNaturalCm.toFixed(1)} cm${s.ttwRetractedCm !== undefined ? ` (${s.ttwRetractedCm.toFixed(1)} cm tucked)` : ''}. Retest in 4 weeks (real change >= 2.5 cm).`
          : `Deep neck flexor hold is ${s.dnftSec} s.`,
        actions: [],
      });
    }
  }

  if (s.acromionMeanCm !== undefined) {
    const elevated = s.acromionMeanCm >= 5.0;
    out.push(elevated
      ? {
          area: 'shoulders',
          status: 'focus',
          text: `Supine shoulder-to-floor averages ${s.acromionMeanCm.toFixed(1)} cm${s.acromionAsymCm && s.acromionAsymCm >= 1.2 ? ` (${s.acromionAsymCm.toFixed(1)} cm side difference)` : ''}, suggesting tight anterior shoulders or forward scapular tilt.`,
          actions: ['Doorway pec stretch (20–30 s per side)', 'Side-lying external rotation & face pulls', 'Scap push-ups & Prone Y-raises'],
        }
      : {
          area: 'shoulders',
          status: 'ok',
          text: `Supine shoulder-to-floor averages ${s.acromionMeanCm.toFixed(1)} cm. Real change shows once delta reaches >= 1.2 cm.`,
          actions: [],
        });
  }

  if (s.wallAngelScore !== undefined || s.scapHoldSec !== undefined || (s.owdCm !== undefined && s.owdCm >= POSTURE_THRESHOLDS.owdScreenFlagCm)) {
    const owdFlag = s.owdCm !== undefined && s.owdCm >= POSTURE_THRESHOLDS.owdScreenFlagCm;
    const limitedAngel = s.wallAngelScore !== undefined && s.wallAngelScore <= 1;
    const lowScap = s.scapHoldSec !== undefined && s.scapHoldSec < 40;
    if (owdFlag) {
      out.push({
        area: 'thoracic',
        status: 'caution',
        text: `Occiput-to-wall distance is ${s.owdCm!.toFixed(1)} cm (>= 6.5 cm kyphosis screen cutoff). Prioritize thoracic extension and back extensors without forcing overhead range.`,
        actions: ['Foam-roller / bench thoracic extension', 'Prone cobra & reverse snow angels', 'Medical/physio check if curve feels rigid or painful'],
      });
    } else if (limitedAngel || lowScap) {
      const bits: string[] = [];
      if (s.wallAngelScore !== undefined) bits.push(`Wall Angel level ${s.wallAngelScore}/3`);
      if (s.scapHoldSec !== undefined) bits.push(`Scapular hold ${s.scapHoldSec} s`);
      out.push({
        area: 'thoracic',
        status: 'focus',
        text: `${bits.join(' · ')} shows room to build overhead thoracic extension and lower-trap stamina.`,
        actions: ['Wall Angels & thoracic extension before pressing', 'Prone Y / W raises & chest-supported rows'],
      });
    } else {
      const bits: string[] = [];
      if (s.wallAngelScore !== undefined) bits.push(`Wall Angel ${s.wallAngelScore}/3`);
      if (s.scapHoldSec !== undefined) bits.push(`Scapular hold ${s.scapHoldSec} s`);
      out.push({
        area: 'thoracic',
        status: 'ok',
        text: `${bits.join(' · ')}. Keep building rowing and lower-trap capacity.`,
        actions: [],
      });
    }
  }

  if (s.plankSec !== undefined) {
    const shortPlank = s.plankSec < 45;
    out.push(shortPlank
      ? {
          area: 'core',
          status: 'focus',
          text: `Posterior-tilt plank hold is ${s.plankSec} s. Anti-extension core endurance helps control pelvic tilt under fatigue.`,
          actions: ['Dead bugs & RKC / PPT planks in workouts', 'Banded glute bridges (glute max + abductor drive)', 'Hip-flexor stretch with tucked pelvis'],
        }
      : {
          area: 'core',
          status: 'ok',
          text: `Posterior-tilt plank hold is ${s.plankSec} s. Keep progressing anti-extension core and glute strength.`,
          actions: [],
        });
  }

  return out;
}

export type PostureMetricKey =
  | 'ttwNaturalCm'
  | 'ttwRetractedCm'
  | 'owdCm'
  | 'acromionMeanCm'
  | 'wallAngelScore'
  | 'plankSec'
  | 'scapHoldSec'
  | 'dnftSec';

export interface PostureDelta {
  key: PostureMetricKey;
  label: string;
  unit: 'cm' | 's' | 'pts';
  prev: number;
  cur: number;
  delta: number;
  improved: boolean;
  beyondNoise: boolean;
}

export function comparePostureAssessments(prev: PostureBatterySummary, cur: PostureBatterySummary): PostureDelta[] {
  const specs: {
    key: PostureMetricKey;
    label: string;
    unit: 'cm' | 's' | 'pts';
    lowerIsBetter: boolean;
    mdc: (p: number) => number;
  }[] = [
    { key: 'ttwNaturalCm', label: 'Tragus-to-wall (relaxed)', unit: 'cm', lowerIsBetter: true, mdc: () => POSTURE_THRESHOLDS.ttwMdcCm },
    { key: 'ttwRetractedCm', label: 'Tragus-to-wall (tucked)', unit: 'cm', lowerIsBetter: true, mdc: () => POSTURE_THRESHOLDS.ttwMdcCm },
    { key: 'owdCm', label: 'Occiput-to-wall', unit: 'cm', lowerIsBetter: true, mdc: () => POSTURE_THRESHOLDS.owdMdcCm },
    { key: 'acromionMeanCm', label: 'Shoulder-to-floor (avg)', unit: 'cm', lowerIsBetter: true, mdc: () => POSTURE_THRESHOLDS.acromionMdcCm },
    { key: 'wallAngelScore', label: 'Wall Angel level', unit: 'pts', lowerIsBetter: false, mdc: () => 1 },
    {
      key: 'plankSec',
      label: 'Plank hold',
      unit: 's',
      lowerIsBetter: false,
      mdc: (p) => Math.max(POSTURE_THRESHOLDS.plankMinFloorSec, Math.round(p * POSTURE_THRESHOLDS.plankMinPct)),
    },
    { key: 'scapHoldSec', label: 'Scapular / Y hold', unit: 's', lowerIsBetter: false, mdc: () => POSTURE_THRESHOLDS.scapHoldMdcSec },
    { key: 'dnftSec', label: 'Chin-tuck hold', unit: 's', lowerIsBetter: false, mdc: () => POSTURE_THRESHOLDS.dnftMdcSec },
  ];

  const out: PostureDelta[] = [];
  for (const sp of specs) {
    const a = prev[sp.key];
    const b = cur[sp.key];
    if (typeof a !== 'number' || typeof b !== 'number') continue;
    const rawDelta = sp.unit === 'cm' ? round1(b - a) : Math.round(b - a);
    const mdc = sp.mdc(a);
    const improved = sp.lowerIsBetter ? rawDelta < 0 : rawDelta > 0;
    const beyondNoise = Math.abs(rawDelta) >= mdc;
    out.push({ key: sp.key, label: sp.label, unit: sp.unit, prev: a, cur: b, delta: rawDelta, improved, beyondNoise });
  }
  return out;
}
