export type AlphaMetric = 'nominal' | 'ordinal' | 'interval';

export interface AlphaResult {
  /** Krippendorff's alpha. NaN when undefined (fewer than two pairable values). */
  alpha: number;
  metric: AlphaMetric;
  /** Number of units (items) with at least two values. */
  units: number;
  /** Total number of pairable values across all units. */
  pairableValues: number;
}

export interface AlphaOptions {
  metric?: AlphaMetric;
  /**
   * Label order. Required for 'ordinal' and 'interval', where the position in
   * this list is the value's rank. For 'nominal' the order is irrelevant and
   * the set is inferred from the data when omitted.
   */
  labels?: ReadonlyArray<string>;
}

/**
 * Krippendorff's alpha for any number of raters with missing values.
 *
 * `data` is indexed [rater][unit]. A null or undefined entry means that rater
 * did not label that unit. Units with fewer than two values are ignored, as
 * the method prescribes.
 *
 *   alpha = 1 - Do / De
 *
 * where Do is the observed disagreement from the coincidence matrix and De is
 * the disagreement expected if values were assigned at random with the same
 * overall frequencies. The metric decides how far apart two labels are.
 */
export function krippendorffsAlpha(
  data: ReadonlyArray<ReadonlyArray<string | null | undefined>>,
  options: AlphaOptions = {},
): AlphaResult {
  const metric = options.metric ?? 'nominal';
  const raters = data.length;
  const unitCount = raters === 0 ? 0 : Math.max(...data.map((r) => r.length));

  let labels: string[];
  if (options.labels) {
    labels = [...options.labels];
  } else {
    if (metric !== 'nominal') {
      throw new Error(`krippendorffsAlpha: '${metric}' metric requires an ordered labels list`);
    }
    const seen = new Set<string>();
    for (const row of data) {
      for (const v of row) {
        if (v != null) {
          seen.add(v);
        }
      }
    }
    labels = [...seen].sort();
  }
  const index = new Map(labels.map((l, i) => [l, i] as const));
  const k = labels.length;

  // Coincidence matrix o[c][k]: how often values c and k occur together in the same unit,
  // each pair counted from both directions and divided by (m_u - 1).
  const o = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  let units = 0;
  let pairable = 0;
  for (let u = 0; u < unitCount; u++) {
    const values: number[] = [];
    for (let r = 0; r < raters; r++) {
      const v = data[r]?.[u];
      if (v == null) {
        continue;
      }
      const idx = index.get(v);
      if (idx === undefined) {
        throw new Error(`krippendorffsAlpha: value '${v}' is not in the labels list`);
      }
      values.push(idx);
    }
    const m = values.length;
    if (m < 2) {
      continue;
    }
    units++;
    pairable += m;
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < m; j++) {
        if (i === j) {
          continue;
        }
        const row = o[values[i] as number];
        if (row) {
          row[values[j] as number] = (row[values[j] as number] ?? 0) + 1 / (m - 1);
        }
      }
    }
  }

  if (pairable < 2) {
    return { alpha: Number.NaN, metric, units, pairableValues: pairable };
  }

  const nc = o.map((row) => row.reduce((s, v) => s + v, 0));
  const n = nc.reduce((s, v) => s + v, 0);

  const delta2 = makeDistance(metric, nc);

  let Do = 0;
  let De = 0;
  for (let c = 0; c < k; c++) {
    for (let d = 0; d < k; d++) {
      const dist = delta2(c, d);
      Do += (o[c]?.[d] ?? 0) * dist;
      De += (nc[c] ?? 0) * (nc[d] ?? 0) * dist;
    }
  }
  // Do = (1/n) * sum o_ck * delta^2 ; De = (1/(n(n-1))) * sum n_c n_k delta^2
  Do /= n;
  De /= n * (n - 1);

  const alpha = De === 0 ? Number.NaN : 1 - Do / De;
  return { alpha, metric, units, pairableValues: pairable };
}

/** Squared distance between label ranks c and d under the chosen metric. */
function makeDistance(metric: AlphaMetric, nc: number[]): (c: number, d: number) => number {
  switch (metric) {
    case 'nominal':
      return (c, d) => (c === d ? 0 : 1);
    case 'interval':
      return (c, d) => (c - d) ** 2;
    case 'ordinal':
      // (sum of n_g for g from c to d, minus half of n_c and n_d)^2
      return (c, d) => {
        if (c === d) {
          return 0;
        }
        const lo = Math.min(c, d);
        const hi = Math.max(c, d);
        let s = 0;
        for (let g = lo; g <= hi; g++) {
          s += nc[g] ?? 0;
        }
        s -= ((nc[lo] ?? 0) + (nc[hi] ?? 0)) / 2;
        return s * s;
      };
  }
}
