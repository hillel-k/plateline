/**
 * Equipment is data, not code paths. Add a kind with `registerEquipmentKind`
 * (or ship it in this file) and every exercise, gym profile and solver call picks it up.
 */
import type { LatticeEntry, LoadModel } from './types';
import { PLAIN_LOAD } from './types';
import {
  addedLoadLattice,
  bandLattice,
  barbellLattice,
  dumbbellLattice,
  listLattice,
  rangeLattice,
  stackLattice,
  type Band,
  type PlateInventory,
} from './lattice';

export interface EquipmentKindDef {
  id: string;
  label: string;
  /** 'load' kinds provide a lattice; 'enabler' kinds only unlock exercises (bench, anchor, bar). */
  category: 'load' | 'enabler';
  /** Short human hint shown in the setup UI. */
  paramsHint?: string;
  build?: (params: any) => LatticeEntry[];
  loadModel?: (params: any) => LoadModel;
}

export interface EquipmentItem {
  id: string;
  kind: string;
  label: string;
  params?: any;
}

export interface Gym {
  id: string;
  name: string;
  items: EquipmentItem[];
}

const registry = new Map<string, EquipmentKindDef>();

export function registerEquipmentKind(def: EquipmentKindDef): void {
  registry.set(def.id, def);
}
export function getEquipmentKind(id: string): EquipmentKindDef | undefined {
  return registry.get(id);
}
export function listEquipmentKinds(): EquipmentKindDef[] {
  return [...registry.values()];
}

const enabler = (id: string, label: string): EquipmentKindDef => ({ id, label, category: 'enabler' });

[
  {
    id: 'loop_band',
    label: 'Resistance bands (loop / tube)',
    category: 'load',
    paramsHint: 'Each band: colour/label and rated resistance in kg; how many you own; max bands stacked.',
    build: (p: { bands: Band[]; maxStack?: number }) => bandLattice(p.bands, p.maxStack ?? 3),
  },
  {
    id: 'assist_band',
    label: 'Assistance bands (for pull-ups, dips)',
    category: 'load',
    paramsHint: 'Each band: label and assistance in kg. Progress means LESS assistance.',
    build: (p: { bands: Band[]; maxStack?: number }) => bandLattice(p.bands, p.maxStack ?? 2),
    loadModel: () => ({ base: 0, bwCoef: 1, sign: -1 }) as LoadModel,
  },
  {
    id: 'dumbbells',
    label: 'Fixed dumbbells',
    category: 'load',
    build: (p: { weights: number[]; hands?: 1 | 2 }) => dumbbellLattice(p.weights, p.hands ?? 2),
  },
  {
    id: 'adjustable_dumbbells',
    label: 'Adjustable dumbbells',
    category: 'load',
    build: (p: { min: number; max: number; step: number; hands?: 1 | 2 }) =>
      dumbbellLattice(rangeLattice(p.min, p.max, p.step).map((e) => e.ext), p.hands ?? 2),
  },
  {
    id: 'kettlebells',
    label: 'Kettlebells',
    category: 'load',
    build: (p: { weights: number[] }) => listLattice(p.weights),
  },
  {
    id: 'barbell',
    label: 'Barbell and plates',
    category: 'load',
    build: (p: PlateInventory) => barbellLattice(p),
  },
  {
    id: 'machine_stack',
    label: 'Weight-stack machine',
    category: 'load',
    build: (p: { stack: number[]; addOns?: number[] }) => stackLattice(p.stack, p.addOns ?? []),
    loadModel: (p: { base?: number }) => ({ base: p.base ?? 0, bwCoef: 0, sign: 1 }) as LoadModel,
  },
  {
    id: 'cable_stack',
    label: 'Cable station',
    category: 'load',
    build: (p: { stack: number[]; addOns?: number[] }) => stackLattice(p.stack, p.addOns ?? []),
  },
  {
    id: 'weighted_belt',
    label: 'Dip belt / weight vest / plate for bodyweight work',
    category: 'load',
    build: (p: { added: number[] }) => addedLoadLattice(p.added),
  },
  enabler('pullup_bar', 'Pull-up bar'),
  enabler('door_anchor', 'Door anchor / band anchor point'),
  enabler('bench', 'Bench'),
  enabler('rack', 'Squat rack'),
  enabler('suspension_trainer', 'Suspension trainer / rings'),
  enabler('sturdy_table', 'Sturdy table (inverted rows)'),
  enabler('step_or_box', 'Step or box'),
].forEach((d) => registerEquipmentKind(d as EquipmentKindDef));

/** Built-in: bodyweight needs no equipment. */
export const BODYWEIGHT_KIND = 'bodyweight';

export interface ExerciseMuscle {
  muscle: string;
  role: 'primary' | 'secondary';
  /** Overrides the configured primary / secondary weight. */
  weight?: number;
}

