import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fatigued, observe, predictedReps, prescribe, totalLoad, roundHalfDown,
  type ExerciseState, type FixOption, type LatticeEntry, type LoggedSet, type Prescription, type Target,
} from '@plateline/engine';
import type { DemoExercise } from './demo';
import { haptic } from './haptics';
import { getProfile } from './profile';

export interface LoggedRow {
  j: number;
  ext: number;
  label: string;
  reps: number;
  rir: number;
  /** what the app asked for (null for a calibration set) */
  plannedReps: number | null;
  plannedExt: number | null;
  plannedLabel: string | null;
  asPlanned: boolean;
}

export interface Run {
  def: DemoExercise;
  st: ExerciseState;
  startE: number | null;
  target: Target;
  lattice: LatticeEntry[];
  logged: LoggedRow[];
  /** one-off choice from the fix card: log against this instead of a target */
  forced: { ext: number; label: string; reps: number; note: string } | null;
  /** once the user accepts a fix, later sets of this exercise reuse it silently */
  fixAccepted: boolean;
}

export interface Snapshot {
  exIdx: number;
  runs: Run[];
  rest: number | null;
}

const initialRuns = (defs: DemoExercise[]): Run[] =>
  defs.map((def) => ({
    def,
    st: def.start ?? ({} as ExerciseState),
    startE: def.start?.e ?? null,
    target: { ...def.target },
    lattice: def.lattice,
    logged: [],
    forced: null,
    fixAccepted: false,
  }));

// newState() is needed for first-time exercises; import lazily to keep the top of file readable
import { newState } from '@plateline/engine';
const todayDay = () => Math.floor(Date.now() / 86400000);
const freshRuns = (defs: DemoExercise[]): Run[] => initialRuns(defs).map((r) => (r.def.start ? r : { ...r, st: r.def.prior ?? newState() }));

export function prescriptionFor(run: Run): Prescription {
  const j = run.logged.length + 1;
  const last = run.logged[run.logged.length - 1];
  return prescribe({
    state: run.st,
    day: todayDay(),
    lattice: run.lattice,
    model: run.def.model,
    bodyweight: run.def.bodyweight,
    target: run.target,
    workingIndex: j,
    prevExt: last?.ext ?? null,
    last: last && last.plannedReps !== null ? { reps: last.reps, rir: last.rir, prescribedReps: last.plannedReps, targetRir: run.target.rir } : null,
    prefs: { weightMatch: run.def.weightMatch, expandRepRange: run.def.expandRepRange },
  });
}

/** Human wording for a load entry: bands are named, bodyweight shows added weight. */
export function loadText(kind: 'band' | 'bodyweight' | 'weights', label: string, ext: number): string {
  if (kind === 'band') return `${label} band`;
  if (kind === 'weights') return label;
  return ext === 0 ? 'Bodyweight' : `Bodyweight ${label}`;
}

/** What the app would ask for next session, from the updated estimate. */
export function nextTime(run: Run): string {
  const p = prescribe({
    state: run.st, day: todayDay() + 2, lattice: run.lattice, model: run.def.model, bodyweight: run.def.bodyweight,
    target: run.target, workingIndex: 1, prefs: { weightMatch: run.def.weightMatch, expandRepRange: run.def.expandRepRange },
  });
  if (p.status === 'calibrate' || p.status === 'fix') return 'Pick a load you can control';
  return `${loadText(run.def.kind, p.entry.label, p.entry.ext)} × ${p.reps}`;
}

export function lastTimeText(run: Run): string {
  return run.def.lastTime;
}

/** Predicted reps for every option, for the "why" drawer. */
export function ladderTable(run: Run): { label: string; ext: number; reps: number; inRange: boolean }[] {
  if (!run.st.nObs) return [];
  const j = run.logged.length + 1;
  const eNow = run.st.e * (run.st.uDay !== null ? Math.exp(run.st.u) : 1);
  const eSet = fatigued(eNow, run.st.f, j);
  return run.lattice
    .map((l) => {
      const reps = roundHalfDown(predictedReps(eSet, totalLoad(run.def.model, l.ext, run.def.bodyweight), run.st.k, run.target.rir));
      return { label: l.label, ext: l.ext, reps, inRange: reps >= run.target.repMin && reps <= run.target.repMax };
    })
    .filter((r) => r.reps >= 1 && r.reps <= 40);
}

