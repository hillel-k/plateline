import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES, availableExercises, buildDailyStretch, buildMobility, buildRibFlare, buildRoll, buildWarmup, RIB_FLARE_ITEMS, mobilityPhaseAt, generateProgram, programIsFeasible, MOBILITY_ITEMS, PRESETS } from '../src';

describe('posture emphasis', () => {
  const gym = PRESETS.bands_starter!;
  it('seed ids are unique and every exercise has a primary muscle', () => {
    const ids = SEED_EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of SEED_EXERCISES) expect(e.muscles.some((m) => m.role === 'primary')).toBe(true);
    expect(SEED_EXERCISES.length).toBeGreaterThan(65);
    expect(SEED_EXERCISES.find((e) => e.id === 'prone_y_raise')?.trackLoad).toBe(false);
    expect(SEED_EXERCISES.find((e) => e.id === 'dead_bug')?.trackLoad).toBe(false);
  });
  it('adds back-extensor or scapular work and pulls at least as much as it pushes', () => {
    const on = generateProgram({ gym, days: 4, posture: true });
    const off = generateProgram({ gym, days: 4 });
    const pats = (p: typeof on) => p.workouts.flatMap((w) => w.exercises.map((x) => SEED_EXERCISES.find((e) => e.id === x.exerciseId)!.pattern));
    expect(pats(on).some((p) => p === 'scap' || p === 'back_ext')).toBe(true);
    expect(pats(off).some((p) => p === 'scap' || p === 'back_ext')).toBe(false);
    const all = on.balance.pull + on.balance.posture;
    expect(all / on.balance.push).toBeGreaterThanOrEqual(1.2);
    expect(all / on.balance.push).toBeLessThanOrEqual(2.2);
    expect(on.balance.posture).toBeGreaterThanOrEqual(10);
    expect(off.balance.posture).toBe(0);
    expect(programIsFeasible(on, gym)).toBe(true);
  });
  it('trains back extension and shoulder-blade work at least 3 times a week on 3 to 6 days', () => {
    for (const days of [3, 4, 5, 6]) {
      const p = generateProgram({ gym, days, posture: true });
      const count = (pats: string[]) => p.workouts.filter((w) => w.exercises.some((x) => pats.includes(SEED_EXERCISES.find((e) => e.id === x.exerciseId)!.pattern))).length;
      expect(count(['scap', 'back_ext', 'cuff'])).toBeGreaterThanOrEqual(Math.min(3, days));
      expect(count(['back_ext'])).toBeGreaterThanOrEqual(2);
    }
  });
  it('schedules rotator cuff external rotation and keeps home_dumbbells balanced', () => {
    const d4 = generateProgram({ gym: PRESETS.home_dumbbells!, days: 4, posture: true });
    const ids = d4.workouts.flatMap((w) => w.exercises.map((x) => x.exerciseId));
    const pats = d4.workouts.flatMap((w) => w.exercises.map((x) => SEED_EXERCISES.find((e) => e.id === x.exerciseId)!.pattern));
    expect(pats).toContain('cuff');
    expect(ids).toContain('db_side_lying_external_rotation');
    expect(d4.balance.pull + d4.balance.posture).toBeGreaterThanOrEqual(d4.balance.push * 1.2);
    expect(pats).toContain('biceps');
    expect(pats).toContain('triceps');
    expect(ids).toContain('db_overhead_triceps');
  });
  it('keeps core and hinges in 3-day full-body posture workouts', () => {
    const bw = generateProgram({ gym: PRESETS.bodyweight_only!, days: 3, posture: true });
    const bwPats = bw.workouts.flatMap((w) => w.exercises.map((x) => SEED_EXERCISES.find((e) => e.id === x.exerciseId)!.pattern));
    expect(bwPats).toContain('core');
    const b3 = generateProgram({ gym: PRESETS.bands_starter!, days: 3, posture: true });
    const b3Pats = b3.workouts.flatMap((w) => w.exercises.map((x) => SEED_EXERCISES.find((e) => e.id === x.exerciseId)!.pattern));
    expect(b3Pats).toContain('core');
    expect(b3Pats).toContain('hinge');
    expect(b3Pats).toContain('hip_extension');
  });
  it('prefers free weights and cables over bands in a multi-equipment gym', () => {
    const multiGym = {
      id: 'multi',
      name: 'Multi',
      items: [
        ...PRESETS.bands_starter!.items,
        ...PRESETS.home_dumbbells!.items,
        { id: 'bb', kind: 'barbell', label: 'Barbell', params: { barKg: 20, plates: [20, 10, 5, 2.5, 1.25] } },
        { id: 'rack', kind: 'rack', label: 'Rack' },
        { id: 'cab', kind: 'cable_stack', label: 'Cable', params: { stack: [5, 10, 15, 20, 25, 30, 40, 50] } },
      ],
    };
    const fg = generateProgram({ gym: multiGym, days: 4, posture: true });
    const firstPush = fg.workouts[0]!.exercises.find((x) => SEED_EXERCISES.find((e) => e.id === x.exerciseId)!.pattern === 'h_push')!;
    expect(SEED_EXERCISES.find((e) => e.id === firstPush.exerciseId)!.loadSource).not.toBe('loop_band');
  });
  it('prioritizes pelvic-control core and glute bridges in main workouts when posture is on', () => {
    const p = generateProgram({ gym: PRESETS.bands_starter!, days: 4, posture: true });
    const ids = p.workouts.flatMap((w) => w.exercises.map((x) => x.exerciseId));
    expect(ids.some((id) => id === 'dead_bug' || id === 'rkc_plank' || id === 'hollow_body_hold' || id === 'band_pallof_press' || id === 'bird_dog')).toBe(true);
    expect(ids.some((id) => id === 'banded_glute_bridge' || id === 'glute_bridge' || id === 'band_hip_thrust')).toBe(true);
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
    const ids = steps.map((s) => s.item.id);
    expect(ids).toContain('hip_flexor');
    expect(ids).toContain('thoracic_extension');
    expect(ids).toContain('doorway_pec');
    expect(ids).toContain('chin_tuck');
    expect(ids).toContain('wall_angel');
  });
  it('items have honest evidence labels and cues', () => {
    for (const i of MOBILITY_ITEMS) { expect(['weak', 'weak-moderate']).toContain(i.evidence); expect(i.cue.length).toBeGreaterThan(20); }
  });
});

