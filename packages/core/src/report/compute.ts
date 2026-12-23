import {
  type AgreementBand,
  type ConfidenceInterval,
  type ConfusionMatrix,
  accuracy,
  band,
  bootstrapCI,
  confusionMatrix,
  kappaFromMatrix,
  krippendorffsAlpha,
  worstCell,
} from '../stats/index.js';
import type { Item, Judgment, LabelType, RunResult } from '../types.js';
import { type ConfidenceReport, computeConfidence } from './confidence.js';

export type Direction = 'lenient' | 'harsh' | 'other';

/**
 * Which way a judge errs on ordinal labels listed best first: a better label
 * than the humans gave is lenient, a worse one is harsh.
 */
export function directionOfJudgeError(
  labelsBestFirst: ReadonlyArray<string>,
  humanLabel: string,
  judgeLabel: string,
): 'lenient' | 'harsh' {
  return labelsBestFirst.indexOf(judgeLabel) < labelsBestFirst.indexOf(humanLabel)
    ? 'lenient'
    : 'harsh';
}

export interface Disagreement {
  itemId: string;
  category: string | null;
  human: string;
  judge: string;
  input: string;
  output: string;
  reason: string | null;
  confidence: number | null;
  /** Whether the judge picked an earlier (lenient) or later (harsh) label than the human. */
  direction: Direction;
}

export interface CategoryReport {
  category: string;
  n: number;
  accuracy: number;
  kappa: number;
  band: AgreementBand | null;
}

export interface JudgeReport {
  name: string;
  provider: string;
  model: string;
  /** Items with a human consensus label and a parsed judge label. */
  n: number;
  /** Items where no label could be read from the judge's output (or the vote tied). */
  parseFailures: number;
  accuracy: number;
  kappa: number;
  kappaCI: ConfidenceInterval;
  /** Expected agreement by chance: the credit accuracy gives away. */
  chance: number;
  alpha: number;
  band: AgreementBand | null;
  matrix: ConfusionMatrix;
  worstCell: { row: string; col: string; count: number } | null;
  perCategory: CategoryReport[];
  disagreements: Disagreement[];
  lenient: number;
  harsh: number;
  /** Mean self-consistency across samples; 1 when samples is 1. */
  consistency: number;
  /** Whether the judge's confidence is worth acting on. Null when it gave none. */
  confidence: ConfidenceReport | null;
}

export interface PairwiseReport {
  a: string;
  b: string;
  n: number;
  accuracy: number;
  kappa: number;
  band: AgreementBand | null;
}

export interface HumanCeiling {
  raters: number;
  /** Alpha across all human raters. */
  alpha: number;
  /** Kappa between the first two raters. */
  kappa: number;
  n: number;
}

export interface Report {
  version: 1;
  createdAt: string;
  labels: string[];
  labelType: LabelType;
  items: number;
  raters: number;
  samples: number;
  /** Items whose human raters tied, excluded from every judge metric. */
  humanTies: number;
  judges: JudgeReport[];
  pairwise: PairwiseReport[];
  humanCeiling: HumanCeiling | null;
  bootstrap: { iterations: number; seed: number; level: number };
}

export interface ComputeOptions {
  bootstrapIterations?: number;
  seed?: number;
  level?: number;
  /** Cap on disagreements kept per judge in the report. */
  maxDisagreements?: number;
}

