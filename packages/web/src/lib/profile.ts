import { parseRoutines, type CustomRoutine } from '@plateline/engine';
import { useEffect, useState } from 'react';
import type { Experience, ExerciseState, WallAngelScore } from '@plateline/engine';
import { PRESET_SELECTIONS, type Selection } from './gym';

export interface Settings {
  restSeconds: number;
  alerts: boolean;
  targetMin: number;
  targetMax: number;
}
export interface NormPt { x: number; y: number }
export interface PostureRecord {
  date: string;
  kind?: 'v3' | 'battery_v2' | 'legacy_photo';
  /** v3 (solo phone check): session medians of 3 repeats each, with the spread (max - min) as repeatability */
  sacralDeg?: number;
  sacralSpread?: number;
  headFwdDeg?: number;
  headFwdSpread?: number;
  shoulderFwd?: number;
  shoulderFwdSpread?: number;
  /** ear-to-ankle height as a fraction of the frame, with the camera used: catches a changed phone distance next time */
  bodyHeight?: number;
  cam?: 'front' | 'rear';
  /** numbers whose repeats scattered too much: kept for history but left out of the trend */
  noisy?: ('sacralDeg' | 'headFwdDeg' | 'shoulderFwd')[];
  /** Wall & floor structural measures (cm) */
  ttwNaturalCm?: number;
  ttwRetractedCm?: number;
  owdCm?: number;
  acromionFloorLeftCm?: number;
  acromionFloorRightCm?: number;
  /** Ordinal Wall Angel contact score (0..3) */
  wallAngelScore?: WallAngelScore;
  /** Endurance holds (seconds) */
  plankSec?: number;
  scapHoldSec?: number;
  dnftSec?: number;
  /** Optional on-device IndexedDB Visual Mirror photo id (never leaves this phone) */
  mirrorPhotoId?: string;
  /** @deprecated legacy camera check metrics retained only to display historical entries */
  cva?: number;
  /** @deprecated */
  headOverShoulderCm?: number;
  /** @deprecated */
  shoulderOverHipCm?: number;
  /** @deprecated */
  shoulderOverAnkleCm?: number;
  /** @deprecated */
  headOverShoulderRatio?: number;
  /** @deprecated */
  shoulderOverHipRatio?: number;
  /** @deprecated */
  facing?: 1 | -1;
  /** @deprecated */
  frame?: Partial<Record<'elbow' | 'wrist' | 'tragus' | 'c7' | 'acromion' | 'hip' | 'markerTop' | 'markerBottom' | 'ankle', NormPt>>;
}
export interface HistoryEntry { d: string; s: { r: number; l: string; e: number }[] }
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
  /** workout id -> date it was finished, this week */
  doneOn: Record<string, string>;
  /** per exercise: what you did each session, newest last */
  history: Record<string, HistoryEntry[]>;
  /** newest first, kept to the last 60 */
  recent: { name: string; sets: number; minutes: number; date?: string }[];
  sample: boolean;
  /** lean the program toward pulling and add upper-back work */
  posture: boolean;
  /** show the optional mobility routine */
  mobility: boolean;
  /** show a one-line form cue under the exercise name */
  cues: boolean;
  /** exercises the user always wants replaced: original id -> replacement id */
  swaps: Record<string, string>;
  /** posture check history: structural cm, endurance seconds, and optional local mirror id (never photos in profile JSON) */
  postureChecks: PostureRecord[];
  /** remind about a posture check every 4 weeks on the Program screen */
  postureWeekly: boolean;
  /** days (yyyy-mm-dd) the daily stretch was finished; newest last, kept to the last 60 */
  stretchDays: string[];
  /** routines imported from a file; private to this account */
  routines: CustomRoutine[];
  /** which version of the server's default routines was last added, so a removed one stays removed */
  defaultRoutines: string;
  /** workout reminder notification at a set time on training days */
  reminders: { on: boolean; time: string };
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
  history: {},
  doneOn: {},
  recent: [],
  sample: false,
  posture: true,
  mobility: true,
  cues: true,
  swaps: {},
  postureChecks: [],
  postureWeekly: true,
  stretchDays: [],
  routines: [],
  defaultRoutines: '',
  reminders: { on: false, time: '18:00' },
};

const KEY = 'plateline.v1';
const BAK_KEY = 'plateline.v1.bak';

const asObj = <T extends Record<string, unknown>>(v: unknown, fallback: T): T =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as T) : fallback;

/** Safely normalize/migrate any saved or server-synced profile to the current schema. */
export function migrateProfile(raw: unknown): Profile {
  const p = asObj<Partial<Profile>>(raw, {});
  return {
    ...DEFAULT_PROFILE,
    ...p,
    settings: { ...DEFAULT_PROFILE.settings, ...asObj(p.settings, {}) },
    reminders: { ...DEFAULT_PROFILE.reminders, ...asObj(p.reminders, {}) },
    maxReps: asObj(p.maxReps, {}),
    states: asObj(p.states, {}),
    strength: asObj(p.strength, {}),
    doneOn: asObj(p.doneOn, {}),
    history: asObj(p.history, {}),
    swaps: asObj(p.swaps, {}),
    completed: Array.isArray(p.completed) ? p.completed : [],
    recent: Array.isArray(p.recent) ? p.recent : [],
    postureChecks: Array.isArray(p.postureChecks) ? p.postureChecks : [],
    routines: parseRoutines(p.routines),
    stretchDays: Array.isArray(p.stretchDays) ? p.stretchDays.filter((d) => typeof d === 'string').slice(-60) : [],
  };
}

function saveLocal(p: Profile): void {
  try {
    const json = JSON.stringify(p);
    localStorage.setItem(KEY, json);
    if (p.onboarded) localStorage.setItem(BAK_KEY, json);
  } catch { /* ignore */ }
}

function load(): Profile {
  for (const k of [KEY, BAK_KEY]) {
    try {
      const raw = localStorage.getItem(k);
      if (raw) return migrateProfile(JSON.parse(raw));
    } catch { /* try backup or start fresh */ }
  }
  return DEFAULT_PROFILE;
}

let state: Profile = load();
const subs = new Set<(p: Profile) => void>();

export function updateProfile(patch: Partial<Profile> | ((p: Profile) => Partial<Profile>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  saveLocal(state);
  subs.forEach((f) => f(state));
}
/** Replace the whole profile with one from the server. Not pushed back. */
export function replaceProfile(p: Partial<Profile>) {
  state = migrateProfile(p);
  saveLocal(state);
  subs.forEach((f) => f(state));
}
export const onProfileChange = (f: (p: Profile) => void) => { subs.add(f); return () => void subs.delete(f); };
export function resetProfile() {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(BAK_KEY);
  } catch { /* ignore */ }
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

export const POSTURE_INTERVAL_DAYS = 28;
/** null when never checked; whole days since the last check otherwise */
export function daysSincePostureCheck(p: Pick<Profile, 'postureChecks'>, now = Date.now()): number | null {
  const last = p.postureChecks.at(-1);
  return last ? Math.floor((now - new Date(last.date).getTime()) / 86400000) : null;
}
