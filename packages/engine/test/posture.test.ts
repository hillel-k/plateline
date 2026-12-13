import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES, availableExercises, buildMobility, generateProgram, programIsFeasible, MOBILITY_ITEMS, PRESETS } from '../src';

describe('posture emphasis', () => {
  const gym = PRESETS.bands_starter!;
  it('seed ids are unique and every exercise has a primary muscle', () => {
    const ids = SEED_EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of SEED_EXERCISES) expect(e.muscles.some((m) => m.role === 'primary')).toBe(true);
    expect(SEED_EXERCISES.length).toBeGreaterThan(65);
  });
  it('adds back-extensor or scapular work and pulls at least as much as it pushes', () => {
    const on = generateProgram({ gym, days: 4, posture: true });
    const off = generateProgram({ gym, days: 4 });
    const pats = (p: typeof on) => p.workouts.flatMap((w) => w.exercises.map((x) => SEED_EXERCISES.find((e) => e.id === x.exerciseId)!.pattern));
    expect(pats(on).some((p) => p === 'scap' || p === 'back_ext')).toBe(true);
    expect(pats(off).some((p) => p === 'scap' || p === 'back_ext')).toBe(false);
    expect(on.balance.pull).toBeGreaterThanOrEqual(on.balance.push);
    expect(on.balance.pull).toBeGreaterThan(off.balance.pull);
    expect(programIsFeasible(on, gym)).toBe(true);
  });
  it('works with bodyweight only', () => {
    const g = PRESETS.bodyweight_only!;
    const p = generateProgram({ gym: g, days: 3, posture: true });
    expect(programIsFeasible(p, g)).toBe(true);
    expect(availableExercises(g, SEED_EXERCISES).length).toBeGreaterThan(10);
  });
});

describe('mobility routine', () => {
  it('fits roughly the requested time and does both sides', () => {
    const steps = buildMobility(5);
    const secs = steps.reduce((n, s) => n + s.seconds, 0);
    expect(secs).toBeGreaterThan(120);
    expect(secs).toBeLessThanOrEqual(5 * 60 + 60);
    const sided = steps.filter((s) => s.side === 1).length;
    expect(steps.filter((s) => s.side === 2).length).toBe(sided);
  });
  it('items have honest evidence labels and cues', () => {
    for (const i of MOBILITY_ITEMS) { expect(['weak', 'weak-moderate']).toContain(i.evidence); expect(i.cue.length).toBeGreaterThan(20); }
  });
});
