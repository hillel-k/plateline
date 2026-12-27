/**
 * The user's own routines, imported from a file into their profile. Nothing here ships with content: a program someone
 * bought stays in their account and out of this (public) code.
 */
import type { MobilityItem, MobilityStep } from './mobility';

export interface CustomMove {
  name: string;
  cue: string;
  /** seconds per set (per side when sides is 2) */
  seconds: number;
  sides: 1 | 2;
  sets: number;
  /** seconds out and in, for breathing drills */
  breath?: [number, number];
  /** name of a built-in 3D position to show */
  figure?: string;
  /** https link to a demonstration */
  video?: string;
}
export interface CustomRoutine { id: string; name: string; note?: string; moves: CustomMove[] }

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const int = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : fallback;

function parseMove(raw: unknown): CustomMove | null {
  const m = (raw ?? {}) as Record<string, unknown>;
  const name = text(m.name, 80);
  if (!name) return null;
  const b = m.breath;
  const video = text(m.video, 300);
  const figure = text(m.figure, 40);
  return {
    name,
    cue: text(m.cue, 600),
    seconds: int(m.seconds, 5, 600, 30),
    sides: m.sides === 2 ? 2 : 1,
    sets: int(m.sets, 1, 10, 1),
    ...(Array.isArray(b) && b.length === 2 ? { breath: [int(b[0], 1, 30, 5), int(b[1], 1, 30, 5)] as [number, number] } : {}),
    ...(/^[a-z0-9_]+$/.test(figure) ? { figure } : {}),
    ...(video.startsWith('https://') ? { video } : {}),
  };
}

/** Reads `{ routines: [...] }` or a bare list, dropping anything malformed. Safe on any input. */
export function parseRoutines(raw: unknown): CustomRoutine[] {
  const list = Array.isArray(raw) ? raw : (raw as { routines?: unknown } | null)?.routines;
  if (!Array.isArray(list)) return [];
  return list.slice(0, 30).flatMap((r): CustomRoutine[] => {
    const o = (r ?? {}) as Record<string, unknown>;
    const id = text(o.id, 60), name = text(o.name, 80), note = text(o.note, 200);
    const moves = Array.isArray(o.moves) ? o.moves.slice(0, 40).map(parseMove).filter((m): m is CustomMove => !!m) : [];
    return id && name && moves.length ? [{ id, name, ...(note ? { note } : {}), moves }] : [];
  });
}

/** One step per set and side, for the same timer the built-in routines use. */
export function buildCustom(routine: CustomRoutine): MobilityStep[] {
  return routine.moves.flatMap((m, n) => {
    const item: MobilityItem = {
      id: m.figure ? `fig_${m.figure}` : `custom:${routine.id}:${n}`, name: m.name, cue: m.cue, seconds: m.seconds, sides: m.sides,
      area: 'thoracic', targets: [], pos: 'floor', evidence: 'weak', video: m.video,
      phases: m.breath && [{ action: 'Exhale', seconds: m.breath[0], kind: 'work' }, { action: 'Inhale', seconds: m.breath[1], kind: 'rest' }],
    };
    return Array.from({ length: m.sets }, () => (m.sides === 2 ? ([1, 2] as const) : ([0] as const)))
      .flat()
      .map((side) => ({ item, side, seconds: m.seconds }));
  });
}
