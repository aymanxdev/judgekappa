import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { Report, RunResult } from '@judgekappa/core';
import { toCsv } from '@judgekappa/core';

export class CliError extends Error {
  readonly exitCode: number;
  constructor(message: string, exitCode = 1) {
    super(message);
    this.name = 'CliError';
    this.exitCode = exitCode;
  }
}

export async function writeText(path: string, text: string): Promise<string> {
  const abs = resolve(path);
  await mkdir(dirname(abs), { recursive: true });
  await writeFile(abs, text, 'utf8');
  return abs;
}

export async function readRun(path: string): Promise<RunResult> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (err) {
    throw new CliError(`cannot read run file '${path}': ${(err as Error).message}`);
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new CliError(`'${path}' is not valid JSON`);
  }
  return validateRun(data, path);
}

/** Structural check on a run file so a hand edited or foreign file fails early. */
export function validateRun(data: unknown, where: string): RunResult {
  const r = data as Partial<RunResult> | null;
  if (
    !r ||
    typeof r !== 'object' ||
    r.version !== 1 ||
    !Array.isArray(r.labels) ||
    !Array.isArray(r.items) ||
    !Array.isArray(r.judges) ||
    !Array.isArray(r.judgments) ||
    (r.labelType !== 'nominal' && r.labelType !== 'ordinal')
  ) {
    throw new CliError(`'${where}' is not a judgekappa run file (expected version 1)`);
  }
  for (const it of r.items) {
    if (
      typeof it?.id !== 'string' ||
      typeof it.input !== 'string' ||
      typeof it.output !== 'string' ||
      !Array.isArray(it.humanLabels)
    ) {
      throw new CliError(`'${where}': malformed item`);
    }
  }
  for (const j of r.judgments) {
    if (typeof j?.itemId !== 'string' || typeof j.judge !== 'string' || !Array.isArray(j.samples)) {
      throw new CliError(`'${where}': malformed judgment`);
    }
  }
  return r as RunResult;
}

/** The agreement table as CSV, one row per judge plus per category rows. */
export function reportCsv(report: Report): string {
  const rows: unknown[][] = [
    [
      'judge',
      'category',
      'n',
      'accuracy',
      'kappa',
      'kappa_ci_low',
      'kappa_ci_high',
      'alpha',
      'band',
    ],
  ];
  for (const j of report.judges) {
    rows.push([
      j.name,
      '',
      j.n,
      fix(j.accuracy),
      fix(j.kappa),
      fix(j.kappaCI.low),
      fix(j.kappaCI.high),
      fix(j.alpha),
      j.band ?? '',
    ]);
    for (const c of j.perCategory) {
      rows.push([j.name, c.category, c.n, fix(c.accuracy), fix(c.kappa), '', '', '', c.band ?? '']);
    }
  }
  return toCsv(rows);
}

/** Every confusion matrix as CSV, long format. */
export function matrixCsv(report: Report): string {
  const rows: unknown[][] = [['judge', 'human', 'judge_label', 'count']];
  for (const j of report.judges) {
    j.matrix.counts.forEach((row, r) => {
      row.forEach((count, c) => {
        rows.push([j.name, j.matrix.labels[r], j.matrix.labels[c], count]);
      });
    });
  }
  return toCsv(rows);
}

/** Disagreements as CSV so they can be triaged in a spreadsheet. */
export function disagreementsCsv(report: Report): string {
  const rows: unknown[][] = [
    [
      'judge',
      'item',
      'category',
      'human',
      'judge_label',
      'direction',
      'confidence',
      'reason',
      'output',
    ],
  ];
  for (const j of report.judges) {
    for (const d of j.disagreements) {
      rows.push([
        j.name,
        d.itemId,
        d.category ?? '',
        d.human,
        d.judge,
        d.direction,
        d.confidence ?? '',
        d.reason ?? '',
        d.output,
      ]);
    }
  }
  return toCsv(rows);
}

function fix(x: number): string {
  return Number.isFinite(x) ? x.toFixed(4) : '';
}
