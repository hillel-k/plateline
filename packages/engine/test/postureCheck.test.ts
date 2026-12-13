import { describe, expect, it } from 'vitest';
import { comparePosture, measurePosture, postureFindings, type PostureInput, type Pt } from '../src';

// Build a waist-up figure in a clean frame (y down). Forearm 260 px = 26 cm, so 0.1 cm/px.
const base = (): PostureInput => {
  const dx = 100, dy = Math.tan((50 * Math.PI) / 180) * dx;
  const c7 = { x: 400, y: 300 };
  return {
    elbow: { x: 420, y: 600 },
    wrist: { x: 420, y: 860 },
    forearmCm: 26,
    facing: 1,
    c7,
    tragus: { x: c7.x + dx, y: c7.y - dy },
    acromion: { x: 420, y: 360 },
    hip: { x: 400, y: 860 },
  };
};
const mirror = (p: Pt): Pt => ({ x: 1000 - p.x, y: p.y });
const map = (i: PostureInput, f: (p: Pt) => Pt): PostureInput => ({
  ...i,
  elbow: f(i.elbow),
  wrist: f(i.wrist),
  c7: f(i.c7),
  tragus: f(i.tragus),
  acromion: f(i.acromion),
  hip: f(i.hip),
});

describe('measurePosture', () => {
  it('recovers a known craniovertebral angle and forearm-scaled offsets', () => {
    const m = measurePosture(base());
    expect(m.cva).toBeCloseTo(50, 0);
    expect(m.headOverShoulderCm).toBeCloseTo((500 - 420) * 0.1, 1);
    expect(m.shoulderOverHipCm).toBeCloseTo(20 * 0.1, 1);
    expect(m.headOverShoulderRatio).toBeCloseTo(80 / 260, 2);
    expect(m.shoulderOverHipRatio).toBeCloseTo(20 / 260, 2);
    expect(m.warnings).toHaveLength(0);
  });

  it('gives the same numbers facing left', () => {
    const a = measurePosture(base());
    const b = measurePosture({ ...map(base(), mirror), facing: -1 });
    expect(b.cva).toBeCloseTo(a.cva, 1);
    expect(b.headOverShoulderCm).toBeCloseTo(a.headOverShoulderCm, 1);
    expect(b.shoulderOverHipCm).toBeCloseTo(a.shoulderOverHipCm, 1);
  });

  it('scales with forearmCm', () => {
    const a = measurePosture(base());
    const b = measurePosture({ ...base(), forearmCm: 52 });
    expect(b.headOverShoulderCm).toBeCloseTo(a.headOverShoulderCm * 2, 1);
    expect(b.cva).toBeCloseTo(a.cva, 1);
  });

  it('warns on tilted phone, angled forearm, and swapped taps', () => {
    expect(measurePosture({ ...base(), tiltDeg: 10 }).warnings.join(' ')).toMatch(/tilted/);
    const bent = base();
    bent.wrist = { x: 580, y: 740 };
    expect(measurePosture(bent).warnings.join(' ')).toMatch(/angled/);
    const sw = base();
    [sw.tragus, sw.c7] = [sw.c7, sw.tragus];
    expect(measurePosture(sw).warnings.join(' ')).toMatch(/order/);
  });

  it('compensates vertical foreshortening when phone is leaned back', () => {
    const pitchDeg = 20;
    const cosP = Math.cos((pitchDeg * Math.PI) / 180);
    const b = base();
    const foreshortened = map(b, (p) => ({ x: p.x, y: p.y * cosP }));
    const m = measurePosture({ ...foreshortened, pitchDeg });
    expect(m.cva).toBeCloseTo(50, 0);
    expect(m.headOverShoulderCm).toBeCloseTo(8, 1);
    expect(m.warnings).toHaveLength(0);
  });

  it('rejects a missing or tiny forearm reference', () => {
    expect(Number.isNaN(measurePosture({ ...base(), wrist: base().elbow }).cva)).toBe(true);
    expect(Number.isNaN(measurePosture({ ...base(), forearmCm: 0 }).cva)).toBe(true);
  });
});

describe('findings and comparison', () => {
  it('flags a forward head and quiet shoulders', () => {
    const f = postureFindings({
      cva: 44,
      headOverShoulderCm: 6,
      shoulderOverHipCm: 1,
      headOverShoulderRatio: 0.23,
      shoulderOverHipRatio: 0.04,
      warnings: [],
    });
    expect(f.find((x) => x.area === 'head')!.status).toBe('address');
    expect(f.find((x) => x.area === 'shoulders')!.status).toBe('ok');
  });

  it('treats small changes as noise', () => {
    const a = { cva: 48, headOverShoulderCm: 5, shoulderOverHipCm: 4 };
    const c = comparePosture(a, { ...a, cva: 50, headOverShoulderCm: 2.5 });
    expect(c.beyondNoise.cva).toBe(false);
    expect(c.beyondNoise.head).toBe(true);
  });
});
