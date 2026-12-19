import { describe, expect, it } from 'vitest';
import {
  computeReport,
  evaluateGate,
  humanConsensus,
  mulberry32,
  rankJudges,
} from '../src/index.js';
import type { Item, Judgment, RunResult } from '../src/index.js';

const LABELS = ['pass', 'warn', 'fail'];
const CATEGORIES = ['tone', 'citation', 'format'];
const ONE_STEP_MORE_LENIENT_LABEL: Partial<Record<string, string>> = { fail: 'warn', warn: 'pass' };

/** Deterministic synthetic run: a good judge, a lenient judge and a constant one. */
function makeRun(n = 300, raters = 2): RunResult {
  const rng = mulberry32(11);
  const pick = (p: number[]) => {
    const r = rng();
    let acc = 0;
    for (let i = 0; i < p.length; i++) {
      acc += p[i] as number;
      if (r < acc) {
        return LABELS[i] as string;
      }
    }
    return LABELS[LABELS.length - 1] as string;
  };
  const items: Item[] = [];
  const judgments: Judgment[] = [];
  const sample = (label: string | null, reason?: string): Judgment['samples'][number] => ({
    label,
    raw: label ?? '',
    cached: false,
    ...(reason ? { reason } : {}),
  });
  for (let i = 0; i < n; i++) {
    const truth = pick([0.5, 0.25, 0.25]);
    const humanLabels = [truth];
    for (let r = 1; r < raters; r++) {
      humanLabels.push(rng() < 0.9 ? truth : pick([1 / 3, 1 / 3, 1 / 3]));
    }
    const id = `it-${String(i).padStart(4, '0')}`;
    const category = CATEGORIES[i % CATEGORIES.length] as string;
    items.push({ id, input: `question ${i}`, output: `answer ${i}`, humanLabels, category });

    const good = rng() < 0.88 ? truth : pick([1 / 3, 1 / 3, 1 / 3]);
    judgments.push({
      itemId: id,
      judge: 'good',
      samples: [sample(good, 'looked fine')],
      label: good,
      consistency: 1,
      reason: 'looked fine',
    });

    const moreLenientLabel = ONE_STEP_MORE_LENIENT_LABEL[truth];
    const lenient = moreLenientLabel !== undefined && rng() < 0.5 ? moreLenientLabel : truth;
    judgments.push({
      itemId: id,
      judge: 'lenient',
      samples: [sample(lenient)],
      label: lenient,
      consistency: 1,
    });

    const constant = i % 25 === 0 ? null : 'pass';
    judgments.push({
      itemId: id,
      judge: 'constant',
      samples: [sample(constant)],
      label: constant,
      consistency: constant ? 1 : 0,
    });
  }
  return {
    version: 1,
    createdAt: '2026-09-11T09:14:00.000Z',
    labels: LABELS,
    labelType: 'ordinal',
    samples: 1,
    items,
    judges: [
      { name: 'good', provider: 'fake', model: 'm', extract: { type: 'label' }, promptHash: 'a' },
      {
        name: 'lenient',
        provider: 'fake',
        model: 'm',
        extract: { type: 'label' },
        promptHash: 'b',
      },
      {
        name: 'constant',
        provider: 'fake',
        model: 'm',
        extract: { type: 'label' },
        promptHash: 'c',
      },
    ],
    judgments,
  };
}

