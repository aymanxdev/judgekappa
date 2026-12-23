import { describe, expect, it } from 'vitest';
import { computeReport, mulberry32, separation } from '../src/index.js';
import type { Item, Judgment, RunResult } from '../src/index.js';

type Row = { humans: string[]; judge: string | null; confidence?: number; votes?: string[] };

function runOf(rows: Row[], labels = ['pass', 'fail']): RunResult {
  const items: Item[] = rows.map((row, i) => ({
    id: `it-${i}`,
    input: 'q',
    output: 'a',
    humanLabels: row.humans,
  }));
  const judgments: Judgment[] = rows.map((row, i) => {
    const votes = row.votes ?? [row.judge];
    return {
      itemId: `it-${i}`,
      judge: 'j',
      samples: votes.map((label) => ({ label, raw: '', cached: false })),
      label: row.judge,
      consistency: votes.filter((v) => v === row.judge).length / votes.length,
      ...(row.confidence !== undefined ? { confidence: row.confidence } : {}),
    };
  });
  return {
    version: 1,
    createdAt: '2026-12-23T00:00:00.000Z',
    labels,
    labelType: 'nominal',
    samples: 1,
    items,
    judges: [
      { name: 'j', provider: 'fake', model: 'm', extract: { type: 'label' }, promptHash: 'a' },
    ],
    judgments,
  };
}

const confidenceOf = (rows: Row[]) =>
  computeReport(runOf(rows), { bootstrapIterations: 200 }).judges[0]?.confidence;

describe('separation', () => {
  it('matches the CT rating example in Hanley and McNeil (1982), area 0.893', () => {
    // Ratings 1 (definitely normal) to 5 (definitely abnormal), 58 normal and 51 abnormal.
    const normal = [33, 6, 6, 11, 2];
    const abnormal = [3, 2, 2, 11, 33];
    const scores: number[] = [];
    const flags: boolean[] = [];
    for (const [counts, flag] of [
      [normal, true],
      [abnormal, false],
    ] as const) {
      counts.forEach((count, i) => {
        for (let k = 0; k < count; k++) {
          scores.push(i + 1);
          flags.push(flag);
        }
      });
    }
    // Normal scans are the low scores, so they are the flagged group here.
    const result = separation(scores, flags, { iterations: 200 });
    expect(result.auc).toBeCloseTo(0.893, 3);
    expect(result).toMatchObject({ flagged: 58, unflagged: 51 });
    expect(result.ci.low).toBeLessThan(result.auc);
    expect(result.ci.high).toBeGreaterThan(result.auc);
  });

  it('counts ties as half, by hand', () => {
    // Flagged 1 and 2 against unflagged 2 and 3: win, win, tie, win = 3.5 of 4.
    expect(separation([1, 2, 2, 3], [true, true, false, false]).auc).toBe(0.875);
    expect(separation([5, 5, 5, 5], [true, true, false, false]).auc).toBe(0.5);
  });

  it('is undefined when a group is empty', () => {
    expect(separation([1, 2], [false, false]).auc).toBeNaN();
    expect(separation([], []).auc).toBeNaN();
  });

  it('has an interval that spans a coin flip about 95% of the time when there is no link', () => {
    const datasets = 300;
    let spans = 0;
    for (let seed = 0; seed < datasets; seed++) {
      const rng = mulberry32(seed);
      const scores = Array.from({ length: 100 }, () => rng());
      const flags = scores.map(() => rng() < 0.4);
      const { ci } = separation(scores, flags, { iterations: 300 });
      if (ci.low <= 0.5 && ci.high >= 0.5) {
        spans++;
      }
    }
    expect(spans / datasets).toBeGreaterThan(0.91);
    expect(spans / datasets).toBeLessThan(0.98);
  });
});

