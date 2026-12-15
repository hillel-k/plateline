import { it } from 'vitest';
import { generateProgram, gymFromSelection, PRESETS, SEED_BY_ID, weeklyVolume, estimateMinutes, restFor } from '../src';
const bandsDb = { id: 'x', name: 'x', items: [...PRESETS.bands_starter!.items, { id: 'db', kind: 'adjustable_dumbbells', label: 'db', params: { min: 2.5, max: 24, step: 2.5 } }] };
it('audit', () => {
  for (const [gn, gym] of [['bands', PRESETS.bands_starter!], ['bands+db', bandsDb]] as const) for (const days of [2, 3, 4, 5]) for (const posture of [true, false]) {
    const p = generateProgram({ gym, days, posture });
    const sets = p.workouts.flatMap((w) => w.exercises.flatMap((e) => Array.from({ length: e.sets }, () => ({ exerciseId: e.exerciseId, type: 'standard' as const }))));
    const v = weeklyVolume(sets, (id) => SEED_BY_ID[id]!.muscles);
    const freq: Record<string, number> = {};
    for (const w of p.workouts) { const ms = new Set(w.exercises.flatMap((e) => SEED_BY_ID[e.exerciseId]!.muscles.filter((m) => m.role === 'primary').map((m) => m.muscle))); for (const m of ms) freq[m] = (freq[m] ?? 0) + 1; }
    console.log(`\n== ${gn} days=${days} posture=${posture} ${p.split} bal=${JSON.stringify(p.balance)}`);
    for (const w of p.workouts) console.log(`  ${w.name} [${estimateMinutes(w.exercises.map((x) => x.sets), w.exercises.map((x) => restFor(SEED_BY_ID[x.exerciseId]!)))}m]: ${w.exercises.map((e) => `${e.exerciseId}x${e.sets}`).join(', ')}`);
    console.log('  vol:', Object.entries(v).sort((a, b) => b[1] - a[1]).map(([m, n]) => `${m}=${n}(f${freq[m] ?? 0})`).join(' '));
  }
});
