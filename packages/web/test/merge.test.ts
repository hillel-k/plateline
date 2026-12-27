import { describe, expect, it } from 'vitest';
import { mergeProfiles, syncStep, withDefaults } from '../src/lib/merge';
import type { Profile } from '../src/lib/profile';

const base = { onboarded: true, exp: null, maxReps: {}, week: 0, completed: [], doneOn: {}, history: {}, states: {}, strength: {}, recent: [], postureChecks: [], stretchDays: [] } as unknown as Profile;
const session = (d: string) => ({ d, s: [{ r: 8, l: '10 kg', e: 8 }] });

describe('merging two copies of a profile', () => {
  const phone = { ...base, days: 3, completed: ['w2'], history: { push_up: [session('2026-12-22')] }, recent: [{ date: '2026-12-22', name: 'B', sets: 9, minutes: 30 }] };
  const server = { ...base, days: 4, completed: ['w1'], history: { push_up: [session('2026-12-20')] }, recent: [{ date: '2026-12-20', name: 'A', sets: 9, minutes: 30 }] };
  const m = mergeProfiles(phone, server);
  it('keeps sessions from both', () => {
    expect(m.history.push_up!.map((e) => e.d)).toEqual(['2026-12-20', '2026-12-22']);
    expect(m.recent.map((r) => r.name)).toEqual(['B', 'A']);
    expect(m.completed.sort()).toEqual(['w1', 'w2']);
  });
  it('takes settings from the newer copy and adds nothing twice', () => {
    expect(m.days).toBe(3);
    expect(mergeProfiles(m, m)).toEqual(m);
  });
});

describe('choosing a sync step', () => {
  const o = { user: 'a', mark: { user: 'a', at: 10 }, localAt: 10, remoteAt: 10, onboarded: true };
  it('covers each case', () => {
    expect(syncStep(o)).toBe('none');
    expect(syncStep({ ...o, localAt: 11 })).toBe('push');
    expect(syncStep({ ...o, remoteAt: 12 })).toBe('pull');
    expect(syncStep({ ...o, localAt: 11, remoteAt: 12 })).toBe('merge');
    expect(syncStep({ ...o, mark: null, localAt: 0 })).toBe('merge');
    expect(syncStep({ ...o, mark: null, onboarded: false })).toBe('pull');
    expect(syncStep({ ...o, user: 'b' })).toBe('pull');
    expect(syncStep({ ...o, onboarded: false, localAt: 11 })).toBe('push');
    expect(syncStep({ ...o, user: 'b', remoteAt: null })).toBe('push');
  });
});

describe('default routines from the server', () => {
  const file = { routines: [{ id: 'a', name: 'A', moves: [{ name: 'x' }] }] };
  it('adds a new file once, and leaves a removed routine removed', () => {
    const added = withDefaults({ routines: [], defaultRoutines: '' }, file)!;
    expect(added.routines.map((r) => r.id)).toEqual(['a']);
    expect(withDefaults({ ...added, routines: [] }, file)).toBeNull();
    expect(withDefaults({ routines: [], defaultRoutines: '' }, null)).toBeNull();
  });
});
