/**
 * A confusion matrix between two label sequences over a fixed label set.
 * Rows are the first rater (conventionally the human), columns the second
 * (conventionally the judge).
 */
export interface ConfusionMatrix {
  labels: string[];
  /** counts[row][col] = number of items where rater A said labels[row] and rater B said labels[col]. */
  counts: number[][];
  rowTotals: number[];
  colTotals: number[];
  n: number;
}

/**
 * Build a confusion matrix. Items where either side is null or not in the
 * label set are skipped, so callers can pass raw judgments with refusals in.
 */
export function confusionMatrix(
  a: ReadonlyArray<string | null | undefined>,
  b: ReadonlyArray<string | null | undefined>,
  labels: ReadonlyArray<string>,
): ConfusionMatrix {
  if (a.length !== b.length) {
    throw new Error(`confusionMatrix: sequences differ in length (${a.length} vs ${b.length})`);
  }
  const index = new Map(labels.map((l, i) => [l, i] as const));
  const k = labels.length;
  const counts = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  let n = 0;
  for (let i = 0; i < a.length; i++) {
    const ai = a[i];
    const bi = b[i];
    if (ai == null || bi == null) {
      continue;
    }
    const r = index.get(ai);
    const c = index.get(bi);
    if (r === undefined || c === undefined) {
      continue;
    }
    const row = counts[r];
    if (row) {
      row[c] = (row[c] ?? 0) + 1;
    }
    n++;
  }
  const rowTotals = counts.map((row) => row.reduce((s, v) => s + v, 0));
  const colTotals = labels.map((_, c) => counts.reduce((s, row) => s + (row[c] ?? 0), 0));
  return { labels: [...labels], counts, rowTotals, colTotals, n };
}

/** Fraction of items on the diagonal. Returns NaN when the matrix is empty. */
export function accuracyFromMatrix(m: ConfusionMatrix): number {
  if (m.n === 0) {
    return Number.NaN;
  }
  let hit = 0;
  for (let i = 0; i < m.labels.length; i++) {
    hit += m.counts[i]?.[i] ?? 0;
  }
  return hit / m.n;
}

/** Plain hit rate between two sequences, ignoring items where either side is missing. */
export function accuracy(
  a: ReadonlyArray<string | null | undefined>,
  b: ReadonlyArray<string | null | undefined>,
): number {
  if (a.length !== b.length) {
    throw new Error(`accuracy: sequences differ in length (${a.length} vs ${b.length})`);
  }
  let n = 0;
  let hit = 0;
  for (let i = 0; i < a.length; i++) {
    const ai = a[i];
    const bi = b[i];
    if (ai == null || bi == null) {
      continue;
    }
    n++;
    if (ai === bi) {
      hit++;
    }
  }
  return n === 0 ? Number.NaN : hit / n;
}

/**
 * The heaviest off diagonal cell, useful for a one line diagnosis such as
 * "human warn read as judge pass, 14 items".
 */
export function worstCell(m: ConfusionMatrix): { row: string; col: string; count: number } | null {
  let best: { row: string; col: string; count: number } | null = null;
  for (let r = 0; r < m.labels.length; r++) {
    for (let c = 0; c < m.labels.length; c++) {
      if (r === c) {
        continue;
      }
      const v = m.counts[r]?.[c] ?? 0;
      if (v > 0 && (best === null || v > best.count)) {
        best = { row: m.labels[r] as string, col: m.labels[c] as string, count: v };
      }
    }
  }
  return best;
}
