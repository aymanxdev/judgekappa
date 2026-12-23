import type { GateResult, JudgeReport, Report } from '@judgekappa/core';
import { directionOfJudgeError, rankJudges } from '@judgekappa/core';
import { type Palette, colourPalette, plainPalette, visibleLength } from './ansi.js';

export interface TerminalOptions {
  colour?: boolean;
  /** Which judge gets the matrix, category and disagreement sections. Defaults to the best. */
  focus?: string;
  /** How many disagreements to print. */
  disagreements?: number;
  version?: string;
  /** Extra lines appended after the report, e.g. paths written. */
  footer?: string[];
  gate?: GateResult | null;
}

export const WIDTH = 80;
const RULE = '─'.repeat(WIDTH);
const NAME_WIDTH = 28;

const fmt = (x: number, digits = 3): string => (Number.isFinite(x) ? x.toFixed(digits) : '-');
const pct = (x: number): string => (Number.isFinite(x) ? `${(x * 100).toFixed(1)}%` : '-');

function range(ci: { low: number; high: number }): string {
  return Number.isFinite(ci.low) ? `${fmt(ci.low, 2)}-${fmt(ci.high, 2)}` : '-';
}

function clip(s: string, width: number): string {
  const oneLine = s.replace(/\s+/g, ' ').trim();
  return oneLine.length <= width ? oneLine : `${oneLine.slice(0, Math.max(0, width - 1))}…`;
}

/**
 * Lays out entries after a label, starting a new line (indented under the first
 * entry) before an entry would pass WIDTH. An entry is never split across lines.
 */
export function packEntriesIntoLines(
  entries: ReadonlyArray<string>,
  label: string,
  separator: string,
): string[] {
  const continuationIndent = ' '.repeat(label.length);
  const lines: string[] = [];
  let currentLine = label;
  let currentLineHasEntry = false;
  for (const entry of entries) {
    const candidate = currentLineHasEntry
      ? `${currentLine}${separator}${entry}`
      : `${currentLine}${entry}`;
    if (candidate.length > WIDTH && currentLineHasEntry) {
      lines.push(currentLine);
      currentLine = `${continuationIndent}${entry}`;
    } else {
      currentLine = candidate;
    }
    currentLineHasEntry = true;
  }
  lines.push(currentLine);
  return lines;
}

/** Hard wrap at `width` with a hanging indent, keeping one left edge for the eye. */
export function wrapText(
  text: string,
  width: number,
  indent: string,
  firstPrefixLength = indent.length,
): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line === '' ? word : `${line} ${word}`;
    const limit = lines.length === 0 ? width - firstPrefixLength : width - indent.length;
    if (candidate.length > limit && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line !== '') {
    lines.push(line);
  }
  return lines.map((l, i) => (i === 0 ? l : indent + l));
}

function bandColour(p: Palette, band: JudgeReport['band']): (s: string) => string {
  switch (band) {
    case 'strong':
      return p.good;
    case 'moderate':
      return (s) => s;
    case 'weak':
      return p.warn;
    case 'poor':
      return p.bad;
    default:
      return p.dim;
  }
}

function labelColour(p: Palette, labels: string[], label: string): (s: string) => string {
  const i = labels.indexOf(label);
  if (labels.length < 2 || i < 0) {
    return (s) => s;
  }
  if (i === 0) {
    return p.good;
  }
  if (i === labels.length - 1) {
    return p.bad;
  }
  return p.warn;
}

