import type { Gym } from './catalog';

/**
 * Starting points for the gym-setup screen. Every value is an EXAMPLE the user edits:
 * the band numbers are nominal kg-equivalents, not measurements.
 */
export const PRESETS: Record<string, Gym> = {
  bodyweight_only: { id: 'bodyweight_only', name: 'Bodyweight only', items: [] },
  bands_starter: {
    id: 'bands_starter',
    name: 'Bands + bodyweight',
    items: [
      {
        id: 'bands',
        kind: 'loop_band',
        label: 'Resistance bands',
        params: {
          maxStack: 3,
          bands: [
            { id: 'light', label: 'Light', kg: 5 },
            { id: 'medium', label: 'Medium', kg: 10 },
            { id: 'heavy', label: 'Heavy', kg: 17 },
            { id: 'xheavy', label: 'X-Heavy', kg: 27 },
          ],
        },
      },
      { id: 'door', kind: 'door_anchor', label: 'Door anchor' },
      { id: 'bar', kind: 'pullup_bar', label: 'Pull-up bar' },
    ],
  },
  home_dumbbells: {
    id: 'home_dumbbells',
    name: 'Adjustable dumbbells + bench',
    items: [
      { id: 'db', kind: 'adjustable_dumbbells', label: 'Adjustable dumbbells', params: { min: 2.5, max: 24, step: 2.5 } },
      { id: 'bench', kind: 'bench', label: 'Bench' },
    ],
  },
};
