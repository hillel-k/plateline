export interface ExplainContext {
  rule: 'heaviest' | 'step_up' | 'hold' | 'expanded' | 'fix' | 'outgrown';
  label: string;
  reps: number;
  rir: number;
  range: [number, number];
  searchedRange?: [number, number];
  e: number;
  f: number;
  workingIndex: number;
  last: { reps: number; rir: number | null; prescribedReps: number; targetRir: number } | null;
  maxReps?: number;
}

const n1 = (x: number): string => String(Math.round(x * 10) / 10);

/** One sentence, always. Numbers live in the details drawer, not here. */
export function explainPrescription(c: ExplainContext): string {
  const range = `${c.range[0]}–${c.range[1]}`;
  if (c.rule === 'fix') {
    return `No available load keeps this set inside ${range} reps at ${c.rir} RIR.`;
  }
  if (c.rule === 'outgrown') {
    return `Even your lightest option would exceed ${c.maxReps ?? 25} reps, so you have outgrown this setup: add a step or change the lever.`;
  }
  if (c.rule === 'expanded' && c.searchedRange) {
    return `Range widened to ${c.searchedRange[0]}–${c.searchedRange[1]} because no available load fits ${range} at ${c.rir} RIR.`;
  }
  if (c.last && c.workingIndex > 1) {
    const got = c.last.reps + (c.last.rir ?? c.last.targetRir);
    const wanted = c.last.prescribedReps + c.last.targetRir;
    if (got - wanted <= -1) {
      return `You got ${c.last.reps} reps at ${c.last.rir ?? '?'} RIR last set, so I lowered this target to ${c.reps} reps.`;
    }
    if (got - wanted >= 1) {
      return `You beat the last target, so your estimate rose to ${n1(c.e)} kg and ${c.label} fits ${range} at ${c.rir} RIR.`;
    }
  }
  if (c.rule === 'hold') {
    return `Holding ${c.label} from your last set; it still fits ${range} at ${c.rir} RIR.`;
  }
  if (c.rule === 'step_up') {
    return `Your estimate is now ${n1(c.e)} kg, so ${c.label} fits your ${range} range.`;
  }
  if (c.workingIndex > 1) {
    return `Set ${c.workingIndex} is lighter or lower-rep because you typically lose about ${Math.round(c.f * 100 * 10) / 10}% per set.`;
  }
  return `${c.label} should leave about ${c.rir} reps in reserve at ${c.reps} reps, based on your estimate of ${n1(c.e)} kg.`;
}
