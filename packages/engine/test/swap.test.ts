import { describe, expect, it } from 'vitest';
import { alternatives, nextProgression, PRESETS, SEED_BY_ID, resolveExercise } from '../src';

describe('alternatives', () => {
  const gym = PRESETS.bands_starter!;
  it('are feasible, exclude the exercise itself and share its movement family', () => {
    const row = SEED_BY_ID.band_row!;
    const alts = alternatives(row, gym);
    expect(alts.length).toBeGreaterThanOrEqual(1);
    for (const a of alts) {
      expect(a.exercise.id).not.toBe('band_row');
      expect(resolveExercise(a.exercise, gym).feasible).toBe(true);
      expect(a.exercise.pattern).toBe('h_pull');
    }
  });
  it('lists the same movement before similar ones', () => {
    const alts = alternatives(SEED_BY_ID.band_face_pull!, gym);
    const firstSimilar = alts.findIndex((a) => a.note === 'Similar muscles');
    const lastSame = alts.map((a) => a.note).lastIndexOf('Same movement');
    expect(firstSimilar === -1 || lastSame < firstSimilar).toBe(true);
  });
});

describe('nextProgression', () => {
  it('returns the next feasible progression in the chain or null at the top', () => {
    const bw = PRESETS.bodyweight_only!;
    expect(nextProgression('push_up', bw)?.id).toBe('diamond_push_up');
    expect(nextProgression('archer_push_up', bw)).toBeNull();
    const bands = PRESETS.bands_starter!;
    expect(nextProgression('assisted_pull_up', bands)?.id).toBe('negative_pull_up');
    expect(nextProgression('pull_up', bands)).toBeNull();
  });
});
