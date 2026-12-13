/** Sample history shown only when the user asks for it (a new profile has none). Generated, not real. */
const rnd = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
function series(weeks: number, weeklyGrowth: number, seed: number): number[] {
  const r = rnd(seed);
  return Array.from({ length: weeks }, (_, i) => {
    const deload = (i + 1) % 4 === 0 ? -0.025 : 0;
    return 100 * Math.pow(1 + weeklyGrowth, i) * (1 + deload + (r() - 0.5) * 0.02);
  });
}
export interface Lift { id: string; name: string; now: string; values: number[] | null; note?: string }
export const SAMPLE_LIFTS: Lift[] = [
  { id: 's1', name: 'Band chest press', now: 'X-Heavy band × 12', values: series(12, 0.013, 3) },
  { id: 's2', name: 'Push-up', now: 'Bodyweight + 5 kg × 13', values: series(12, 0.009, 7) },
  { id: 's3', name: 'Band lateral raise', now: 'Light band × 20', values: series(12, 0.004, 11) },
];
export const SAMPLE_RECENT = [
  { name: 'Pull', sets: 12, minutes: 38 },
  { name: 'Legs', sets: 12, minutes: 42 },
  { name: 'Full body', sets: 12, minutes: 47 },
];