describe('judge confidence', () => {
  // Ten items by hand. The judge is wrong on b and c, and people disagreed on a, b and d.
  const rows: Row[] = [
    { humans: ['pass', 'fail'], judge: 'pass', confidence: 0.1 }, // a: an even split
    { humans: ['fail', 'fail', 'pass'], judge: 'pass', confidence: 0.2 }, // b
    { humans: ['fail', 'fail'], judge: 'pass', confidence: 0.3 }, // c
    { humans: ['pass', 'pass', 'fail'], judge: 'pass', confidence: 0.4 }, // d
    { humans: ['fail', 'fail'], judge: 'fail', confidence: 0.5 },
    { humans: ['pass', 'pass'], judge: 'pass', confidence: 0.6 },
    { humans: ['fail', 'fail'], judge: 'fail', confidence: 0.7 },
    { humans: ['pass', 'pass'], judge: 'pass', confidence: 0.8 },
    { humans: ['fail', 'fail'], judge: 'fail', confidence: 0.9 },
    { humans: ['pass', 'pass'], judge: 'pass', confidence: 1 },
  ];

  it('compares confidence with human disagreement, even splits included', () => {
    const c = confidenceOf(rows);
    expect(c?.source).toBe('confidence');
    expect(c?.n).toBe(10);
    // Disputed 0.1, 0.2 and 0.4 against seven others: only 0.4 over 0.3 loses, so 20 of 21.
    expect(c?.disputed?.auc).toBeCloseTo(20 / 21, 10);
    expect(c?.disputed).toMatchObject({ flagged: 3, unflagged: 7 });
    // Mistakes 0.2 and 0.3 against the seven right answers that have a human label.
    expect(c?.mistakes.auc).toBe(1);
    expect(c?.mistakes).toMatchObject({ flagged: 2, unflagged: 7 });
  });

  it('works out what each cutoff sends and what is left, by hand', () => {
    const review = confidenceOf(rows)?.review ?? [];
    expect(review.map((r) => r.sent)).toEqual([1, 2, 3, 4, 5]);
    expect(review.map((r) => r.mistakesCaught)).toEqual([0, 0.5, 1, 1, 1]);
    expect(review[2]?.disputedCaught).toBeCloseTo(2 / 3, 10);
    expect(review[2]).toMatchObject({ cutoff: 0.3, share: 0.3, n: 7, kappa: 1 });
    // Eight kept, one wrong: human 4 pass 4 fail, judge 5 and 3. po 7/8, pe 1/2, kappa 0.75.
    expect(review[1]).toMatchObject({ n: 8, kappa: 0.75 });
  });

  it('never splits items with equal confidence, whatever order they come in', () => {
    const tied = rows.map((row, i) => ({ ...row, confidence: i < 4 ? 0.5 : 0.9 }));
    const review = confidenceOf(tied)?.review;
    expect(review?.map((r) => [r.cutoff, r.sent])).toEqual([[0.5, 4]]);
    expect(confidenceOf([...tied].reverse())?.review.map((r) => r.sent)).toEqual([4]);
    expect(confidenceOf(rows.map((row) => ({ ...row, confidence: 0.9 })))?.review).toEqual([]);
  });

  it('falls back to how often repeated samples agreed', () => {
    const c = confidenceOf([
      { humans: ['pass', 'fail'], judge: 'pass', votes: ['pass', 'pass', 'fail'] },
      { humans: ['pass', 'pass'], judge: 'pass', votes: ['pass', 'pass', 'pass'] },
    ]);
    expect(c?.source).toBe('consistency');
    expect(c?.disputed?.auc).toBe(1);
  });

  it('is null without a confidence, and has no dispute result with one rater', () => {
    expect(confidenceOf([{ humans: ['pass', 'pass'], judge: 'pass' }])).toBeNull();
    expect(confidenceOf([{ humans: ['pass'], judge: null, confidence: 0.4 }])).toBeNull();
    const single = confidenceOf([
      { humans: ['pass'], judge: 'pass', confidence: 0.9 },
      { humans: ['pass'], judge: 'fail', confidence: 0.4 },
    ]);
    expect(single?.disputed).toBeNull();
    expect(single?.mistakes.auc).toBe(1);
  });
});
