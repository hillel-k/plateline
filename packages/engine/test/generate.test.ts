import { describe, expect, it } from 'vitest';
import { generateProgram, gymFromSelection, programIsFeasible, PRESETS, SEED_BY_ID } from '../src';

const bands = PRESETS.bands_starter!;
const bw = PRESETS.bodyweight_only!;
const richGym = gymFromSelection('r', 'R', {
  loop_band: { maxStack: 3, bands: [{ id: 'a', label: 'L', kg: 5 }, { id: 'b', label: 'M', kg: 10 }, { id: 'c', label: 'H', kg: 17 }] },
  adjustable_dumbbells: { min: 2.5, max: 24, step: 2.5 }, door_anchor: undefined, pullup_bar: undefined, bench: undefined, step_or_box: undefined, sturdy_table: undefined,
  weighted_belt: { added: [5, 10] },
});

describe('generateProgram', () => {
  it('only uses exercises the gym can do', () => {
    for (const g of [bw, bands, richGym]) for (const days of [2, 3, 4, 5, 6]) {
      const p = generateProgram({ gym: g, days });
      expect(programIsFeasible(p, g)).toBe(true);
    }
  });
  it('is deterministic', () => {
    expect(generateProgram({ gym: bands, days: 4 })).toEqual(generateProgram({ gym: bands, days: 4 }));
  });
  it('follows the day count with a rich gym and varies exercises between repeated days', () => {
    const p = generateProgram({ gym: richGym, days: 4 });
    expect(p.workouts.map((w) => w.kind)).toEqual(['upper', 'lower', 'upper', 'lower']);
    const [u1, , u2] = p.workouts;
    expect(u1!.exercises.map((e) => e.exerciseId)).not.toEqual(u2!.exercises.map((e) => e.exerciseId));
    for (const w of p.workouts) expect(w.exercises.length).toBeGreaterThanOrEqual(4);
  });
  it('falls back to full-body when equipment is thin, and says why', () => {
    const p = generateProgram({ gym: bw, days: 5 });
    expect(p.workouts.every((w) => w.kind === 'full')).toBe(true);
    expect(p.workouts.length).toBeLessThanOrEqual(4);
    expect(p.note).toMatch(/equipment/i);
  });
  it('reports movement patterns the gym cannot train', () => {
    expect(generateProgram({ gym: bw, days: 3 }).gaps).toContain('pulling');
    expect(generateProgram({ gym: bands, days: 3 }).gaps).not.toContain('pulling');
  });
  it('never puts two progressions of the same movement in one workout', () => {
    const p = generateProgram({ gym: richGym, days: 3 });
    for (const w of p.workouts) {
      const groups = w.exercises.map((e) => SEED_BY_ID[e.exerciseId]!.progressionGroup).filter(Boolean);
      expect(new Set(groups).size).toBe(groups.length);
    }
  });
  it('new lifters start one rep further from failure', () => {
    expect(generateProgram({ gym: bands, days: 3, experience: 'new' }).workouts[0]!.exercises[0]!.rir).toBe(3);
    expect(generateProgram({ gym: bands, days: 3, experience: '1_3y' }).workouts[0]!.exercises[0]!.rir).toBe(2);
  });
});
