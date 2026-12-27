import { describe, expect, it } from 'vitest';
import { buildCustom, parseRoutines } from '../src';

const move = { name: 'Breathe', cue: 'Lie down.', seconds: 50, sides: 2, sets: 3, breath: [5, 5] };

describe('imported routines', () => {
  it('expands every set and side', () => {
    const [r] = parseRoutines({ routines: [{ id: 'a', name: 'A', moves: [move] }] });
    const steps = buildCustom(r!);
    expect(steps.map((s) => s.side)).toEqual([1, 2, 1, 2, 1, 2]);
    expect(steps[0]!.item.phases).toHaveLength(2);
  });
  it('drops junk and unsafe links', () => {
    expect(parseRoutines('nonsense')).toEqual([]);
    expect(parseRoutines([{ id: 'a', name: 'A', moves: [] }, null])).toEqual([]);
    const [r] = parseRoutines([{ id: 'a', name: 'A', moves: [{ name: 'x', video: 'javascript:alert(1)', seconds: 1e9, sets: -2 }] }]);
    expect(r!.moves[0]).toEqual({ name: 'x', cue: '', seconds: 600, sides: 1, sets: 1 });
  });
});