describe('computeReport', () => {
  const run = makeRun();
  const report = computeReport(run, { bootstrapIterations: 200 });

  it('ranks the judges the way a person would', () => {
    const ranked = rankJudges(report).map((j) => j.name);
    expect(ranked).toEqual(['good', 'lenient', 'constant']);
    const good = report.judges.find((j) => j.name === 'good');
    const constant = report.judges.find((j) => j.name === 'constant');
    expect(good?.band).toBe('strong');
    expect(good?.kappa).toBeGreaterThan(0.8);
    // A judge that always says pass gets ~0 kappa even with ~50% accuracy.
    expect(Math.abs(constant?.kappa ?? 1)).toBeLessThan(0.02);
    expect(constant?.accuracy).toBeGreaterThan(0.4);
    expect(constant?.parseFailures).toBe(12);
  });

  it('computes chance agreement and confidence intervals', () => {
    const good = report.judges.find((j) => j.name === 'good') as (typeof report.judges)[number];
    expect(good.chance).toBeGreaterThan(0.2);
    expect(good.chance).toBeLessThan(0.7);
    expect(good.kappaCI.low).toBeLessThanOrEqual(good.kappa);
    expect(good.kappaCI.high).toBeGreaterThanOrEqual(good.kappa);
    expect(good.kappaCI.iterations).toBe(200);
    expect(report.bootstrap).toEqual({ iterations: 200, seed: 7, level: 0.95 });
  });

  it('is deterministic', () => {
    expect(computeReport(run, { bootstrapIterations: 200 })).toEqual(report);
  });

  it('classifies disagreement direction on an ordinal label set', () => {
    const lenient = report.judges.find(
      (j) => j.name === 'lenient',
    ) as (typeof report.judges)[number];
    expect(lenient.lenient).toBeGreaterThan(0);
    expect(lenient.harsh).toBe(0);
    expect(lenient.disagreements.every((d) => d.direction === 'lenient')).toBe(true);
    // The heaviest cell is one of the two lenient moves.
    expect([`${lenient.worstCell?.row}>${lenient.worstCell?.col}`]).toContainEqual(
      expect.stringMatching(/^(fail>warn|warn>pass)$/),
    );
    expect(lenient.disagreements[0]).toMatchObject({
      human: expect.any(String),
      judge: expect.any(String),
      category: expect.any(String),
    });
  });

  it('breaks agreement down by category', () => {
    const good = report.judges.find((j) => j.name === 'good') as (typeof report.judges)[number];
    expect(good.perCategory.map((c) => c.category)).toEqual(['citation', 'format', 'tone']);
    expect(good.perCategory.reduce((s, c) => s + c.n, 0)).toBe(good.n);
  });

  it('reports judge versus judge agreement and the human ceiling', () => {
    expect(report.pairwise.map((p) => `${p.a}|${p.b}`)).toEqual([
      'good|lenient',
      'good|constant',
      'lenient|constant',
    ]);
    expect(report.humanCeiling?.raters).toBe(2);
    expect(report.humanCeiling?.alpha).toBeGreaterThan(0.7);
    expect(report.raters).toBe(2);
    expect(computeReport(makeRun(50, 1), { bootstrapIterations: 10 }).humanCeiling).toBeNull();
  });

  it('carries the reason from the judgment into the disagreement', () => {
    const good = report.judges.find((j) => j.name === 'good') as (typeof report.judges)[number];
    expect(good.disagreements[0]?.reason).toBe('looked fine');
  });
});

describe('humanConsensus', () => {
  it('takes the majority and returns null on a tie', () => {
    const item = (labels: string[]): Item => ({
      id: 'x',
      input: '',
      output: '',
      humanLabels: labels,
    });
    expect(humanConsensus(item(['pass']), LABELS)).toBe('pass');
    expect(humanConsensus(item(['pass', 'fail', 'fail']), LABELS)).toBe('fail');
    expect(humanConsensus(item(['pass', 'fail']), LABELS)).toBeNull();
  });
});

describe('evaluateGate', () => {
  const report = computeReport(makeRun(120), { bootstrapIterations: 10 });

  it('fails the constant judge and passes the good one', () => {
    const result = evaluateGate(report, { kappa: 0.6 });
    expect(result.passed).toBe(false);
    expect(result.failures.map((f) => f.judge)).toContain('constant');
    expect(result.failures.map((f) => f.judge)).not.toContain('good');
    expect(result.checks).toBe(3);
  });

  it('checks per category floors and lenient share', () => {
    const result = evaluateGate(report, { perCategory: 0.99, maxLenient: 0.01 });
    expect(result.failures.some((f) => f.check === 'perCategory' && f.category)).toBe(true);
    expect(result.failures.some((f) => f.check === 'maxLenient' && f.judge === 'lenient')).toBe(
      true,
    );
    expect(evaluateGate(report, {}).passed).toBe(true);
  });
});