const RUNS_KEY = 'plateline.workoutRuns.v1';
export function clearActiveWorkout() {
  try { localStorage.removeItem(RUNS_KEY); } catch { /* ignore */ }
}
function loadSavedRuns(key: string | undefined): { exIdx: number; runs: Run[]; restEndsAt: number | null; finished: boolean; warmUpDone?: boolean } | null {
  if (!key) return null;
  try {
    const raw = localStorage.getItem(RUNS_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    const valid =
      d &&
      d.key === key &&
      Array.isArray(d.runs) &&
      d.runs.length > 0 &&
      d.runs.every((r: Run) => r?.def?.id && r?.st && Array.isArray(r?.lattice) && Array.isArray(r?.logged));
    if (valid) return d;
  } catch { /* ignore */ }
  return null;
}

export function useWorkout(defs: DemoExercise[], sessionKey?: string, includeWarmUp = false) {
  const saved = useMemo(() => loadSavedRuns(sessionKey), [sessionKey]);
  const [exIdx, setExIdx] = useState(() => Math.min(saved?.exIdx ?? 0, Math.max(0, (saved?.runs ?? defs).length - 1)));
  const [runs, setRuns] = useState<Run[]>(() => saved?.runs ?? freshRuns(defs));
  const [restEndsAt, setRestEndsAt] = useState<number | null>(() => saved?.restEndsAt ?? null);
  const [undo, setUndo] = useState<Snapshot | null>(null);
  const [finished, setFinished] = useState(() => saved?.finished ?? false);
  const [warmUpDone, setWarmUpDone] = useState(() => saved?.warmUpDone ?? !includeWarmUp);

  useEffect(() => {
    if (!sessionKey) return;
    try { localStorage.setItem(RUNS_KEY, JSON.stringify({ key: sessionKey, exIdx, runs, restEndsAt, finished, warmUpDone })); } catch { /* ignore */ }
  }, [sessionKey, exIdx, runs, restEndsAt, finished, warmUpDone]);

  const safeIdx = Math.min(exIdx, Math.max(0, runs.length - 1));
  const run = runs[safeIdx]!;
  const rx = useMemo(() => prescriptionFor(run), [run]);
  const done = run.logged.length >= run.def.sets;

  /** swap the current exercise for another one; only before its first logged set */
  const replaceCurrent = useCallback((def: DemoExercise) => {
    setRuns((rs) => rs.map((r, i) => (i === exIdx && r.logged.length === 0 ? freshRuns([def])[0]! : r)));
    setRestEndsAt(null);
    setUndo(null);
  }, [exIdx]);

  /** drop the current exercise from this session only; sets already logged stay in the record */
  const skipCurrent = useCallback(() => {
    setUndo(null);
    setRestEndsAt(null);
    if (run.logged.length > 0) { // keep what was logged, move on
      if (exIdx + 1 >= runs.length) setFinished(true); else setExIdx(exIdx + 1);
      return;
    }
    if (runs.length <= 1) { setFinished(true); return; }
    const nextRuns = runs.filter((_, i) => i !== exIdx);
    setRuns(nextRuns);
    if (exIdx >= runs.length - 1) {
      setExIdx(Math.max(0, nextRuns.length - 1));
      setFinished(true);
    }
  }, [exIdx, run, runs]);

  /** add or remove seconds on the running rest timer; going to zero ends it */
  const adjustRest = useCallback((secs: number) => {
    setRestEndsAt((t) => (t === null ? t : t + secs * 1000 <= Date.now() + 1000 ? Date.now() : t + secs * 1000));
  }, []);

  const finishNow = useCallback(() => { setUndo(null); setRestEndsAt(null); setFinished(true); }, []);

  /** minutes left if nothing is skipped */
  const minutesLeft = useMemo(() => {
    const secs = runs.slice(exIdx).reduce((n, r) => n + Math.max(0, r.def.sets - r.logged.length) * (40 + r.def.rest), 0);
    return Math.max(1, Math.round(secs / 60));
  }, [runs, exIdx]);

  const patch = useCallback((fn: (r: Run) => Run) => setRuns((rs) => rs.map((r, i) => (i === exIdx ? fn(r) : r))), [exIdx]);

  const logSet = useCallback(
    (ext: number, label: string, reps: number, rir: number, asPlanned: boolean) => {
      haptic(15);
      setUndo({ exIdx, runs, rest: restEndsAt });
      const j = run.logged.length + 1;
      const set: LoggedSet = {
        seq: Date.now(),
        day: todayDay(),
        ext,
        reps,
        rir,
        type: 'standard',
        workingIndex: j,
        ...(run.def.isDeload ? { isDeload: true } : {}),
      };
      const planned = rx.status === 'ok' || rx.status === 'matched' || rx.status === 'expanded' ? rx : null;
      patch((r) => ({
        ...r,
        st: observe(r.st, set, { model: r.def.model, bodyweight: r.def.bodyweight }).state,
        forced: null,
        logged: [
          ...r.logged,
          { j, ext, label, reps, rir, plannedReps: planned?.reps ?? null, plannedExt: planned?.entry.ext ?? null, plannedLabel: planned?.entry.label ?? null, asPlanned },
        ],
      }));
      if (j >= run.def.sets) {
        setRestEndsAt(null);
        if (exIdx + 1 >= runs.length) setFinished(true);
        else setExIdx(exIdx + 1);
      } else {
        setRestEndsAt(Date.now() + run.def.rest * 1000);
      }
    },
    [exIdx, run, rx, patch, runs, restEndsAt],
  );

  const doUndo = useCallback(() => {
    if (!undo) return;
    setRuns(undo.runs);
    setExIdx(undo.exIdx);
    setRestEndsAt(undo.rest);
    setUndo(null);
  }, [undo]);

  const applyFix = useCallback(
    (o: FixOption) => {
      patch((r) => {
        if (o.kind === 'widen_range') return { ...r, fixAccepted: true, target: { ...r.target, repMin: o.range[0], repMax: o.range[1] } };
        if (o.kind === 'change_rir') return { ...r, target: { ...r.target, rir: o.rir } };
        if (o.kind === 'add_increment') {
          const lattice = [...r.lattice, { ext: o.ext, label: `New band ≈ ${o.ext} kg` }].sort((a, b) => a.ext - b.ext);
          return { ...r, lattice };
        }
        return { ...r, forced: { ext: o.entry.ext, label: o.entry.label, reps: o.reps, note: 'Outside your range: logged without a target' } };
      });
    },
    [patch],
  );

  const next = useCallback(() => {
    setUndo(null);
    setRestEndsAt(null);
    if (exIdx + 1 >= runs.length) setFinished(true);
    else setExIdx(exIdx + 1);
  }, [exIdx, runs.length]);

  const restart = useCallback(() => {
    clearActiveWorkout();
    setRuns(freshRuns(defs));
    setExIdx(0);
    setRestEndsAt(null);
    setUndo(null);
    setFinished(false);
  }, [defs]);

  // a fix the user already accepted for this exercise is re-applied silently on later sets
  useEffect(() => {
    if (rx.status !== 'fix' || !run.fixAccepted || run.forced) return;
    const o = rx.options.find((x) => x.kind === 'widen_range') ?? rx.options.find((x) => x.kind === 'accept_out_of_range');
    if (o) applyFix(o);
  }, [rx, run.fixAccepted, run.forced, applyFix]);

  // undo is offered for a short while only
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 10_000);
    return () => clearTimeout(t);
  }, [undo]);

  const finishWarmUp = useCallback(() => setWarmUpDone(true), []);

  return { exIdx, runs, run, rx, done, finished, warmUpDone, finishWarmUp, restEndsAt, setRestEndsAt, undo, setUndo, replaceCurrent, skipCurrent, adjustRest, finishNow, minutesLeft, logSet, doUndo, applyFix, next, restart };
}
