import { mulberry32 } from './random.js';

export interface ConfidenceInterval {
  low: number;
  high: number;
  /** Nominal coverage, e.g. 0.95. */
  level: number;
  iterations: number;
  seed: number;
}

export interface BootstrapOptions {
  iterations?: number;
  level?: number;
  seed?: number;
}

/**
 * Percentile bootstrap confidence interval for any statistic over item indices.
 *
 * `statistic` receives an array of item indices (with replacement) and returns
 * the value on that resample. NaN results (for example a degenerate resample
 * where kappa is undefined) are dropped before taking percentiles.
 */
export function bootstrapCI(
  n: number,
  statistic: (indices: ReadonlyArray<number>) => number,
  options: BootstrapOptions = {},
): ConfidenceInterval {
  const iterations = options.iterations ?? 1000;
  const level = options.level ?? 0.95;
  const seed = options.seed ?? 7;
  if (n === 0 || iterations <= 0) {
    return { low: Number.NaN, high: Number.NaN, level, iterations, seed };
  }
  const rng = mulberry32(seed);
  const values: number[] = [];
  const indices = new Array<number>(n);
  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < n; i++) {
      indices[i] = Math.floor(rng() * n);
    }
    const v = statistic(indices);
    if (Number.isFinite(v)) {
      values.push(v);
    }
  }
  if (values.length === 0) {
    return { low: Number.NaN, high: Number.NaN, level, iterations, seed };
  }
  values.sort((x, y) => x - y);
  const tail = (1 - level) / 2;
  return {
    low: percentile(values, tail),
    high: percentile(values, 1 - tail),
    level,
    iterations,
    seed,
  };
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 1) {
    return sorted[0] as number;
  }
  const pos = p * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const a = sorted[lo] as number;
  const b = sorted[hi] as number;
  return a + (b - a) * (pos - lo);
}
