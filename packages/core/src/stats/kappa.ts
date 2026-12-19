import { type ConfusionMatrix, confusionMatrix } from './confusion.js';

export type KappaWeighting = 'none' | 'linear' | 'quadratic';

export interface KappaResult {
  /** Cohen's kappa. NaN when undefined (no items, or both raters constant on the same label). */
  kappa: number;
  /** Observed agreement (weighted when a weighting is used). */
  po: number;
  /** Expected agreement under independence. */
  pe: number;
  n: number;
  weighting: KappaWeighting;
}

export interface KappaOptions {
  /**
   * Weighting for ordinal label sets. 'none' is classic Cohen's kappa.
   * 'linear' and 'quadratic' penalise far misses more than near ones and
   * require the label list to be in order.
   */
  weighting?: KappaWeighting;
}

/**
 * Cohen's kappa between two raters.
 *
 *   kappa = (po - pe) / (1 - pe)
 *
 * where po is observed agreement and pe is the agreement expected by chance
 * given each rater's marginal label distribution. A judge that always says
 * "pass" on a set where 80 per cent pass has accuracy 0.80 and kappa 0.
 */
export function cohensKappa(
  a: ReadonlyArray<string | null | undefined>,
  b: ReadonlyArray<string | null | undefined>,
  labels: ReadonlyArray<string>,
  options: KappaOptions = {},
): KappaResult {
  return kappaFromMatrix(confusionMatrix(a, b, labels), options);
}

export function kappaFromMatrix(m: ConfusionMatrix, options: KappaOptions = {}): KappaResult {
  const weighting = options.weighting ?? 'none';
  const k = m.labels.length;
  const n = m.n;
  if (n === 0) {
    return { kappa: Number.NaN, po: Number.NaN, pe: Number.NaN, n, weighting };
  }

  // Disagreement weights: 0 on the diagonal, growing with distance for ordinal weightings.
  const w = (i: number, j: number): number => {
    if (weighting === 'none') {
      return i === j ? 0 : 1;
    }
    const d = Math.abs(i - j) / Math.max(k - 1, 1);
    return weighting === 'linear' ? d : d * d;
  };

  let observedDisagreement = 0;
  let expectedDisagreement = 0;
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      const wij = w(i, j);
      observedDisagreement += (wij * (m.counts[i]?.[j] ?? 0)) / n;
      expectedDisagreement += (wij * (m.rowTotals[i] ?? 0) * (m.colTotals[j] ?? 0)) / (n * n);
    }
  }
  const po = 1 - observedDisagreement;
  const pe = 1 - expectedDisagreement;
  const kappa = pe === 1 ? (po === 1 ? Number.NaN : Number.NaN) : (po - pe) / (1 - pe);
  return { kappa, po, pe, n, weighting };
}
