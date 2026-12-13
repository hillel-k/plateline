import { describe, expect, it } from 'vitest';
import { comparePosture, measurePosture, postureFindings, type PostureInput, type Pt } from '../src';

// Build a figure in a clean frame (y down). Marker 300 px = 29.7 cm, so 0.099 cm/px.
const base = (): PostureInput => {
  const dx = 100, dy = Math.tan((50 * Math.PI) / 180) * dx;
  const c7 = { x: 400, y: 500 };
  return {
    markerBottom: { x: 100, y: 2000 }, markerTop: { x: 100, y: 1700 }, markerCm: 29.7, facing: 1,
    c7, tragus: { x: c7.x + dx, y: c7.y - dy },
    acromion: { x: 420, y: 560 }, ankle: { x: 400, y: 2000 },
  };
};
const rot = (p: Pt, deg: number): Pt => { const a = (deg * Math.PI) / 180; return { x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) }; };
const mirror = (p: Pt): Pt => ({ x: 1000 - p.x, y: p.y });
const map = (i: PostureInput, f: (p: Pt) => Pt): PostureInput => ({ ...i, markerBottom: f(i.markerBottom), markerTop: f(i.markerTop), c7: f(i.c7), tragus: f(i.tragus), acromion: f(i.acromion), ankle: f(i.ankle) });

describe('measurePosture', () => {
  it('recovers a known craniovertebral angle and offsets', () => {
    const m = measurePosture(base());
    expect(m.cva).toBeCloseTo(50, 0);
    expect(m.headOverShoulderCm).toBeCloseTo((500 - 420) * 0.099, 0);
    expect(m.shoulderOverAnkleCm).toBeCloseTo(20 * 0.099, 0);
  });
  it('is unchanged when the whole photo is rotated, because the marker sets the vertical', () => {
    const a = measurePosture(base());
    const b = measurePosture(map(base(), (p) => rot(p, 12)));
    expect(b.cva).toBeCloseTo(a.cva, 0);
    expect(b.headOverShoulderCm).toBeCloseTo(a.headOverShoulderCm, 0);
  });
  it('gives the same numbers facing left', () => {
    const a = measurePosture(base());
    const b = measurePosture({ ...map(base(), mirror), facing: -1 });
    expect(b.cva).toBeCloseTo(a.cva, 1);
    expect(b.shoulderOverAnkleCm).toBeCloseTo(a.shoulderOverAnkleCm, 1);
  });
  it('scales with the marker length', () => {
    const a = measurePosture(base());
    const b = measurePosture({ ...base(), markerCm: 59.4 });
    expect(b.headOverShoulderCm).toBeCloseTo(a.headOverShoulderCm * 2, 0);
    expect(b.cva).toBeCloseTo(a.cva, 1);
  });
  it('warns on a leaning marker, a wrong scale and swapped taps', () => {
    expect(measurePosture(map(base(), (p) => ({ ...p }))).warnings).toHaveLength(0);
    const lean = base(); lean.markerTop = { x: 180, y: 1710 };
    expect(measurePosture(lean).warnings.join(' ')).toMatch(/leans/);
    expect(measurePosture({ ...base(), markerCm: 5 }).warnings.join(' ')).toMatch(/scale/);
    const sw = base(); [sw.tragus, sw.c7] = [sw.c7, sw.tragus];
    expect(measurePosture(sw).warnings.join(' ')).toMatch(/order/);
  });
  it('rejects a missing marker', () => {
    expect(Number.isNaN(measurePosture({ ...base(), markerCm: 0 }).cva)).toBe(true);
  });
});

describe('findings and comparison', () => {
  it('flags a forward head and quiet shoulders', () => {
    const f = postureFindings({ cva: 44, headOverShoulderCm: 6, shoulderOverAnkleCm: 1, warnings: [] });
    expect(f.find((x) => x.area === 'head')!.status).toBe('address');
    expect(f.find((x) => x.area === 'shoulders')!.status).toBe('ok');
  });
  it('treats small changes as noise', () => {
    const a = { cva: 48, headOverShoulderCm: 5, shoulderOverAnkleCm: 4, warnings: [] };
    const c = comparePosture(a, { ...a, cva: 49, headOverShoulderCm: 3.5 });
    expect(c.beyondNoise.cva).toBe(false);
    expect(c.beyondNoise.head).toBe(true);
  });
});
