import demo from '@/generated/demo.json';

/**
 * Everything the site shows about the demo run. It all comes from the real
 * `judgekappa demo` output, written by scripts/write-demo-data.mjs at build
 * time, so the site can never disagree with the CLI.
 */
export type TerminalTone = 'plain' | 'bright' | 'dim' | 'rule' | 'accent' | 'good' | 'warn' | 'bad';
export interface TerminalSegment {
  text: string;
  tone: TerminalTone;
}
export type TerminalLine = TerminalSegment[];

export const cliVersion: string = demo.cliVersion;
export const demoReport = demo.report;
export const gateFloors = demo.gateFloors;
export const fullReportLines = demo.terminal.fullReport as TerminalLine[];
export const gateLines = demo.terminal.gate as TerminalLine[];

const judgesByKappa = [...demoReport.judges].sort((first, second) => second.kappa - first.kappa);
const strongestJudge = judgesByKappa[0];
if (!strongestJudge) {
  throw new Error('the demo report has no judges');
}
export const bestJudge = strongestJudge;
export const humanCeiling = demoReport.humanCeiling;

export const heroJudges = demoReport.judges.map((judge) => ({
  name: judge.name,
  kappa: judge.kappa,
  accuracy: judge.accuracy,
}));

export const categories = [...bestJudge.perCategory]
  .sort((first, second) => second.kappa - first.kappa)
  .map((category) => ({ name: category.category, kappa: category.kappa, n: category.n }));

const weakestCategoryOrUndefined = categories.at(-1);
if (!weakestCategoryOrUndefined) {
  throw new Error('the demo report has no categories');
}
export const weakestCategory = weakestCategoryOrUndefined;

function joinLineText(line: TerminalLine): string {
  return line.map((segment) => segment.text).join('');
}

/** The lines of the full report from the table header down to the human ceiling row. */
export const agreementTableLines: TerminalLine[] = fullReportLines.slice(
  fullReportLines.findIndex((line) => joinLineText(line).startsWith('judge ')),
  fullReportLines.findIndex((line) => joinLineText(line).startsWith('human ceiling')) + 1,
);

export interface DemoRow {
  id: string;
  category: string;
  human: string;
  judge: string;
  /** Null when the judge gave no confidence for this item. */
  conf: number | null;
  item: string;
  reason: string;
}

export const disagreements: DemoRow[] = bestJudge.disagreements.map((disagreement) => ({
  id: disagreement.itemId,
  category: disagreement.category,
  human: disagreement.human,
  judge: disagreement.judge,
  conf: disagreement.confidence,
  item: `"${disagreement.output}"`,
  reason: disagreement.reason ?? '',
}));

export function colourForKappaBand(kappa: number): string {
  if (kappa >= 0.8) {
    return 'var(--strong)';
  }
  if (kappa >= 0.6) {
    return 'var(--moderate)';
  }
  if (kappa >= 0.4) {
    return 'var(--weak)';
  }
  return 'var(--poor)';
}

export const LABEL_COLOUR: Record<string, string> = {
  pass: 'var(--strong)',
  warn: 'var(--weak)',
  fail: 'var(--poor)',
};

export function formatAsPercent(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}