/** Render the whole run in 80 columns, in the order agreement, matrix, disagreements. */
export function renderTerminal(report: Report, options: TerminalOptions = {}): string {
  const p = options.colour ? colourPalette : plainPalette;
  const ranked = rankJudges(report);
  const focus =
    (options.focus ? report.judges.find((j) => j.name === options.focus) : undefined) ?? ranked[0];
  const out: string[] = [];
  const line = (s = '') => out.push(s);
  const rule = () => line(p.rule(RULE));
  const heading = (s: string, rest = '') => line(`${p.bright(s)}${rest}`);

  const version = options.version ?? '';
  line(
    `${p.bright(`judgekappa ${version}`.trim())}   ${report.items} items   classes: ${report.labels.join(' ')}   seed ${report.bootstrap.seed}   raters ${report.raters}`,
  );
  rule();
  heading('AGREEMENT WITH HUMAN LABELS');
  line();
  line(
    `${'judge'.padEnd(NAME_WIDTH)}${'kappa'.padStart(7)}${'95% ci'.padStart(12)}${'alpha'.padStart(7)}${'acc'.padStart(7)}${'n'.padStart(6)}  band`,
  );
  line(
    p.rule(
      `${'─'.repeat(NAME_WIDTH - 2)}  ${'─'.repeat(5)}  ${'─'.repeat(10)}  ${'─'.repeat(5)}  ${'─'.repeat(5)}  ${'─'.repeat(4)}  ${'─'.repeat(8)}`,
    ),
  );
  for (const j of ranked) {
    const c = bandColour(p, j.band);
    const ci = Number.isFinite(j.kappaCI.low)
      ? `${fmt(j.kappaCI.low, 2)}-${fmt(j.kappaCI.high, 2)}`
      : '-';
    line(
      `${p.bright(clip(j.name, NAME_WIDTH - 2).padEnd(NAME_WIDTH))}${c(fmt(j.kappa).padStart(7))}${ci.padStart(12)}${fmt(j.alpha).padStart(7)}${fmt(j.accuracy).padStart(7)}${String(j.n).padStart(6)}  ${c(j.band ?? 'n/a')}`,
    );
  }
  if (report.humanCeiling) {
    const h = report.humanCeiling;
    line(
      p.dim(
        `${clip(`human ceiling (${h.raters} raters)`, NAME_WIDTH - 2).padEnd(NAME_WIDTH)}${fmt(h.kappa).padStart(7)}${'-'.padStart(12)}${fmt(h.alpha).padStart(7)}${'-'.padStart(7)}${String(h.n).padStart(6)}  ceiling`,
      ),
    );
  }
  line();
  line(p.dim('bands  poor <0.40   weak 0.40 to 0.60   moderate 0.60 to 0.80   strong >0.80'));
  line(p.dim('accuracy is shown for reference only. it ignores chance agreement.'));
  const failures = report.judges.filter((j) => j.parseFailures > 0);
  if (failures.length > 0) {
    const unparsedEntries = failures.map((j) => `${clip(j.name, 30)} ${j.parseFailures}`);
    for (const unparsedLine of packEntriesIntoLines(unparsedEntries, 'unparsed  ', '   ')) {
      line(p.dim(unparsedLine));
    }
  }
  if (report.humanTies > 0) {
    line(p.dim(`human ties  ${report.humanTies} items excluded (raters split evenly)`));
  }

  if (report.pairwise.length > 0) {
    rule();
    heading('JUDGE VERSUS JUDGE', `   kappa between judges, ${report.items} items`);
    line();
    for (const pw of report.pairwise) {
      const c = bandColour(p, pw.band);
      line(
        `  ${clip(pw.a, 24).padEnd(25)} ${clip(pw.b, 24).padEnd(25)}${c(fmt(pw.kappa).padStart(7))}   ${c(pw.band ?? 'n/a')}`,
      );
    }
  }

  if (focus) {
    renderMatrix(report, focus, p, line, rule, heading);
    renderCategories(focus, p, line, rule, heading);
    renderConfidence(focus, p, line, rule, heading);
    renderDisagreements(report, focus, p, line, rule, heading, options.disagreements ?? 4);
  }

  if (options.gate) {
    rule();
    const g = options.gate;
    if (g.passed) {
      line(`${p.good('ok')}    gate passed: ${g.checks} checks`);
    } else {
      for (const f of g.failures) {
        const what = f.check === 'perCategory' ? `${f.category ?? ''} kappa` : f.check;
        line(
          `${p.bad('FAIL')}  ${clip(f.judge, 26).padEnd(27)} ${what.padEnd(14)} ${fmt(f.value, 2)}  floor ${fmt(f.floor, 2)}`,
        );
      }
      line(p.dim(`${g.failures.length} of ${g.checks} checks failed`));
    }
  }

  if (options.footer && options.footer.length > 0) {
    rule();
    for (const f of options.footer) {
      line(f);
    }
  }

  return `${out.join('\n')}\n`;
}

