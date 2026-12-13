import { describe, expect, it } from 'vitest';
import {
  cardsToCm,
  comparePostureAssessments,
  measurePostureBattery,
  POSTURE_THRESHOLDS,
  postureFindings,
} from '../src';

describe('measurePostureBattery', () => {
  it('computes habit gap and mean/asymmetry acromion distance cleanly', () => {
    const res = measurePostureBattery({
      ttwNaturalCm: 14.5,
      ttwRetractedCm: 11.2,
      owdCm: 0,
      acromionFloorLeftCm: 5.8,
      acromionFloorRightCm: 4.4,
      wallAngelScore: 2,
      plankSec: 62,
      scapHoldSec: 45,
      dnftSec: 32,
    });
    expect(res.ttwHabitGapCm).toBeCloseTo(3.3, 1);
    expect(res.acromionMeanCm).toBeCloseTo(5.1, 1);
    expect(res.acromionAsymCm).toBeCloseTo(1.4, 1);
    expect(res.completedCount).toBe(6);
    expect(res.warnings).toHaveLength(0);
  });

  it('flags retracted TTW larger than natural and OWD >= 6.5 cm screening cutoff', () => {
    const res = measurePostureBattery({
      ttwNaturalCm: 12,
      ttwRetractedCm: 13.5,
      owdCm: 7.0,
    });
    expect(res.warnings.join(' ')).toMatch(/larger than relaxed/i);
    expect(res.warnings.join(' ')).toMatch(/6\.5 cm/);
  });

  it('converts card stacks into cm consistently', () => {
    expect(cardsToCm(52)).toBeCloseTo(1.7, 1);
    expect(cardsToCm(0)).toBe(0);
  });
});

describe('postureFindings and MDC noise gating', () => {
  it('identifies habitual FHP vs rounded shoulders vs low plank without fake degrees', () => {
    const s = measurePostureBattery({
      ttwNaturalCm: 15.0,
      ttwRetractedCm: 11.5,
      acromionFloorLeftCm: 6.0,
      acromionFloorRightCm: 5.6,
      wallAngelScore: 1,
      plankSec: 35,
      scapHoldSec: 30,
    });
    const findings = postureFindings(s);
    expect(findings.find((f) => f.area === 'neck')?.status).toBe('focus');
    expect(findings.find((f) => f.area === 'shoulders')?.status).toBe('focus');
    expect(findings.find((f) => f.area === 'thoracic')?.status).toBe('focus');
    expect(findings.find((f) => f.area === 'core')?.status).toBe('focus');
  });

  it('flags OWD >= 6.5 cm as a caution', () => {
    const s = measurePostureBattery({ owdCm: POSTURE_THRESHOLDS.owdScreenFlagCm });
    const findings = postureFindings(s);
    expect(findings.find((f) => f.area === 'thoracic')?.status).toBe('caution');
  });

  it('gates small fluctuations behind published MDC thresholds', () => {
    const base = measurePostureBattery({
      ttwNaturalCm: 15.0,
      acromionFloorLeftCm: 6.0,
      acromionFloorRightCm: 6.0,
      wallAngelScore: 1,
      plankSec: 40,
      scapHoldSec: 30,
    });
    const smallChange = measurePostureBattery({
      ttwNaturalCm: 13.8, // -1.2 cm < 2.5 cm MDC
      acromionFloorLeftCm: 4.5, // -1.5 cm >= 1.2 cm MDC
      acromionFloorRightCm: 4.5,
      wallAngelScore: 2, // +1 >= 1
      plankSec: 44, // +4 s < 8 s floor
      scapHoldSec: 62, // +32 s >= 30 s MDC
    });
    const deltas = comparePostureAssessments(base, smallChange);
    expect(deltas.find((d) => d.key === 'ttwNaturalCm')?.beyondNoise).toBe(false);
    expect(deltas.find((d) => d.key === 'acromionMeanCm')).toMatchObject({ improved: true, beyondNoise: true });
    expect(deltas.find((d) => d.key === 'wallAngelScore')).toMatchObject({ improved: true, beyondNoise: true });
    expect(deltas.find((d) => d.key === 'plankSec')?.beyondNoise).toBe(false);
    expect(deltas.find((d) => d.key === 'scapHoldSec')).toMatchObject({ improved: true, beyondNoise: true });
  });
});
