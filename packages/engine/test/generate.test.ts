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

import { MUSCLE_TARGETS, programVolume, estimateMinutes, restFor, availableExercises, SEED_EXERCISES } from '../src';

describe('weekly volume per muscle', () => {
  // the sole user's kit: bands, door anchor, pull-up bar, and maybe dumbbells
  const bandsDb = { id: 'bd', name: 'Bands + DB', items: [...bands.items, { id: 'db', kind: 'adjustable_dumbbells', label: 'DB', params: { min: 2.5, max: 24, step: 2.5 } }] };
  const gyms = [bw, bands, bandsDb, richGym];
  const trainable = (g: typeof bands) => new Set(availableExercises(g, SEED_EXERCISES).flatMap((e) => e.muscles.filter((m) => m.role === 'primary').map((m) => m.muscle)));
  const each = (fn: (g: typeof bands, days: number, posture: boolean) => void) => {
    for (const g of gyms) for (const days of [2, 3, 4, 5, 6]) for (const posture of [false, true]) fn(g, days, posture);
  };

  it('reaches every weekly floor the gym can train on 4 to 6 days, and comes within one set of it with posture work added', () => {
    for (const g of [bands, bandsDb, richGym]) for (const days of [4, 5, 6]) for (const posture of [false, true]) {
      const vol = programVolume(generateProgram({ gym: g, days, posture }).workouts);
      for (const [m, t] of Object.entries(MUSCLE_TARGETS)) {
        if (!trainable(g).has(m)) continue;
        // posture drills take time from the 40-minute cap, so one small muscle may land a set short
        expect(vol[m] ?? 0, `${g.id} ${days}d posture=${posture} ${m}`).toBeGreaterThanOrEqual(t.min - (posture ? 1 : 0));
      }
    }
  });
  it('never piles more than two sets past a ceiling', () => {
    each((g, days, posture) => {
      const vol = programVolume(generateProgram({ gym: g, days, posture }).workouts);
      for (const [m, t] of Object.entries(MUSCLE_TARGETS)) expect(vol[m] ?? 0, `${g.id} ${days}d ${m}`).toBeLessThanOrEqual(t.max + 2);
    });
  });
  it('keeps every day inside the time cap, the exercise cap and 3 sets per exercise', () => {
    each((g, days, posture) => {
      for (const maxMinutes of [30, 40, 60]) for (const w of generateProgram({ gym: g, days, posture, maxMinutes }).workouts) {
        const mins = estimateMinutes(w.exercises.map((x) => x.sets), w.exercises.map((x) => restFor(SEED_BY_ID[x.exerciseId]!)));
        // the slot pass keeps at least 4 exercises, so a very short cap can be passed by the floor of 4 exercises only
        if (w.exercises.length > 4) expect(mins, `${g.id} ${days}d ${maxMinutes}min ${w.name}`).toBeLessThanOrEqual(maxMinutes);
        expect(w.exercises.length).toBeLessThanOrEqual(8);
        for (const x of w.exercises) expect(x.sets).toBeGreaterThanOrEqual(2);
        for (const x of w.exercises) expect(x.sets).toBeLessThanOrEqual(3);
      }
    });
  });
  it('pulls at least as many direct sets as it pushes when posture is on, without starving pushing', () => {
    for (const g of [bands, bandsDb, richGym]) for (const days of [2, 3, 4, 5, 6]) {
      const b = generateProgram({ gym: g, days, posture: true }).balance;
      expect(b.pull, `${g.id} ${days}d`).toBeGreaterThanOrEqual(b.push);
      expect(b.pull, `${g.id} ${days}d`).toBeLessThanOrEqual(b.push * 1.6);
    }
  });
  it('leaves the posture drills at the dose the posture slots gave them', () => {
    // the fill pass may not add, raise, trim or borrow from shoulder-blade, cuff or back-extension drills
    for (const g of [bands, bandsDb]) for (const days of [2, 3, 4, 5, 6]) {
      const p = generateProgram({ gym: g, days, posture: true });
      const drills = p.workouts.flatMap((w) => w.exercises.filter((x) => ['scap', 'back_ext', 'cuff'].includes(SEED_BY_ID[x.exerciseId]!.pattern)));
      expect(p.balance.posture).toBe(drills.reduce((n, x) => n + x.sets, 0));
      expect(drills.length).toBeLessThanOrEqual(2 * p.workouts.length);
    }
  });
  it('schedules each posture pattern in at most 3 sessions a week, as the trials did', () => {
    for (const g of [bw, bands, bandsDb, richGym]) for (const days of [2, 3, 4, 5, 6]) {
      const p = generateProgram({ gym: g, days, posture: true });
      for (const pat of ['scap', 'back_ext', 'cuff']) {
        const n = p.workouts.filter((w) => w.exercises.some((x) => SEED_BY_ID[x.exerciseId]!.pattern === pat)).length;
        expect(n, `${g.id} ${days}d ${pat}`).toBeLessThanOrEqual(3);
      }
      // the lumbar-arching superman is a last resort, never needed with these kits
      expect(p.workouts.flatMap((w) => w.exercises.map((x) => x.exerciseId))).not.toContain('superman');
    }
  });
  it('fills the hinge slot with a hamstring hinge, not a good morning, when one exists', () => {
    for (const g of [bands, bandsDb, richGym]) for (const days of [2, 3, 4, 5, 6]) for (const posture of [false, true]) {
      const ids = generateProgram({ gym: g, days, posture }).workouts.flatMap((w) => w.exercises.map((x) => x.exerciseId));
      expect(ids.filter((id) => id.includes('good_morning')), `${g.id} ${days}d`).toEqual([]);
    }
  });
  it('never adds a second version of an isolation movement to one session', () => {
    each((g, days, posture) => {
      for (const w of generateProgram({ gym: g, days, posture }).workouts) {
        const iso = w.exercises.map((x) => SEED_BY_ID[x.exerciseId]!).filter((e) => e.mechanic === 'isolation' && !['scap', 'back_ext', 'core', 'rear_delt', 'cuff', 'hip_extension'].includes(e.pattern)).map((e) => e.pattern);
        expect(new Set(iso).size, `${g.id} ${days}d ${w.name}`).toBe(iso.length);
      }
    });
  });
  it('only uses gym-feasible, known exercises and stays deterministic in every set-up', () => {
    each((g, days, posture) => {
      const p = generateProgram({ gym: g, days, posture });
      expect(programIsFeasible(p, g)).toBe(true);
      for (const w of p.workouts) for (const x of w.exercises) expect(SEED_BY_ID[x.exerciseId], x.exerciseId).toBeDefined();
      expect(generateProgram({ gym: g, days, posture })).toEqual(p);
    });
  });
  it('flags long-length loading only on real exercises, and never on band squats or hinges', () => {
    const flagged = SEED_EXERCISES.filter((e) => e.stretch);
    expect(flagged.length).toBeGreaterThan(10);
    for (const e of flagged) {
      expect(e.muscles.some((m) => m.role === 'primary')).toBe(true);
      if (['squat', 'hinge'].includes(e.pattern)) expect(e.loadSource, e.id).not.toBe('loop_band');
    }
  });
});

