import { useEffect, useState } from 'react';
import type { Experience, ExerciseState } from '@plateline/engine';
import { PRESET_SELECTIONS, type Selection } from './gym';

export interface Settings {
  restSeconds: number;
  alerts: boolean;
  targetMin: number;
  targetMax: number;
}
export interface PostureRecord { date: string; cva: number; headOverShoulderCm: number; shoulderOverAnkleCm: number }
export interface Profile {
  onboarded: boolean;
  sel: Selection;
  bodyweight: number;
  days: number;
  exp: Experience | null;
  maxReps: Record<string, number | null>;
  settings: Settings;
  /** workout ids finished in the current week */
  completed: string[];
  /** 0-based week of the block */
  week: number;
  /** latest estimator state per exercise id */
  states: Record<string, ExerciseState>;
  /** strength estimate after each finished session, per exercise id */
  strength: Record<string, number[]>;
  recent: { name: string; sets: number; minutes: number }[];
  sample: boolean;
  /** lean the program toward pulling and add upper-back work */
  posture: boolean;
  /** show the optional mobility routine */
  mobility: boolean;
  /** show a one-line form cue under the exercise name */
  cues: boolean;
  /** exercises the user always wants replaced: original id -> replacement id */
  swaps: Record<string, string>;
  /** side-photo posture checks: numbers only, the photo is never stored */
  postureChecks: PostureRecord[];
}

export const DEFAULT_PROFILE: Profile = {
  onboarded: false,
  sel: PRESET_SELECTIONS[1]!.sel,
  bodyweight: 75,
  days: 4,
  exp: null,
  maxReps: {},
  settings: { restSeconds: 60, alerts: true, targetMin: 8, targetMax: 16 },
  completed: [],
  week: 0,
  states: {},
  strength: {},
  recent: [],
  sample: false,
  posture: true,
  mobility: true,
  cues: true,
  swaps: {},
  postureChecks: [],
};

const KEY = 'plateline.v1';
function load(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_PROFILE, ...JSON.parse(raw), settings: { ...DEFAULT_PROFILE.settings, ...(JSON.parse(raw).settings ?? {}) } };
  } catch { /* storage unavailable or corrupt: start fresh */ }
  return DEFAULT_PROFILE;
}

let state: Profile = load();
const subs = new Set<(p: Profile) => void>();

export function updateProfile(patch: Partial<Profile> | ((p: Profile) => Partial<Profile>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
  subs.forEach((f) => f(state));
}
export function resetProfile() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  state = DEFAULT_PROFILE;
  subs.forEach((f) => f(state));
}
export const getProfile = () => state;

export function useProfile(): Profile {
  const [p, setP] = useState(state);
  useEffect(() => {
    subs.add(setP);
    setP(state);
    return () => void subs.delete(setP);
  }, []);
  return p;
}
