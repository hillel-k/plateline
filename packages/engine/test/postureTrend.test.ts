import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  POSTURE_V3_FLOORS, bodyHeightOk, describeTrend, isStill, median, personalNoise, rollPitchFromGravity, sessionValue,
  sideMetrics, sideViewRatio, theilSen, tiltFromGravity, trendStatus, type Pt,
} from '../src/postureTrend';

describe('median / sessionValue', () => {
  it('handles odd and even counts', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
  it('is robust to one outlier and reports spread', () => {
    const s = sessionValue([10, 11, 40]);
    expect(s.value).toBe(11);
    expect(s.spread).toBe(30);
  });
  it('ignores non-finite samples', () => {
    expect(sessionValue([5, NaN, 7]).value).toBe(6);
    expect(Number.isNaN(sessionValue([]).value)).toBe(true);
  });
});

describe('theilSen', () => {
  it('is exact on a line', () => {
    expect(theilSen([1, 3, 5, 7])).toBeCloseTo(2);
    expect(theilSen([10, 8, 6])).toBeCloseTo(-2);
  });
  it('one outlier does not flip the sign', () => {
    expect(theilSen([10, 9, 8, 7, 6, 30, 4])).toBeLessThan(0);
  });
});

describe('trendStatus', () => {
  const floor = 5;
  it('is building until 3 sessions', () => {
    const t = trendStatus([20, 19], floor);
    expect(t.status).toBe('building');
    expect(t.needed).toBe(1);
  });
  it('change smaller than the floor is no clear change', () => {
    expect(trendStatus([20, 21, 20, 19, 20, 18], floor).status).toBe('no_change');
  });
  it('a large drop with a matching slope is improving (lower is better)', () => {
    expect(trendStatus([22, 21, 22, 18, 14, 13, 12], floor).status).toBe('improving');
  });
  it('a large rise is worse', () => {
    expect(trendStatus([12, 13, 12, 16, 20, 22, 23], floor).status).toBe('worse');
  });
  it('respects lowerIsBetter = false', () => {
    expect(trendStatus([12, 13, 12, 16, 20, 22, 23], floor, false).status).toBe('improving');
  });
  it('a late jump that the robust slope does not support is not called', () => {
    const t = trendStatus([10, 10, 10, 10, 10, 10, 10, 16, 16, 16], 1);
    expect(t.slope).toBe(0);
    expect(t.status).toBe('no_change');
  });
  it('personal noise never goes below the floor and widens with scatter', () => {
    expect(personalNoise([10, 10, 10, 10], floor)).toBe(floor);
    expect(personalNoise([10, 20, 5, 25, 8, 22], floor)).toBeGreaterThan(floor);
  });
  it('noisy lifter needs a bigger change before it is called', () => {
    const noisy = [10, 22, 8, 24, 9, 20, 7, 12];
    expect(trendStatus(noisy, floor).noise).toBeGreaterThan(floor);
  });
});

describe('phone inclinometer', () => {
  it('upright phone reads 0, screen turned up is positive', () => {
    expect(tiltFromGravity(9.81, 0)).toBeCloseTo(0);
    expect(tiltFromGravity(9.81 * Math.cos(0.2), 9.81 * Math.sin(0.2))).toBeCloseTo(11.46, 1);
    expect(tiltFromGravity(9.81, -1)).toBeLessThan(0);
  });
  it('roll and pitch of a level portrait phone are 0', () => {
    const r = rollPitchFromGravity(0, 9.81, 0);
    expect(r.rollDeg).toBeCloseTo(0);
    expect(r.pitchDeg).toBeCloseTo(0);
  });
  it('isStill needs at least two readings within range', () => {
    expect(isStill([10])).toBe(false);
    expect(isStill([10, 10.3, 10.2])).toBe(true);
    expect(isStill([10, 11])).toBe(false);
  });
});

// A standing person facing image-right: up is -y. ear 12 px forward of shoulder over 100 px of neck.
const person = (fwdEar = 0, fwdShoulder = 0): { ear: Pt; shoulder: Pt; hip: Pt; ankle: Pt } => ({
  ear: { x: 300 + fwdEar, y: 100 },
  shoulder: { x: 300 + fwdShoulder, y: 200 },
  hip: { x: 300, y: 500 },
  ankle: { x: 300, y: 1000 },
});
const rotateCw = (p: Pt, deg: number): Pt => {
  const a = (deg * Math.PI) / 180;
  return { x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) };
};