/** Majority human label, or null on a tie. */
export function humanConsensus(item: Item, labels: ReadonlyArray<string>): string | null {
  if (item.humanLabels.length === 1) {
    return item.humanLabels[0] ?? null;
  }
  const votes = new Map<string, number>();
  for (const l of item.humanLabels) {
    votes.set(l, (votes.get(l) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestN = 0;
  let tie = false;
  for (const l of labels) {
    const v = votes.get(l) ?? 0;
    if (v > bestN) {
      best = l;
      bestN = v;
      tie = false;
    } else if (v === bestN && v > 0) {
      tie = true;
    }
  }
  return tie ? null : best;
}

/** Turn a run into every number the reports print. Pure and deterministic. */
export function computeReport(run: RunResult, options: ComputeOptions = {}): Report {
  const iterations = options.bootstrapIterations ?? 1000;
  const seed = options.seed ?? 7;
  const level = options.level ?? 0.95;
  const maxDisagreements = options.maxDisagreements ?? 500;
  const labels = run.labels;
  const alphaMetric = run.labelType === 'ordinal' ? 'ordinal' : 'nominal';
  const weighting = run.labelType === 'ordinal' ? 'linear' : 'none';

  const consensus = run.items.map((it) => humanConsensus(it, labels));
  const humanTies = consensus.filter((c) => c === null).length;
  const raters = run.items.reduce((m, it) => Math.max(m, it.humanLabels.length), 0);

  const byJudge = new Map<string, Map<string, Judgment>>();
  for (const j of run.judgments) {
    const m = byJudge.get(j.judge) ?? new Map<string, Judgment>();
    m.set(j.itemId, j);
    byJudge.set(j.judge, m);
  }
  const judgeLabels = (name: string): (string | null)[] =>
    run.items.map((it) => byJudge.get(name)?.get(it.id)?.label ?? null);

  const judges: JudgeReport[] = run.judges.map((summary) => {
    const jl = judgeLabels(summary.name);
    const judgments = run.items.map((it) => byJudge.get(summary.name)?.get(it.id));
    const matrix = confusionMatrix(consensus, jl, labels);
    const k = kappaFromMatrix(matrix, { weighting });
    const paired = run.items
      .map((_, i) => i)
      .filter((i) => consensus[i] !== null && jl[i] !== null);
    const kappaCI = bootstrapCI(
      paired.length,
      (idx) =>
        kappaFromMatrix(
          confusionMatrix(
            idx.map((i) => consensus[paired[i] as number] ?? null),
            idx.map((i) => jl[paired[i] as number] ?? null),
            labels,
          ),
          { weighting },
        ).kappa,
      { iterations, seed, level },
    );
    const alpha = krippendorffsAlpha([consensus, jl], { metric: alphaMetric, labels }).alpha;

    const categories = new Map<string, number[]>();
    run.items.forEach((it, i) => {
      if (!it.category) {
        return;
      }
      const list = categories.get(it.category) ?? [];
      list.push(i);
      categories.set(it.category, list);
    });
    const perCategory: CategoryReport[] = [...categories.entries()]
      .map(([category, idx]) => {
        const m = confusionMatrix(
          idx.map((i) => consensus[i] ?? null),
          idx.map((i) => jl[i] ?? null),
          labels,
        );
        const kk = kappaFromMatrix(m, { weighting }).kappa;
        return {
          category,
          n: m.n,
          accuracy: accuracy(
            idx.map((i) => consensus[i] ?? null),
            idx.map((i) => jl[i] ?? null),
          ),
          kappa: kk,
          band: band(kk),
        };
      })
      .sort((a, b) => a.category.localeCompare(b.category));

    const disagreements: Disagreement[] = [];
    let lenient = 0;
    let harsh = 0;
    run.items.forEach((it, i) => {
      const h = consensus[i] ?? null;
      const j = jl[i] ?? null;
      if (h === null || j === null || h === j) {
        return;
      }
      const direction: Direction =
        run.labelType === 'ordinal' ? directionOfJudgeError(labels, h, j) : 'other';
      if (direction === 'lenient') {
        lenient++;
      }
      if (direction === 'harsh') {
        harsh++;
      }
      const jd = judgments[i];
      disagreements.push({
        itemId: it.id,
        category: it.category ?? null,
        human: h,
        judge: j,
        input: it.input,
        output: it.output,
        reason: jd?.reason ?? null,
        confidence: jd?.confidence ?? null,
        direction,
      });
    });
    disagreements.sort(
      (a, b) => (b.confidence ?? -1) - (a.confidence ?? -1) || a.itemId.localeCompare(b.itemId),
    );

    const consistencies = judgments
      .filter((jd): jd is Judgment => jd !== undefined && jd.label !== null)
      .map((jd) => jd.consistency);
    const consistency =
      consistencies.length === 0
        ? 0
        : consistencies.reduce((a, b) => a + b, 0) / consistencies.length;

    return {
      name: summary.name,
      provider: summary.provider,
      model: summary.model,
      n: matrix.n,
      parseFailures: jl.filter((l) => l === null).length,
      accuracy: k.po,
      kappa: k.kappa,
      kappaCI,
      chance: k.pe,
      alpha,
      band: band(k.kappa),
      matrix,
      worstCell: worstCell(matrix),
      perCategory,
      disagreements: disagreements.slice(0, maxDisagreements),
      lenient,
      harsh,
      consistency,
      confidence: computeConfidence(run.items, judgments, consensus, labels, weighting, {
        iterations,
        seed,
        level,
      }),
    };
  });

  const pairwise: PairwiseReport[] = [];
  for (let a = 0; a < run.judges.length; a++) {
    for (let b = a + 1; b < run.judges.length; b++) {
      const la = judgeLabels((run.judges[a] as { name: string }).name);
      const lb = judgeLabels((run.judges[b] as { name: string }).name);
      const m = confusionMatrix(la, lb, labels);
      const kk = kappaFromMatrix(m, { weighting }).kappa;
      pairwise.push({
        a: (run.judges[a] as { name: string }).name,
        b: (run.judges[b] as { name: string }).name,
        n: m.n,
        accuracy: accuracy(la, lb),
        kappa: kk,
        band: band(kk),
      });
    }
  }

  let humanCeiling: HumanCeiling | null = null;
  if (raters >= 2) {
    const raterRows: (string | null)[][] = Array.from({ length: raters }, (_, r) =>
      run.items.map((it) => it.humanLabels[r] ?? null),
    );
    const alpha = krippendorffsAlpha(raterRows, { metric: alphaMetric, labels }).alpha;
    const m = confusionMatrix(raterRows[0] ?? [], raterRows[1] ?? [], labels);
    humanCeiling = { raters, alpha, kappa: kappaFromMatrix(m, { weighting }).kappa, n: m.n };
  }

  return {
    version: 1,
    createdAt: run.createdAt,
    labels: [...labels],
    labelType: run.labelType,
    items: run.items.length,
    raters,
    samples: run.samples,
    humanTies,
    judges,
    pairwise,
    humanCeiling,
    bootstrap: { iterations, seed, level },
  };
}

/** Sort judges best first by kappa, NaN last. */
export function rankJudges(report: Report): JudgeReport[] {
  return [...report.judges].sort((a, b) => {
    const ka = Number.isFinite(a.kappa) ? a.kappa : Number.NEGATIVE_INFINITY;
    const kb = Number.isFinite(b.kappa) ? b.kappa : Number.NEGATIVE_INFINITY;
    return kb - ka || a.name.localeCompare(b.name);
  });
}
