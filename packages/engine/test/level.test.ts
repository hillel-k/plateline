import { describe, expect, it } from 'vitest';
import { generateProgram, levelOf, PRESETS, SEED_BY_ID, type MaxReps, type Experience } from '../src';

const gym = PRESETS.bands_starter!;
const ids = (experience: Experience, maxReps: MaxReps = {}, known: string[] = []) =>
  generateProgram({ gym, days: 4, experience, maxReps, known, posture: true }).workouts.flatMap((w) => w.exercises.map((x) => x.exerciseId));
const hardest = (list: string[]) => Math.max(...list.map((id) => levelOf(SEED_BY_ID[id]!)));

describe('exercise difficulty', () => {
  it('gives a beginner no advanced movements', () => {
    expect(ids('new')).not.toContain('archer_push_up');
    expect(hardest(ids('under_1y'))).toBeLessThan(3);
  });
  it('lets a tested rep count overrule the training history', () => {
    const list = ids('over_3y', { pushup: 3 });
    expect(list).not.toContain('archer_push_up');
    expect(list).not.toContain('push_up');
  });
  it('keeps an exercise the user already does', () => {
    expect(ids('new', {}, ['archer_push_up'])).toContain('archer_push_up');
  });
});
