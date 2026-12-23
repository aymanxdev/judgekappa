import {
  type BootstrapOptions,
  type ConfidenceInterval,
  type KappaWeighting,
  type SeparationResult,
  bootstrapCI,
  cohensKappa,
  separation,
} from '../stats/index.js';
import type { Item, Judgment } from '../types.js';

/** The shares of items a team might send to a person, least confident first. */
const REVIEW_SHARES = [0.1, 0.2, 0.3, 0.4, 0.5];

/** What happens when every item at or below one confidence goes to a person. */
export interface ReviewPoint {
  /** Items with this confidence or less go to a person. */
  cutoff: number;
  sent: number;
  /** Sent, as a share of the items with a confidence. Also what a random pick would catch. */
  share: number;
  /** Agreement on the items the judge keeps, not counting the person's work. */
  kappa: number;
  kappaCI: ConfidenceInterval;
  /** Items behind that kappa. */
  n: number;
  /** Share of the judge's mistakes that were sent. NaN when it made none. */
  mistakesCaught: number;
  /** Share of the items people disagreed on that were sent. NaN when there are none. */
  disputedCaught: number;
}

export interface ConfidenceReport {
  /** The confidence the judge gave, or how often its own samples agreed. */
  source: 'confidence' | 'consistency';
  /** Items with a judge label and a confidence. */
  n: number;
  /** Is the judge less confident where the human raters disagreed? Null without two raters. */
  disputed: SeparationResult | null;
  /** Is the judge less confident where it disagrees with the human label? */
  mistakes: SeparationResult;
  review: ReviewPoint[];
}

interface ScoredItem {
  confidence: number;
  judge: string;
  human: string | null;
  /** Null when only one person rated the item, so nobody could disagree. */
  disputed: boolean | null;
}

/**
 * Compare how sure a judge was with where people disagreed and where the judge
 * was wrong. Null when the judge gave no confidence and was sampled once.
 */
export function computeConfidence(
  items: ReadonlyArray<Item>,
  judgments: ReadonlyArray<Judgment | undefined>,
  consensus: ReadonlyArray<string | null>,
  labels: ReadonlyArray<string>,
  weighting: KappaWeighting,
  bootstrap: BootstrapOptions,
): ConfidenceReport | null {
  const gaveConfidence = judgments.some((j) => Number.isFinite(j?.confidence));
  const wasResampled = judgments.some((j) => (j?.samples.length ?? 0) > 1);
  if (!gaveConfidence && !wasResampled) {
    return null;
  }
  const source = gaveConfidence ? 'confidence' : 'consistency';

  const scored: ScoredItem[] = [];
  items.forEach((item, i) => {
    const judgment = judgments[i];
    const confidence = judgment?.[source];
    if (!judgment || judgment.label === null || !Number.isFinite(confidence)) {
      return;
    }
    scored.push({
      confidence: confidence as number,
      judge: judgment.label,
      human: consensus[i] ?? null,
      // An even split has no human label, but it is the clearest dispute there is.
      disputed: item.humanLabels.length < 2 ? null : new Set(item.humanLabels).size > 1,
    });
  });
  if (scored.length === 0) {
    return null;
  }

  const ratedTwice = scored.filter((s) => s.disputed !== null);
  const withHumanLabel = scored.filter((s) => s.human !== null);
  return {
    source,
    n: scored.length,
    disputed:
      ratedTwice.length === 0
        ? null
        : separation(
            ratedTwice.map((s) => s.confidence),
            ratedTwice.map((s) => s.disputed === true),
            bootstrap,
          ),
    mistakes: separation(
      withHumanLabel.map((s) => s.confidence),
      withHumanLabel.map(isMistake),
      bootstrap,
    ),
    review: reviewCutoffs(scored.map((s) => s.confidence)).map((cutoff) =>
      reviewAt(cutoff, scored, labels, weighting, bootstrap),
    ),
  };
}

const isMistake = (s: ScoredItem): boolean => s.human !== null && s.human !== s.judge;

/**
 * The highest cutoff that stays within each share. Items with equal confidence
 * are never split, because a real cutoff could not split them either, so a
 * judge that repeats a few values has fewer rows.
 */
function reviewCutoffs(confidences: ReadonlyArray<number>): number[] {
  const sorted = [...confidences].sort((a, b) => a - b);
  const cutoffs = new Set<number>();
  for (const share of REVIEW_SHARES) {
    const limit = Math.floor(share * sorted.length + 1e-9);
    const firstKept = sorted[limit];
    const cutoff = sorted
      .slice(0, limit)
      .filter((c) => c !== firstKept)
      .at(-1);
    if (cutoff !== undefined) {
      cutoffs.add(cutoff);
    }
  }
  return [...cutoffs];
}

function reviewAt(
  cutoff: number,
  scored: ReadonlyArray<ScoredItem>,
  labels: ReadonlyArray<string>,
  weighting: KappaWeighting,
  bootstrap: BootstrapOptions,
): ReviewPoint {
  const wasSent = (s: ScoredItem) => s.confidence <= cutoff;
  const sent = scored.filter(wasSent).length;
  const kept = scored.filter((s) => !wasSent(s) && s.human !== null);
  const kappaOf = (indices: ReadonlyArray<number>) =>
    cohensKappa(
      indices.map((i) => kept[i]?.human),
      indices.map((i) => kept[i]?.judge),
      labels,
      { weighting },
    ).kappa;
  const shareSent = (group: ReadonlyArray<ScoredItem>) =>
    group.length === 0 ? Number.NaN : group.filter(wasSent).length / group.length;
  return {
    cutoff,
    sent,
    share: sent / scored.length,
    kappa: kappaOf(kept.map((_, i) => i)),
    kappaCI: bootstrapCI(kept.length, kappaOf, bootstrap),
    n: kept.length,
    mistakesCaught: shareSent(scored.filter(isMistake)),
    disputedCaught: shareSent(scored.filter((s) => s.disputed === true)),
  };
}
