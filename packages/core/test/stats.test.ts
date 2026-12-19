import { describe, expect, it } from 'vitest';
import {
  accuracy,
  band,
  bootstrapCI,
  cohensKappa,
  confusionMatrix,
  kappaFromMatrix,
  krippendorffsAlpha,
  mulberry32,
  worstCell,
} from '../src/index.js';

/** Expand a confusion matrix (rows rater A, cols rater B) into two label sequences. */
const oppositeLabel = (label: string): string => (label === 'pass' ? 'fail' : 'pass');

function expand(labels: string[], counts: number[][]): [string[], string[]] {
  const a: string[] = [];
  const b: string[] = [];
  counts.forEach((row, r) =>
    row.forEach((n, c) => {
      for (let i = 0; i < n; i++) {
        a.push(labels[r] as string);
        b.push(labels[c] as string);
      }
    }),
  );
  return [a, b];
}

describe("Cohen's kappa", () => {
  it('matches the classic worked example (po 0.70, pe 0.50, kappa 0.40)', () => {
    // 50 items: yes/yes 20, yes/no 5, no/yes 10, no/no 15.
    const [a, b] = expand(
      ['yes', 'no'],
      [
        [20, 5],
        [10, 15],
      ],
    );
    const r = cohensKappa(a, b, ['yes', 'no']);
    expect(r.n).toBe(50);
    expect(r.po).toBeCloseTo(0.7, 10);
    expect(r.pe).toBeCloseTo(0.5, 10);
    expect(r.kappa).toBeCloseTo(0.4, 10);
  });

  it('separates two judges with identical accuracy but different chance agreement', () => {
    // Both have accuracy 0.60. Kappa 0.1304 versus 0.2593.
    const [a1, b1] = expand(
      ['yes', 'no'],
      [
        [45, 15],
        [25, 15],
      ],
    );
    const [a2, b2] = expand(
      ['yes', 'no'],
      [
        [25, 35],
        [5, 35],
      ],
    );
    expect(accuracy(a1, b1)).toBeCloseTo(0.6, 10);
    expect(accuracy(a2, b2)).toBeCloseTo(0.6, 10);
    expect(cohensKappa(a1, b1, ['yes', 'no']).kappa).toBeCloseTo(0.1304, 4);
    expect(cohensKappa(a2, b2, ['yes', 'no']).kappa).toBeCloseTo(0.2593, 4);
  });

  it('gives a constant judge zero kappa even when accuracy is high', () => {
    const human = [...Array(80).fill('pass'), ...Array(20).fill('fail')];
    const judge = Array(100).fill('pass');
    expect(accuracy(human, judge)).toBeCloseTo(0.8, 10);
    expect(cohensKappa(human, judge, ['pass', 'fail']).kappa).toBeCloseTo(0, 10);
  });

  it('is 1 for perfect agreement and NaN when undefined', () => {
    const a = ['a', 'b', 'c', 'a'];
    expect(cohensKappa(a, a, ['a', 'b', 'c']).kappa).toBe(1);
    // Both raters constant on the same label: pe = 1, kappa undefined.
    expect(cohensKappa(['a', 'a'], ['a', 'a'], ['a', 'b']).kappa).toBeNaN();
    expect(cohensKappa([], [], ['a', 'b']).kappa).toBeNaN();
  });

  it('applies linear and quadratic weights to an ordinal label set', () => {
    // rows human, cols judge, labels in order 1 < 2 < 3
    const m = confusionMatrix(
      ...expand(
        ['1', '2', '3'],
        [
          [3, 1, 0],
          [0, 2, 1],
          [0, 0, 2],
        ],
      ),
      ['1', '2', '3'],
    );
    expect(kappaFromMatrix(m).kappa).toBeCloseTo(2 / 3, 10);
    expect(kappaFromMatrix(m, { weighting: 'linear' }).kappa).toBeCloseTo(0.75, 10);
    expect(kappaFromMatrix(m, { weighting: 'quadratic' }).kappa).toBeCloseTo(5 / 6, 10);
  });

  it('ignores items where either rater is missing', () => {
    const r = cohensKappa(['a', 'b', null, 'a'], ['a', 'b', 'a', undefined], ['a', 'b']);
    expect(r.n).toBe(2);
    expect(r.kappa).toBe(1);
  });
});

