import { type BootstrapOptions, type ConfidenceInterval, bootstrapCI } from './bootstrap.js';

export interface SeparationResult {
  /**
   * The chance that a random flagged item has a lower score than a random
   * unflagged one, ties counting half. 0.5 is a coin flip, 1 is perfect, below
   * 0.5 points the wrong way. NaN when either group is empty.
   */
  auc: number;
  ci: ConfidenceInterval;
  flagged: number;
  unflagged: number;
  /** Mean score in each group, NaN when the group is empty. */
  meanFlagged: number;
  meanUnflagged: number;
}

/**
 * Do low scores pick out the flagged items? This is the area under the ROC
 * curve (the Mann-Whitney statistic), which only uses the order of the scores,
 * so a judge does not need calibrated probabilities to do well.
 */
export function separation(
  scores: ReadonlyArray<number>,
  flags: ReadonlyArray<boolean>,
  options: BootstrapOptions = {},
): SeparationResult {
  if (scores.length !== flags.length) {
    throw new Error('separation: scores and flags must have the same length');
  }
  // Each item's position among the distinct scores, so a resample needs no sorting.
  const distinct = [...new Set(scores)].sort((a, b) => a - b);
  const positionOf = new Map(distinct.map((score, position) => [score, position] as const));
  const positions = scores.map((score) => positionOf.get(score) as number);

  const aucOf = (indices: ReadonlyArray<number>): number => {
    const flaggedAt = new Array<number>(distinct.length).fill(0);
    const unflaggedAt = new Array<number>(distinct.length).fill(0);
    for (const i of indices) {
      const counts = flags[i] ? flaggedAt : unflaggedAt;
      const position = positions[i] as number;
      counts[position] = (counts[position] as number) + 1;
    }
    let flaggedSoFar = 0;
    let unflaggedSoFar = 0;
    let wins = 0;
    for (let position = 0; position < distinct.length; position++) {
      const flagged = flaggedAt[position] as number;
      const unflagged = unflaggedAt[position] as number;
      wins += unflagged * (flaggedSoFar + flagged / 2);
      flaggedSoFar += flagged;
      unflaggedSoFar += unflagged;
    }
    return wins / (flaggedSoFar * unflaggedSoFar);
  };

  const flaggedScores = scores.filter((_, i) => flags[i]);
  const unflaggedScores = scores.filter((_, i) => !flags[i]);
  return {
    auc: aucOf(scores.map((_, i) => i)),
    ci: bootstrapCI(scores.length, aucOf, options),
    flagged: flaggedScores.length,
    unflagged: unflaggedScores.length,
    meanFlagged: mean(flaggedScores),
    meanUnflagged: mean(unflaggedScores),
  };
}

function mean(values: ReadonlyArray<number>): number {
  return values.length === 0 ? Number.NaN : values.reduce((a, b) => a + b, 0) / values.length;
}