describe('sideMetrics', () => {
  it('ear directly above shoulder and shoulder above hip is 0', () => {
    const m = sideMetrics(person(), 0, 0, 1);
    expect(m.headFwdDeg).toBeCloseTo(0);
    expect(m.shoulderFwd).toBeCloseTo(0);
    expect(m.warnings).toEqual([]);
  });
  it('3-4-5 offset gives atan(3/4)', () => {
    const m = sideMetrics({ ...person(), ear: { x: 330, y: 160 }, shoulder: { x: 300, y: 200 } }, 0, 0, 1);
    // ear is 30 forward and 40 above the shoulder
    expect(m.headFwdDeg).toBeCloseTo((Math.atan2(30, 40) * 180) / Math.PI, 5);
  });
  it('facing -1 mirrors correctly', () => {
    const right = sideMetrics(person(30, 0), 0, 0, 1);
    const mirrored = (q: Pt): Pt => ({ x: 600 - q.x, y: q.y });
    const p = person(30, 0);
    const left = sideMetrics({ ear: mirrored(p.ear), shoulder: mirrored(p.shoulder), hip: mirrored(p.hip), ankle: mirrored(p.ankle) }, 0, 0, -1);
    expect(left.headFwdDeg).toBeCloseTo(right.headFwdDeg, 8);
    expect(right.headFwdDeg).toBeGreaterThan(0);
  });
  it('shoulder ahead of hip is positive', () => {
    expect(sideMetrics(person(0, 30), 0, 0, 1).shoulderFwd).toBeGreaterThan(0);
  });
  it('roll compensation: rotating the image by theta and passing rollDeg = theta gives the same result', () => {
    const p = person(25, 12);
    const base = sideMetrics(p, 0, 0, 1);
    for (const th of [-6, -2, 3, 8]) {
      const q = sideMetrics({ ear: rotateCw(p.ear, th), shoulder: rotateCw(p.shoulder, th), hip: rotateCw(p.hip, th), ankle: rotateCw(p.ankle, th) }, th, 0, 1);
      expect(q.headFwdDeg).toBeCloseTo(base.headFwdDeg, 6);
      expect(q.shoulderFwd).toBeCloseTo(base.shoulderFwd, 6);
    }
  });
  it('warns when the phone is rolled or leaned', () => {
    expect(sideMetrics(person(), 6, 0, 1).warnings.join(' ')).toMatch(/rolled/);
    expect(sideMetrics(person(), 0, 12, 1).warnings.join(' ')).toMatch(/leaned/);
  });
  it('property: invariant to translation and scale', () => {
    fc.assert(fc.property(
      fc.double({ min: -40, max: 40, noNaN: true }), fc.double({ min: -40, max: 40, noNaN: true }),
      fc.double({ min: 0.2, max: 5, noNaN: true }), fc.double({ min: -500, max: 500, noNaN: true }), fc.double({ min: -500, max: 500, noNaN: true }),
      (fe, fs, k, tx, ty) => {
        const p = person(fe, fs);
        const a = sideMetrics(p, 0, 0, 1);
        const f = (q: Pt): Pt => ({ x: q.x * k + tx, y: q.y * k + ty });
        const b = sideMetrics({ ear: f(p.ear), shoulder: f(p.shoulder), hip: f(p.hip), ankle: f(p.ankle) }, 0, 0, 1);
        expect(b.headFwdDeg).toBeCloseTo(a.headFwdDeg, 6);
        expect(b.shoulderFwd).toBeCloseTo(a.shoulderFwd, 6);
        expect(b.bodyHeight! / k).toBeCloseTo(a.bodyHeight!, 5);
      },
    ), { numRuns: 100 });
  });
});

describe('gates', () => {
  it('body height within 5% of baseline', () => {
    expect(bodyHeightOk(0.52, 0.5)).toBe(true);
    expect(bodyHeightOk(0.56, 0.5)).toBe(false);
    expect(bodyHeightOk(0.4, undefined)).toBe(true);
  });
  it('side view: overlapping shoulders pass, a turned body fails', () => {
    const sh = { x: 300, y: 200 }, hip = { x: 300, y: 500 };
    expect(sideViewRatio({ x: 295, y: 200 }, { x: 310, y: 200 }, sh, hip)).toBeLessThan(0.15);
    expect(sideViewRatio({ x: 240, y: 200 }, { x: 360, y: 200 }, sh, hip)).toBeGreaterThan(0.15);
  });
});

describe('describeTrend', () => {
  it('uses plain words', () => {
    expect(describeTrend('Pelvis', '°', trendStatus([20], 5)).label).toBe('Building baseline');
    const t = trendStatus([22, 21, 22, 18, 14, 13, 12], POSTURE_V3_FLOORS.sacralDeg);
    expect(describeTrend('Pelvis tilt', '°', t).sentence).toMatch(/looks real/);
  });
});