export interface Exercise {
  id: string;
  name: string;
  pattern: string;
  mechanic: 'compound' | 'isolation';
  /** Kind providing the load: a registered kind id or 'bodyweight'. */
  loadSource: string;
  /** Enabler kinds that must be present. */
  requires?: string[];
  muscles: ExerciseMuscle[];
  /** Fraction of bodyweight moved (push-up 0.64). Editable estimate. */
  bwCoef?: number;
  /** Constant resistance added to what the user logs (machine sled, band pre-stretch). */
  baseResistance?: number;
  unilateral?: boolean;
  /** Reps default for this exercise type. */
  repRange?: [number, number];
  /** Exercises sharing a group are progressions of each other, easiest first. */
  progressionGroup?: string;
  /** One short form cue shown quietly during the exercise. Our own wording. */
  cue?: string;
  /** Loads the main muscle hard while it is long (overhead triceps, Romanian deadlift, deep split squat). Generator tiebreak. */
  stretch?: boolean;
  /** False for light bodyweight/posture drills tracked by reps & effort rather than computed kg. */
  trackLoad?: boolean;
  /** Ladder step bigger than this share of e makes rep-first the default. */
}

export interface ResolvedExercise {
  feasible: boolean;
  missing: string[];
  lattice: LatticeEntry[];
  model: LoadModel;
  /** item that provides the load (undefined for pure bodyweight) */
  source?: EquipmentItem;
}

/** Equipment that can stand in for a required load source (an adjustable set serves exercises written for fixed dumbbells). */
const SUBSTITUTES: Record<string, string[]> = { dumbbells: ['adjustable_dumbbells'] };

/** Which lattice and load model an exercise gets in a given gym. */
export function resolveExercise(ex: Exercise, gym: Gym): ResolvedExercise {
  const have = new Set(gym.items.map((i) => i.kind));
  const missing = (ex.requires ?? []).filter((k) => !have.has(k));
  const bw = ex.bwCoef ?? 0;
  const base = ex.baseResistance ?? 0;

  if (ex.loadSource === BODYWEIGHT_KIND) {
    const belt = gym.items.find((i) => i.kind === 'weighted_belt');
    const lattice = addedLoadLattice(belt ? (getEquipmentKind('weighted_belt')!.build!(belt.params) .map((e) => e.ext).filter((v) => v > 0)) : []);
    return { feasible: missing.length === 0, missing, lattice, model: { base, bwCoef: bw || 1, sign: 1 }, source: belt };
  }
  const kind = getEquipmentKind(ex.loadSource);
  const src = gym.items.find((i) => i.kind === ex.loadSource || (SUBSTITUTES[ex.loadSource] ?? []).includes(i.kind));
  if (!kind || !kind.build) return { feasible: false, missing: [...missing, ex.loadSource], lattice: [], model: PLAIN_LOAD };
  if (!src) return { feasible: false, missing: [...missing, ex.loadSource], lattice: [], model: PLAIN_LOAD };
  const sk = getEquipmentKind(src.kind) ?? kind;
  const m = sk.loadModel ? sk.loadModel(src.params) : PLAIN_LOAD;
  return {
    feasible: missing.length === 0,
    missing,
    lattice: (sk.build ?? kind.build)!(src.params),
    model: { base: m.base + base, bwCoef: m.bwCoef || bw, sign: m.sign },
    source: src,
  };
}

export function availableExercises(gym: Gym, exercises: Exercise[]): Exercise[] {
  return exercises.filter((e) => resolveExercise(e, gym).feasible);
}

/** For the setup UI: which single missing item would unlock the most exercises. */
export function unlockSuggestions(gym: Gym, exercises: Exercise[]): { kind: string; unlocks: number }[] {
  const counts = new Map<string, number>();
  for (const ex of exercises) {
    const r = resolveExercise(ex, gym);
    if (!r.feasible && r.missing.length === 1) counts.set(r.missing[0]!, (counts.get(r.missing[0]!) ?? 0) + 1);
  }
  return [...counts.entries()].map(([kind, unlocks]) => ({ kind, unlocks })).sort((a, b) => b.unlocks - a.unlocks);
}

/** Build a gym from a checklist: kind id -> params (omit params for enablers). */
export function gymFromSelection(id: string, name: string, selection: Record<string, unknown>): Gym {
  const items: EquipmentItem[] = [];
  for (const [kind, params] of Object.entries(selection)) {
    const def = getEquipmentKind(kind);
    if (!def) throw new Error(`Unknown equipment kind: ${kind}`);
    if (def.category === 'load' && params === undefined) throw new Error(`Equipment ${kind} needs params`);
    items.push({ id: `${id}:${kind}`, kind, label: def.label, params });
  }
  return { id, name, items };
}
