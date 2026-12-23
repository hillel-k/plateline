import { describe, expect, it } from 'vitest';
import { loggedSets } from '../src/lib/logged';

const set = { r: 8, l: '10 kg', e: 8 };

describe('sets counted as done this week', () => {
  it('counts what was logged, not what the workout planned', () => {
    const history = { push_up: [{ d: '2026-12-16', s: [set, set, set] }, { d: '2026-12-23', s: [set] }] };
    expect(loggedSets({ history, doneOn: { w1: '2026-12-23' } })).toEqual([{ exerciseId: 'push_up', type: 'standard' }]);
    expect(loggedSets({ history, doneOn: {} })).toEqual([]);
  });
});
