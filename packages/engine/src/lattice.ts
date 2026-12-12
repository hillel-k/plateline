import type { LatticeEntry } from './types';
import { r2 } from './curve';

/** Sort ascending by ext and drop duplicate ext values (first label wins). */
export function normalizeLattice(entries: LatticeEntry[]): LatticeEntry[] {
  const seen = new Map<number, LatticeEntry>();
  for (const e of entries) {
    const key = r2(e.ext);
    if (!seen.has(key)) seen.set(key, { ext: key, label: e.label });
  }
  return [...seen.values()].sort((a, b) => a.ext - b.ext);
}

const fmt = (x: number): string => String(r2(x));

/** Arbitrary list of loads (e.g. fixed dumbbells, kettlebells). */
export function listLattice(values: number[], labelOf: (v: number) => string = (v) => `${fmt(v)} kg`): LatticeEntry[] {
  return normalizeLattice(values.filter((v) => v >= 0).map((v) => ({ ext: v, label: labelOf(v) })));
}

/** min..max in `step` increments (adjustable dumbbells, pin stacks). */
export function rangeLattice(min: number, max: number, step: number): LatticeEntry[] {
  if (step <= 0) throw new Error('step must be > 0');
  const out: number[] = [];
  for (let v = min; v <= max + 1e-9; v += step) out.push(r2(v));
  return listLattice(out);
}

/** Weight stack plus optional add-on plates (any subset). */
export function stackLattice(stack: number[], addOns: number[] = []): LatticeEntry[] {
  const sums = new Set<number>([0]);
  for (const a of addOns) for (const s of [...sums]) sums.add(r2(s + a));
  const out: LatticeEntry[] = [];
  for (const s of stack) for (const a of sums) out.push({ ext: r2(s + a), label: `${fmt(s + a)} kg` });
  return normalizeLattice(out);
}

/** Dumbbells: ext = total over `hands` (2 for a bilateral press, 1 for a single-arm row). */
export function dumbbellLattice(perHand: number[], hands: 1 | 2 = 2): LatticeEntry[] {
  return normalizeLattice(
    perHand.map((w) => ({
      ext: w * hands,
      label: hands === 2 ? `2 × ${fmt(w)} kg` : `${fmt(w)} kg`,
    })),
  );
}

/** Added load for bodyweight work (belt, vest, dumbbell between feet). 0 is always available. */
export function addedLoadLattice(added: number[]): LatticeEntry[] {
  const all = [0, ...added];
  return normalizeLattice(all.map((v) => ({ ext: v, label: v === 0 ? 'Bodyweight' : `+${fmt(v)} kg` })));
}

// ---------------------------------------------------------------- plates

export interface PlateInventory {
  /** Bar weight in kg (0 for none). */
  bar: number;
  /** Optional fixed collar weight, both collars together. */
  collars?: number;
  /** Plate size and number of PAIRS owned. */
  plates: { kg: number; pairs: number }[];
}

interface PlateCombo {
  perSide: number;
  /** plate sizes, heaviest first */
  plates: number[];
}

function plateCombos(inv: PlateInventory): Map<number, PlateCombo> {
  // integer centi-kg keys avoid float drift
  let states = new Map<number, number[]>([[0, []]]);
  for (const p of [...inv.plates].sort((a, b) => b.kg - a.kg)) {
    const next = new Map<number, number[]>();
    for (const [sum, used] of states) {
      for (let c = 0; c <= p.pairs; c++) {
        const key = sum + Math.round(p.kg * 100) * c;
        const plates = used.concat(Array<number>(c).fill(p.kg));
        const prev = next.get(key);
        if (!prev || plates.length < prev.length) next.set(key, plates);
      }
    }
    states = next;
  }
  const out = new Map<number, PlateCombo>();
  for (const [sum, plates] of states) out.set(sum, { perSide: sum / 100, plates });
  return out;
}

/** Every total the barbell can be loaded to (user logs the total on the bar, bar included). */
export function barbellLattice(inv: PlateInventory): LatticeEntry[] {
  const fixed = inv.bar + (inv.collars ?? 0);
  const out: LatticeEntry[] = [];
  for (const c of plateCombos(inv).values()) {
    const total = fixed + 2 * c.perSide;
    out.push({ ext: total, label: `${fmt(total)} kg` });
  }
  return normalizeLattice(out);
}

/** Plates needed per side for a total on the bar, or null if it is not loadable. */
export function plateBreakdown(inv: PlateInventory, total: number): number[] | null {
  const perSide = (total - inv.bar - (inv.collars ?? 0)) / 2;
  if (perSide < -1e-9) return null;
  const hit = plateCombos(inv).get(Math.round(perSide * 100));
  return hit ? hit.plates : null;
}

// ----------------------------------------------------------------- bands

export interface Band {
  id: string;
  label: string;
  /** Nominal tension at working stretch, kg-equivalent. Editable; a convention, not a measurement. */
  kg: number;
  /** How many of this band the user owns. */
  count?: number;
}

/**
 * Every distinct resistance obtainable by stacking up to `maxStack` owned bands.
 * Equal sums are merged, keeping the combination with the fewest bands.
 */
export function bandLattice(bands: Band[], maxStack = 3): LatticeEntry[] {
  const best = new Map<number, { n: number; parts: string[] }>();
  const walk = (i: number, n: number, sum: number, parts: string[]): void => {
    if (i === bands.length) {
      if (n === 0) return;
      const key = r2(sum);
      const prev = best.get(key);
      if (!prev || n < prev.n) best.set(key, { n, parts });
      return;
    }
    const b = bands[i]!;
    const max = Math.min(b.count ?? 1, maxStack - n);
    for (let c = 0; c <= max; c++) {
      walk(i + 1, n + c, sum + b.kg * c, c === 0 ? parts : parts.concat(c === 1 ? b.label : `${b.label} ×${c}`));
    }
  };
  walk(0, 0, 0, []);
  return normalizeLattice([...best.entries()].map(([ext, v]) => ({ ext, label: v.parts.join(' + ') })));
}

/** Largest entry with ext <= x (for warm-ups). */
export function floorEntry(lattice: LatticeEntry[], x: number): LatticeEntry | undefined {
  let hit: LatticeEntry | undefined;
  for (const e of lattice) if (e.ext <= x + 1e-9) hit = e;
  return hit;
}
