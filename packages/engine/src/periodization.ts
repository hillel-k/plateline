export type RirMode = 'flat' | 'oscillating' | 'wave';
export type SetPattern = 'flat' | 'increase' | 'decrease';
export type RepScheme = 'static' | 'linear' | 'reverseLinear' | 'undulating';
export type DeloadPlacement = 'none' | 'first' | 'last';

export interface BlockOptions {
  /** Number of loading weeks / cycles (default 4). */
  loadingCycles?: number;
  deload?: DeloadPlacement;
  deloadMode?: 'volume' | 'intensity';
  sets: number;
  repMin: number;
  repMax: number;
  rir: number;
  rirMode?: RirMode;
  setPattern?: SetPattern;
  repScheme?: RepScheme;
  repStep?: number;
  /** Floor for the lower end of a rep window. */
  minRep?: number;
  maxReps?: number;
  deloadSetMultiplier?: number;
}

export interface CycleTarget {
  cycle: number;
  isDeload: boolean;
  sets: number;
  repMin: number;
  repMax: number;
  /** RIR for each set of the exercise. */
  rirBySet: number[];
  /** Deload (volume mode) holds load: the solver must prefer the previous load. */
  forceWeightMatch: boolean;
}

const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));

function setRirs(base: number, n: number, pattern: SetPattern): number[] {
  return Array.from({ length: n }, (_, i) => {
    const off = pattern === 'increase' ? i : pattern === 'decrease' ? n - 1 - i : 0;
    return clamp(base + off, 0, 6);
  });
}

/** Rep window for loading cycle c of n (our definitions; the scheme names are only known to exist upstream). */
function window(o: Required<Pick<BlockOptions, 'repMin' | 'repMax' | 'repStep' | 'minRep' | 'maxReps'>>, scheme: RepScheme, c: number, n: number): [number, number] {
  const width = o.repMax - o.repMin;
  let off = 0;
  if (scheme === 'linear') off = o.repStep * (1 - c);
  else if (scheme === 'reverseLinear') off = o.repStep * (c - (n - 2));
  else if (scheme === 'undulating') off = c % 2 === 0 ? -o.repStep : o.repStep;
  const lo = clamp(o.repMin + off, o.minRep, o.maxReps - width);
  return [lo, lo + width];
}

export function expandBlock(o: BlockOptions): CycleTarget[] {
  const n = o.loadingCycles ?? 4;
  const scheme = o.repScheme ?? 'static';
  const rirMode = o.rirMode ?? 'wave';
  const pattern = o.setPattern ?? 'flat';
  const placement = o.deload ?? 'last';
  const mult = o.deloadSetMultiplier ?? 0.6;
  const w = {
    repMin: o.repMin,
    repMax: o.repMax,
    repStep: o.repStep ?? 2,
    minRep: o.minRep ?? 3,
    maxReps: o.maxReps ?? 30,
  };
  const loading: CycleTarget[] = [];
  for (let c = 0; c < n; c++) {
    const base =
      rirMode === 'flat' ? o.rir : rirMode === 'oscillating' ? o.rir + (c % 2) : Math.max(o.rir - 2, o.rir - c);
    const [lo, hi] = window(w, scheme, c, n);
    loading.push({
      cycle: 0,
      isDeload: false,
      sets: o.sets,
      repMin: lo,
      repMax: hi,
      rirBySet: setRirs(clamp(base, 0, 6), o.sets, pattern),
      forceWeightMatch: false,
    });
  }
  if (placement === 'none') return loading.map((t, i) => ({ ...t, cycle: i + 1 }));

  const ref = placement === 'first' ? loading[0]! : loading[n - 1]!;
  const volumeMode = (o.deloadMode ?? 'volume') === 'volume';
  const dsets = Math.max(1, Math.ceil(o.sets * mult));
  const drir = clamp((placement === 'first' ? o.rir : ref.rirBySet[0]!) + (volumeMode ? 1 : 2), 0, 6);
  const deload: CycleTarget = {
    cycle: 0,
    isDeload: true,
    sets: dsets,
    repMin: ref.repMin,
    repMax: Math.min(w.maxReps, ref.repMax + (volumeMode ? 2 : 0)),
    rirBySet: setRirs(drir, dsets, pattern),
    forceWeightMatch: volumeMode,
  };
  const all = placement === 'first' ? [deload, ...loading] : [...loading, deload];
  return all.map((t, i) => ({ ...t, cycle: i + 1 }));
}