describe("Krippendorff's alpha", () => {
  // The standard three coder, fifteen unit example with missing values.
  const A = [null, null, null, null, null, '3', '4', '1', '2', '1', '1', '3', '3', null, '3'];
  const B = ['1', null, '2', '1', '3', '3', '4', '3', null, null, null, null, null, null, null];
  const C = [null, null, '2', '1', '3', '4', '4', null, '2', '1', '1', '3', '3', null, '4'];
  const labels = ['1', '2', '3', '4'];

  it('matches the worked example for the nominal metric (0.691)', () => {
    const r = krippendorffsAlpha([A, B, C], { metric: 'nominal', labels });
    expect(r.units).toBe(12);
    expect(r.pairableValues).toBe(26);
    expect(r.alpha).toBeCloseTo(0.691, 3);
  });

  it('matches the worked example for the interval metric (0.811)', () => {
    const r = krippendorffsAlpha([A, B, C], { metric: 'interval', labels });
    expect(r.alpha).toBeCloseTo(0.811, 3);
  });

  it('matches the hand computed ordinal value (0.807)', () => {
    const r = krippendorffsAlpha([A, B, C], { metric: 'ordinal', labels });
    expect(r.alpha).toBeCloseTo(0.807, 3);
  });

  it('infers the label set for nominal data when none is given', () => {
    const r = krippendorffsAlpha([A, B, C]);
    expect(r.alpha).toBeCloseTo(0.691, 3);
  });

  it('is 1 for perfect agreement and NaN with nothing pairable', () => {
    const a = ['x', 'y', 'x', 'z'];
    expect(krippendorffsAlpha([a, a]).alpha).toBe(1);
    expect(
      krippendorffsAlpha([
        ['x', null],
        [null, 'y'],
      ]).alpha,
    ).toBeNaN();
  });

  it('agrees with kappa on a large balanced two rater set', () => {
    // With two raters and symmetric marginals, alpha converges on kappa as n grows.
    const rng = mulberry32(1);
    const a: string[] = [];
    const b: string[] = [];
    for (let i = 0; i < 4000; i++) {
      const truth = rng() < 0.5 ? 'pass' : 'fail';
      a.push(rng() < 0.9 ? truth : oppositeLabel(truth));
      b.push(rng() < 0.9 ? truth : oppositeLabel(truth));
    }
    const k = cohensKappa(a, b, ['pass', 'fail']).kappa;
    const al = krippendorffsAlpha([a, b], { labels: ['pass', 'fail'] }).alpha;
    expect(Math.abs(k - al)).toBeLessThan(0.01);
  });

  it('rejects an ordinal metric without an ordered label list', () => {
    expect(() => krippendorffsAlpha([A, B], { metric: 'ordinal' })).toThrow(/ordered labels/);
  });
});

describe('confusion matrix', () => {
  it('counts cells, skips missing values and unknown labels', () => {
    const m = confusionMatrix(
      ['pass', 'pass', 'fail', 'fail', null, 'pass', 'weird'],
      ['pass', 'fail', 'fail', 'pass', 'pass', undefined, 'pass'],
      ['pass', 'fail'],
    );
    expect(m.n).toBe(4);
    expect(m.counts).toEqual([
      [1, 1],
      [1, 1],
    ]);
    expect(m.rowTotals).toEqual([2, 2]);
    expect(m.colTotals).toEqual([2, 2]);
  });

  it('finds the heaviest off diagonal cell', () => {
    const m = confusionMatrix(
      ...expand(
        ['pass', 'warn', 'fail'],
        [
          [228, 11, 1],
          [14, 92, 8],
          [2, 7, 117],
        ],
      ),
      ['pass', 'warn', 'fail'],
    );
    expect(m.n).toBe(480);
    expect(worstCell(m)).toEqual({ row: 'warn', col: 'pass', count: 14 });
    expect(worstCell(confusionMatrix(['a'], ['a'], ['a', 'b']))).toBeNull();
  });

  it('throws on sequences of different length', () => {
    expect(() => confusionMatrix(['a'], [], ['a'])).toThrow(/length/);
    expect(() => accuracy(['a'], [])).toThrow(/length/);
  });
});

describe('bootstrap confidence interval', () => {
  const human = [...Array(60).fill('pass'), ...Array(40).fill('fail')];
  const judge = human.map((l, i) => (i % 10 === 0 ? (l === 'pass' ? 'fail' : 'pass') : l));

  it('is reproducible from the seed and brackets the point estimate', () => {
    const stat = (idx: ReadonlyArray<number>) =>
      cohensKappa(
        idx.map((i) => human[i]),
        idx.map((i) => judge[i]),
        ['pass', 'fail'],
      ).kappa;
    const point = cohensKappa(human, judge, ['pass', 'fail']).kappa;
    const ci1 = bootstrapCI(human.length, stat, { iterations: 500, seed: 42 });
    const ci2 = bootstrapCI(human.length, stat, { iterations: 500, seed: 42 });
    const ci3 = bootstrapCI(human.length, stat, { iterations: 500, seed: 43 });
    expect(ci1).toEqual(ci2);
    expect(ci1.low).not.toBe(ci3.low);
    expect(ci1.low).toBeLessThanOrEqual(point);
    expect(ci1.high).toBeGreaterThanOrEqual(point);
    expect(ci1.low).toBeLessThan(ci1.high);
    expect(ci1.level).toBe(0.95);
  });

  it('collapses to a point for perfect agreement and is NaN for empty input', () => {
    const stat = (idx: ReadonlyArray<number>) =>
      cohensKappa(
        idx.map((i) => human[i]),
        idx.map((i) => human[i]),
        ['pass', 'fail'],
      ).kappa;
    const ci = bootstrapCI(human.length, stat, { iterations: 200 });
    expect(ci.low).toBe(1);
    expect(ci.high).toBe(1);
    expect(bootstrapCI(0, () => 1).low).toBeNaN();
  });
});

describe('bands', () => {
  it('maps values to the four bands', () => {
    expect(band(0.1)).toBe('poor');
    expect(band(0.4)).toBe('weak');
    expect(band(0.6)).toBe('moderate');
    expect(band(0.8)).toBe('strong');
    expect(band(1)).toBe('strong');
    expect(band(-0.2)).toBe('poor');
    expect(band(Number.NaN)).toBeNull();
  });
});