type Line = (s?: string) => void;

function renderMatrix(
  report: Report,
  j: JudgeReport,
  p: Palette,
  line: Line,
  rule: () => void,
  heading: (s: string, rest?: string) => void,
): void {
  rule();
  heading('CONFUSION MATRIX', `   ${p.accent(clip(j.name, 30))}   rows human / cols judge`);
  line();
  const labels = report.labels;
  const w = Math.max(6, ...labels.map((l) => l.length + 2));
  // Wide enough for 'judge total' and every 'human <label>' row head.
  const rowLabelWidth = Math.max('judge total'.length + 2, ...labels.map((l) => l.length + 8));
  line(
    `${''.padEnd(rowLabelWidth)}${labels.map((l) => l.padStart(w)).join('')}   │${'n'.padStart(8)}`,
  );
  j.matrix.counts.forEach((row, r) => {
    const cells = row.map((v, c) => {
      const s = String(v).padStart(w);
      if (r === c) {
        return p.good(s);
      }
      if (j.worstCell && labels[r] === j.worstCell.row && labels[c] === j.worstCell.col) {
        return p.warn(s);
      }
      return s;
    });
    line(
      `  ${`human ${labels[r] ?? ''}`.padEnd(rowLabelWidth - 2)}${cells.join('')}   │${String(j.matrix.rowTotals[r] ?? 0).padStart(8)}`,
    );
  });
  line(p.rule(`  ${'─'.repeat(rowLabelWidth - 2 + w * labels.length + 3)}┼${'─'.repeat(8)}`));
  line(
    `  ${'judge total'.padEnd(rowLabelWidth - 2)}${j.matrix.colTotals.map((v) => String(v).padStart(w)).join('')}   │${String(j.matrix.n).padStart(8)}`,
  );
  line();
  const onDiag = j.matrix.counts.reduce((s, row, i) => s + (row[i] ?? 0), 0);
  const off = j.matrix.n - onDiag;
  line(
    p.dim(
      `  on diagonal ${onDiag} (${pct(onDiag / Math.max(1, j.matrix.n))})   off diagonal ${off} (${pct(off / Math.max(1, j.matrix.n))})`,
    ),
  );
  if (j.worstCell) {
    const verdict =
      report.labelType === 'ordinal'
        ? `the judge is ${directionOfJudgeError(labels, j.worstCell.row, j.worstCell.col)}`
        : '';
    line(
      p.dim(
        `  worst cell  human ${j.worstCell.row} → judge ${j.worstCell.col}  ${j.worstCell.count} items  ${verdict}`.trimEnd(),
      ),
    );
  }
}

function renderCategories(
  j: JudgeReport,
  p: Palette,
  line: Line,
  rule: () => void,
  heading: (s: string, rest?: string) => void,
): void {
  if (j.perCategory.length === 0) {
    return;
  }
  rule();
  heading('PER CATEGORY', `   ${p.accent(clip(j.name, 30))}   kappa, 0 to 1`);
  line();
  const nameW = Math.min(20, Math.max(8, ...j.perCategory.map((c) => c.category.length)));
  const sorted = [...j.perCategory].sort((a, b) => {
    const ka = Number.isFinite(a.kappa) ? a.kappa : -2;
    const kb = Number.isFinite(b.kappa) ? b.kappa : -2;
    return kb - ka || a.category.localeCompare(b.category);
  });
  for (const c of sorted) {
    const filled = Number.isFinite(c.kappa)
      ? Math.round(Math.max(0, Math.min(1, c.kappa)) * 24)
      : 0;
    const bar = `${'█'.repeat(filled)}${'·'.repeat(24 - filled)}`;
    const col = bandColour(p, c.band);
    line(
      `  ${clip(c.category, nameW).padEnd(nameW + 2)}${col(bar)}  ${col(fmt(c.kappa, 2).padStart(5))}  ${String(c.n).padStart(5)}  ${col(c.band ?? 'n/a')}`,
    );
  }
}

