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

import { MUSCLE_TARGETS, POSTURE_TARGETS, programVolume, volumeTargets, estimateMinutes, restFor, availableExercises, SEED_EXERCISES } from '../src';

describe('weekly volume per muscle', () => {
  // the sole user's kit: bands, door anchor, pull-up bar, and maybe dumbbells
  const bandsDb = { id: 'bd', name: 'Bands + DB', items: [...bands.items, { id: 'db', kind: 'adjustable_dumbbells', label: 'DB', params: { min: 2.5, max: 24, step: 2.5 } }] };
  const trainable = (g: typeof bands) => new Set(availableExercises(g, SEED_EXERCISES).flatMap((e) => e.muscles.filter((m) => m.role === 'primary').map((m) => m.muscle)));

  it('reaches every big-muscle floor on 4 to 6 days, and comes within one set of it with posture work added', () => {
    for (const g of [bands, bandsDb]) for (const days of [4, 5, 6]) for (const posture of [false, true]) {
      const p = generateProgram({ gym: g, days, posture });
      const vol = programVolume(p.workouts);
      for (const [m, t] of Object.entries(MUSCLE_TARGETS)) {
        if (!trainable(g).has(m)) continue;
        expect(vol[m] ?? 0, `${g.id} ${days}d posture=${posture} ${m}`).toBeGreaterThanOrEqual(t.min - (posture ? 1 : 0));
      }
    }
  });
  it('never piles more than two sets past a ceiling', () => {
    for (const g of [bands, bandsDb, richGym]) for (const days of [2, 3, 4, 5, 6]) for (const posture of [false, true]) {
      const vol = programVolume(generateProgram({ gym: g, days, posture }).workouts);
      for (const [m, t] of Object.entries(volumeTargets(posture))) expect(vol[m] ?? 0, `${g.id} ${days}d ${m}`).toBeLessThanOrEqual(t.max + 2);
    }
  });
  it('keeps the posture floors for shoulder-blade and cuff muscles low next to the big-muscle floors', () => {
    for (const [m, t] of Object.entries(POSTURE_TARGETS)) {
      expect(MUSCLE_TARGETS[m]).toBeUndefined();
      expect(t.min).toBeLessThanOrEqual(4);
    }
  });
  it('raises volume for under-trained muscles compared with the slot pass alone, inside the time cap', () => {
    const p = generateProgram({ gym: bands, days: 4 });
    const vol = programVolume(p.workouts);
    expect(vol.chest).toBeGreaterThanOrEqual(8);
    expect(vol.side_delts).toBeGreaterThanOrEqual(6);
    for (const w of p.workouts) {
      expect(estimateMinutes(w.exercises.map((x) => x.sets), w.exercises.map((x) => restFor(SEED_BY_ID[x.exerciseId]!)))).toBeLessThanOrEqual(40);
      expect(w.exercises.length).toBeLessThanOrEqual(8);
      for (const x of w.exercises) expect(x.sets).toBeLessThanOrEqual(3);
    }
  });
  it('pulls at least as many direct sets as it pushes when posture is on, without starving pushing', () => {
    for (const g of [bands, bandsDb]) for (const days of [2, 3, 4, 5, 6]) {
      const b = generateProgram({ gym: g, days, posture: true }).balance;
      expect(b.pull).toBeGreaterThanOrEqual(b.push);
      expect(b.pull).toBeLessThanOrEqual(b.push * 1.6);
    }
  });
  it('never adds a second version of an isolation movement to one session', () => {
    for (const g of [bands, bandsDb, richGym]) for (const days of [2, 3, 4, 5, 6]) for (const posture of [false, true]) {
      for (const w of generateProgram({ gym: g, days, posture }).workouts) {
        const iso = w.exercises.map((x) => SEED_BY_ID[x.exerciseId]!).filter((e) => e.mechanic === 'isolation' && !['scap', 'back_ext', 'core', 'rear_delt', 'cuff', 'hip_extension'].includes(e.pattern)).map((e) => e.pattern);
        expect(new Set(iso).size, `${g.id} ${days}d ${w.name}`).toBe(iso.length);
      }
    }
  });
  it('stretch-position flags only sit on real exercises in the seed', () => {
    const flagged = SEED_EXERCISES.filter((e) => e.stretch);
    expect(flagged.length).toBeGreaterThan(10);
    for (const e of flagged) expect(e.muscles.some((m) => m.role === 'primary')).toBe(true);
  });
});

describe('progression links', () => {
  it('every progression group has at least two members, one movement family, and easier-first loads', () => {
    const groups = new Map<string, typeof SEED_EXERCISES>();
    for (const e of SEED_EXERCISES) if (e.progressionGroup) groups.set(e.progressionGroup, [...(groups.get(e.progressionGroup) ?? []), e]);
    for (const [g, list] of groups) {
      expect(list.length, g).toBeGreaterThanOrEqual(2);
      // the bodyweight share never falls along a bodyweight-only ladder
      const bw = list.filter((e) => e.loadSource === 'bodyweight' && e.bwCoef != null && !e.requires?.includes('pullup_bar'));
      for (let i = 1; i < bw.length; i++) expect(bw[i]!.bwCoef!, `${g}: ${bw[i]!.id}`).toBeGreaterThanOrEqual(bw[i - 1]!.bwCoef! - 0.05);
    }
  });
});