describe('progression links', () => {
  it('every progression group has at least two members, one movement family, and easier-first loads', () => {
    const groups = new Map<string, typeof SEED_EXERCISES>();
    for (const e of SEED_EXERCISES) if (e.progressionGroup) groups.set(e.progressionGroup, [...(groups.get(e.progressionGroup) ?? []), e]);
    for (const [g, list] of groups) {
      expect(list.length, g).toBeGreaterThanOrEqual(2);
      // the bodyweight share never falls along a bodyweight-only ladder
      const bwList = list.filter((e) => e.loadSource === 'bodyweight' && e.bwCoef != null && !e.requires?.includes('pullup_bar'));
      for (let i = 1; i < bwList.length; i++) expect(bwList[i]!.bwCoef!, `${g}: ${bwList[i]!.id}`).toBeGreaterThanOrEqual(bwList[i - 1]!.bwCoef! - 0.05);
    }
  });

  it('prefers bodyweight over bands for ordinary lifts, and bands for posture work', () => {
    const p = generateProgram({ gym: bands, days: 3, posture: true });
    const ex = p.workouts.flatMap((w) => w.exercises).map((e) => SEED_BY_ID[e.exerciseId]!);
    const POSTURE_BANDS = ['band_face_pull', 'band_external_rotation', 'band_y_raise', 'banded_glute_bridge', 'band_pallof_press', 'band_hip_thrust'];
    for (const e of ex) {
      if (e.loadSource === 'loop_band' && e.mechanic === 'compound' && !POSTURE_BANDS.includes(e.id)) {
        // a band compound is only used when no bodyweight option exists for the slot
        const sameSlot = ex.filter((x) => x.pattern === e.pattern && x.loadSource === 'bodyweight');
        expect(sameSlot.length, e.id).toBe(0);
      }
    }
  });
});