function renderConfidence(
  j: JudgeReport,
  p: Palette,
  line: Line,
  rule: () => void,
  heading: (s: string, rest?: string) => void,
): void {
  const c = j.confidence;
  if (!c) {
    return;
  }
  rule();
  heading(
    'JUDGE CONFIDENCE',
    `   ${p.accent(clip(j.name, 30))}   is it unsure in the right places?`,
  );
  line();
  const questions = [
    { text: 'less sure where people disagreed', result: c.disputed },
    { text: 'less sure where it was wrong', result: c.mistakes },
  ];
  for (const { text, result } of questions) {
    if (!result) {
      line(p.dim(`  ${text.padEnd(34)}needs two human raters`));
      continue;
    }
    line(
      `  ${text.padEnd(34)}${p.bright(fmt(result.auc, 2).padStart(5))}${range(result.ci).padStart(12)}   ${result.flagged} of ${result.flagged + result.unflagged} items`,
    );
  }
  line(p.dim('  0.50 is a coin flip, 1.00 is perfect. a range that spans 0.50 shows no link.'));
  if (c.source === 'consistency') {
    line(p.dim('  the judge gave no confidence, so this is how often its samples agreed.'));
  }
  if (c.review.length === 0) {
    return;
  }
  line();
  line(
    `  ${'sent to a person'.padEnd(20)}${'cutoff'.padStart(8)}${'kappa on rest'.padStart(15)}${'95% ci'.padStart(12)}${'mistakes'.padStart(10)}${'disputed'.padStart(10)}`,
  );
  for (const r of c.review) {
    line(
      `  ${`${String(r.sent).padStart(5)}  (${pct(r.share)})`.padEnd(20)}${fmt(r.cutoff, 2).padStart(8)}${fmt(r.kappa).padStart(15)}${range(r.kappaCI).padStart(12)}${pct(r.mistakesCaught).padStart(10)}${pct(r.disputedCaught).padStart(10)}`,
    );
  }
  line(p.dim(`  nobody sent: kappa ${fmt(j.kappa)}. the last two columns are the share sent to a`));
  line(p.dim('  person. picking items at random would match the share in the first column.'));
}

function renderDisagreements(
  report: Report,
  j: JudgeReport,
  p: Palette,
  line: Line,
  rule: () => void,
  heading: (s: string, rest?: string) => void,
  count: number,
): void {
  rule();
  const total = j.disagreements.length;
  const shown = Math.min(count, total);
  const hasConf = j.disagreements.some((d) => d.confidence !== null);
  heading(
    'DISAGREEMENTS',
    `   ${shown} of ${total} shown${hasConf ? '   sorted by judge confidence, desc' : ''}`,
  );
  line();
  if (j.n === 0) {
    line(p.dim('  none. no item had both a human label and a judge label to compare.'));
    return;
  }
  if (total === 0) {
    line(p.dim('  none. the judge and the humans agree on every item.'));
    return;
  }
  for (const d of j.disagreements.slice(0, shown)) {
    const h = labelColour(p, report.labels, d.human)(d.human);
    const jj = labelColour(p, report.labels, d.judge)(d.judge);
    const conf =
      d.confidence !== null
        ? `conf ${(d.confidence >= 0.9 ? p.warn : (s: string) => s)(fmt(d.confidence, 2))}`
        : '';
    const head = `  ${p.accent(clip(d.itemId, 12))}  ${clip(d.category ?? '-', 12).padEnd(12)} human ${h} → judge ${jj}`;
    const pad = Math.max(1, WIDTH - visibleLength(head) - visibleLength(conf));
    line(`${head}${' '.repeat(pad)}${conf}`.trimEnd());
    line(`     ${p.dim('item')}  "${clip(d.output, 60)}"`);
    if (d.reason) {
      const wrapped = wrapText(`"${d.reason}"`, WIDTH, ' '.repeat(11));
      line(`     ${p.dim('why')}   ${wrapped[0] ?? ''}`);
      for (const w of wrapped.slice(1)) {
        line(w);
      }
    }
    line();
  }
  if (total > shown) {
    line(p.dim(`  ${total - shown} more · full list in the html report`));
  }
}

/** Fail loudly in tests if a line ever exceeds the 80 column budget. */
export function widestLine(rendered: string): number {
  return Math.max(...rendered.split('\n').map(visibleLength));
}