describe('rib flare routine', () => {
  it('runs both drills twice, each after a setup step', () => {
    expect(buildRibFlare().map((s) => s.item.id)).toEqual([
      'rib_setup_child', 'rib_child_pose', 'rib_child_pose', 'rib_setup_seated', 'rib_seated_reach', 'rib_seated_reach',
    ]);
  });
  it('gives 5 to 10 whole breaths per set, starting on the exhale', () => {
    for (const s of buildRibFlare().filter((x) => x.item.phases)) {
      const first = mobilityPhaseAt(s.item.phases, 0, s.seconds)!;
      expect(first.phase.action).toMatch(/^Exhale/);
      expect(first.totalCycles).toBeGreaterThanOrEqual(5);
      expect(first.totalCycles).toBeLessThanOrEqual(10);
      expect(s.seconds % 11).toBe(0);
    }
  });
  it('stays out of the warm-up and daily stretch', () => {
    const rib = new Set(RIB_FLARE_ITEMS.map((i) => i.id));
    expect(MOBILITY_ITEMS.some((i) => rib.has(i.id))).toBe(false);
  });
});

describe('rotating warm-up', () => {
  const ids = (turn: number) => [...new Set(buildWarmup(turn).map((s) => s.item.id))];
  it('stays within 5 minutes and always covers hips, upper body and neck', () => {
    for (let turn = 0; turn < 3; turn++) {
      const steps = buildWarmup(turn);
      expect(steps.reduce((n, s) => n + s.seconds, 0)).toBeLessThanOrEqual(5 * 60);
      expect(ids(turn)).toHaveLength(5);
      for (const t of ['apt', 'rounded', 'neck'] as const) expect(steps.some((s) => s.item.targets.includes(t))).toBe(true);
    }
  });
  it('rotates through every move in three training days, then repeats', () => {
    expect(new Set([0, 1, 2].flatMap(ids))).toEqual(new Set(['chin_tuck', 'doorway_pec', 'thoracic_extension', 'wall_angel', 'hip_flexor', 'dead_bug', 'glute_bridge']));
    expect(ids(1)).not.toEqual(ids(0));
    expect(ids(3)).toEqual(ids(0));
  });
});

describe('rolling routine', () => {
  it('does both legs and sides in about 5 minutes', () => {
    const steps = buildRoll();
    expect(steps).toHaveLength(7);
    expect(steps.reduce((n, s) => n + s.seconds, 0)).toBe(300);
  });
});

import { estimateMinutes } from '../src/generate';
describe('session length and names', () => {
  it('keeps every workout within 40 minutes and names unique', () => {
    for (const gym of Object.values(PRESETS)) for (const days of [2, 3, 4, 5, 6]) for (const posture of [true, false]) {
      const g = generateProgram({ gym, days, posture });
      for (const w of g.workouts) expect(estimateMinutes(w.exercises.map((x) => x.sets))).toBeLessThanOrEqual(40);
      expect(new Set(g.workouts.map((w) => w.name)).size).toBe(g.workouts.length);
    }
  });
});

describe('daily stretch set', () => {
  it('covers pelvis, shoulders and neck, is stable per seed, and fits the time', () => {
    const a = buildDailyStretch(20261217, 5);
    const b = buildDailyStretch(20261217, 5);
    expect(a.map((s) => s.item.id + s.side)).toEqual(b.map((s) => s.item.id + s.side));
    for (const t of ['apt', 'rounded', 'neck'] as const) expect(a.some((s) => s.item.targets.includes(t))).toBe(true);
    expect(a.reduce((n, s) => n + s.seconds, 0)).toBeLessThanOrEqual(6.5 * 60);
    const pos = a.map((s) => ({ floor: 0, kneel: 1, stand: 2 })[s.item.pos]);
    expect(pos).toEqual([...pos].sort());
  });
  it('varies across days', () => {
    const sets = new Set(Array.from({ length: 12 }, (_, d) => buildDailyStretch(20261201 + d).map((s) => s.item.id).join()));
    expect(sets.size).toBeGreaterThan(2);
  });
});
