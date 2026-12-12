import { observe, prescribe, newState, PLAIN_LOAD, type ExerciseState, type LatticeEntry, type LoadModel, type LoggedSet, type Prescription, type Target, type EngineConfig } from '../src';

/** A synthetic lifter with a known true strength, used by golden scenarios. */
export interface Lifter {
  e: number;
  k: number;
  f: number;
  /** logged RIR = true RIR + rirBias (positive = over-reports reps in reserve) */
  rirBias?: number;
}

export function stateWith(e: number, over: Partial<ExerciseState> = {}): ExerciseState {
  return { ...newState(), e, nObs: 5, lastDay: 0, ...over };
}

/** What a perfect lifter achieves when asked for `rir` in reserve at this load and set index. */
export function perform(l: Lifter, total: number, j: number, rir: number): { reps: number; loggedRir: number } {
  const eSet = l.e * Math.pow(1 - l.f, j - 1);
  const cap = l.k * (eSet / total - 1);
  const reps = Math.max(0, Math.floor(cap - rir + 1e-9));
  const trueRir = Math.max(0, cap - reps);
  return { reps, loggedRir: Math.max(0, Math.min(6, Math.round(trueRir + (l.rirBias ?? 0)))) };
}

export interface SessionOpts {
  state: ExerciseState;
  lifter: Lifter;
  lattice: LatticeEntry[];
  model?: LoadModel;
  bodyweight?: number;
  target: Target;
  sets: number;
  day: number;
  seqStart?: number;
  prefs?: { weightMatch?: boolean; expandRepRange?: boolean };
  isDeload?: boolean;
  logRir?: boolean;
  cfg?: Partial<EngineConfig>;
}

export interface SessionResult {
  state: ExerciseState;
  rx: Prescription[];
  logged: LoggedSet[];
}

export function runSession(o: SessionOpts): SessionResult {
  const model = o.model ?? PLAIN_LOAD;
  const bw = o.bodyweight ?? 0;
  let st = o.state;
  const rx: Prescription[] = [];
  const logged: LoggedSet[] = [];
  let prevExt: number | null = null;
  let last: { reps: number; rir: number | null; prescribedReps: number; targetRir: number } | null = null;
  for (let j = 1; j <= o.sets; j++) {
    const p = prescribe({ state: st, lattice: o.lattice, model, bodyweight: bw, target: o.target, workingIndex: j, prevExt, last, prefs: o.prefs, cfg: o.cfg });
    rx.push(p);
    if (p.status === 'calibrate' || p.status === 'fix') break;
    const perf = perform(o.lifter, p.total, j, o.target.rir);
    const set: LoggedSet = {
      seq: (o.seqStart ?? 0) + j,
      day: o.day,
      ext: p.entry.ext,
      reps: perf.reps,
      rir: o.logRir === false ? null : perf.loggedRir,
      type: 'standard',
      workingIndex: j,
      isDeload: o.isDeload,
    };
    logged.push(set);
    st = observe(st, set, { model, bodyweight: bw }, o.cfg).state;
    prevExt = p.entry.ext;
    last = { reps: set.reps, rir: set.rir, prescribedReps: p.reps, targetRir: o.target.rir };
  }
  return { state: st, rx, logged };
}

export function platesLattice(step: number, max = 150): LatticeEntry[] {
  const out: LatticeEntry[] = [];
  for (let v = step; v <= max; v += step) out.push({ ext: Math.round(v * 100) / 100, label: `${Math.round(v * 100) / 100} kg` });
  return out;
}
