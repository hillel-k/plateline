import { availableExercises, gymFromSelection, SEED_EXERCISES, unlockSuggestions, getEquipmentKind, type Gym } from '@plateline/engine';

/** kind id -> params (undefined for accessories). Defaults are examples the user edits. */
export type Selection = Record<string, unknown>;

export const DEFAULTS: Record<string, unknown> = {
  loop_band: { maxStack: 3, bands: [{ id: 'b1', label: 'Light', kg: 5 }, { id: 'b2', label: 'Medium', kg: 10 }, { id: 'b3', label: 'Heavy', kg: 17 }, { id: 'b4', label: 'X-Heavy', kg: 27 }] },
  assist_band: { maxStack: 2, bands: [{ id: 'a1', label: 'Light assist', kg: 10 }, { id: 'a2', label: 'Heavy assist', kg: 25 }] },
  dumbbells: { weights: [5, 10, 15, 20] },
  adjustable_dumbbells: { min: 2.5, max: 24, step: 2.5 },
  kettlebells: { weights: [8, 12, 16] },
  barbell: { bar: 20, plates: [{ kg: 10, pairs: 2 }, { kg: 5, pairs: 2 }, { kg: 2.5, pairs: 2 }] },
  machine_stack: { stack: [10, 20, 30, 40, 50, 60], base: 0 },
  cable_stack: { stack: [10, 20, 30, 40, 50, 60] },
  weighted_belt: { added: [2.5, 5, 10, 20] },
};

export const HINTS: Record<string, string> = {
  loop_band: 'Loops or tubes, any colours',
  assist_band: 'For pull-ups and dips',
  dumbbells: 'A fixed set of weights',
  adjustable_dumbbells: 'Dial or pin-select',
  kettlebells: 'A fixed set of weights',
  barbell: 'Bar and plates',
  machine_stack: 'Gym machine with a weight stack',
  cable_stack: 'Cable station',
  weighted_belt: 'Dip belt, weight vest or backpack',
  pullup_bar: 'Doorway or wall mounted',
  door_anchor: 'Lets bands pull from a fixed point',
  bench: 'Flat or adjustable',
  rack: 'Squat rack or stands',
  suspension_trainer: 'Straps or rings',
  sturdy_table: 'For inverted rows',
  step_or_box: 'Step, box or chair',
};

export const SHORT: Record<string, string> = {
  loop_band: 'Resistance bands', assist_band: 'Assistance bands', dumbbells: 'Fixed dumbbells', adjustable_dumbbells: 'Adjustable dumbbells',
  kettlebells: 'Kettlebells', barbell: 'Barbell and plates', machine_stack: 'Weight-stack machine', cable_stack: 'Cable station',
  weighted_belt: 'Weight belt or vest', pullup_bar: 'Pull-up bar', door_anchor: 'Door anchor', bench: 'Bench', rack: 'Squat rack',
  suspension_trainer: 'Suspension trainer', sturdy_table: 'Sturdy table', step_or_box: 'Step or box',
};

export const LOAD_KINDS = ['loop_band', 'assist_band', 'dumbbells', 'adjustable_dumbbells', 'kettlebells', 'barbell', 'machine_stack', 'cable_stack', 'weighted_belt'];
export const ACCESSORIES = ['pullup_bar', 'door_anchor', 'bench', 'rack', 'suspension_trainer', 'sturdy_table', 'step_or_box'];

const pick = (...kinds: string[]): Selection => Object.fromEntries(kinds.map((k) => [k, DEFAULTS[k] ?? null]));
export const PRESET_SELECTIONS: { id: string; label: string; sel: Selection }[] = [
  { id: 'bw', label: 'Bodyweight', sel: {} },
  { id: 'bands', label: 'Bands', sel: pick('loop_band', 'door_anchor', 'pullup_bar') },
  { id: 'db', label: 'Dumbbells', sel: pick('adjustable_dumbbells', 'bench') },
];

export function gymOf(sel: Selection): Gym {
  return gymFromSelection('home', 'Home', sel);
}

export function gymStats(sel: Selection) {
  const gym = gymOf(sel);
  const available = availableExercises(gym, SEED_EXERCISES).length;
  const top = unlockSuggestions(gym, SEED_EXERCISES)[0];
  return { available, total: SEED_EXERCISES.length, top: top ? { kind: top.kind, unlocks: top.unlocks, label: SHORT[top.kind] ?? getEquipmentKind(top.kind)?.label ?? top.kind } : null };
}

export function summaryLine(sel: Selection): string {
  const names = Object.keys(sel).map((k) => {
    const p = sel[k] as { bands?: unknown[] } | undefined;
    return k === 'loop_band' && p?.bands ? `${p.bands.length} bands` : (SHORT[k] ?? k).toLowerCase();
  });
  return names.length ? `Bodyweight, ${names.join(', ')}` : 'Bodyweight only';
}
