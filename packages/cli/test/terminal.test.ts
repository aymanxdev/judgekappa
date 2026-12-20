import { computeReport, evaluateGate, sampleRun } from '@judgekappa/core';
import { describe, expect, it } from 'vitest';
import { packEntriesIntoLines, renderTerminal, widestLine, wrapText } from '../src/terminal.js';

const report = computeReport(sampleRun(), { bootstrapIterations: 200 });
const ESC = String.fromCharCode(27);
const stripAnsi = (s: string) =>
  s
    .split(ESC)
    .map((part, i) => (i === 0 ? part : part.replace(/^\[[0-9;]*m/, '')))
    .join('');

describe('renderTerminal', () => {
  it('matches the snapshot without colour', () => {
    const text = renderTerminal(report, { colour: false, version: '0.1.0' });
    expect(text).toMatchSnapshot();
  });

  it('never exceeds 80 columns, with or without colour', () => {
    expect(widestLine(renderTerminal(report, { colour: false }))).toBeLessThanOrEqual(80);
    expect(widestLine(renderTerminal(report, { colour: true }))).toBeLessThanOrEqual(80);
  });

  it('loses nothing when colour is off', () => {
    const plain = renderTerminal(report, { colour: false });
    const coloured = renderTerminal(report, { colour: true });
    expect(stripAnsi(coloured)).toBe(plain);
  });

  it('wraps the unparsed line to 80 columns when many judges fail to parse', () => {
    const runWithManyJudges = sampleRun({ items: 60 });
    const judgeNames = Array.from({ length: 8 }, (_, index) => `model-number-${index} · rubric`);
    runWithManyJudges.judges = judgeNames.map((name) => ({
      ...(runWithManyJudges.judges[0] as (typeof runWithManyJudges.judges)[number]),
      name,
    }));
    const templateJudgments = runWithManyJudges.judgments.filter(
      (judgment) => judgment.judge === runWithManyJudges.judgments[0]?.judge,
    );
    runWithManyJudges.judgments = judgeNames.flatMap((name) =>
      templateJudgments.map((judgment, index) => ({
        ...judgment,
        judge: name,
        label: index === 0 ? null : judgment.label,
      })),
    );
    const reportText = renderTerminal(
      computeReport(runWithManyJudges, { bootstrapIterations: 50 }),
      { colour: false },
    );
    expect(widestLine(reportText)).toBeLessThanOrEqual(80);
    for (const name of judgeNames) {
      expect(reportText).toContain(`${name} 1`);
    }
  });

  it('never splits an entry across lines', () => {
    const packedLines = packEntriesIntoLines(
      ['first-judge · rubric 2', 'second-judge · rubric 1', 'third-judge · zero-shot 4'],
      'unparsed  ',
      '   ',
    );
    expect(packedLines.every((packedLine) => packedLine.length <= 80)).toBe(true);
    expect(packedLines.join('\n')).toContain('third-judge · zero-shot 4');
  });

  it('does not claim agreement when no item could be compared', () => {
    const runWithNoJudgeLabels = sampleRun({ items: 12 });
    for (const judgment of runWithNoJudgeLabels.judgments) {
      judgment.label = null;
    }
    const reportText = renderTerminal(
      computeReport(runWithNoJudgeLabels, { bootstrapIterations: 50 }),
      { colour: false },
    );
    expect(reportText).toContain('no item had both a human label and a judge label');
    expect(reportText).not.toContain('agree on every item');
  });

  it('lines up every row of the confusion matrix', () => {
    const reportText = renderTerminal(report, { colour: false });
    const confusionMatrixSection = (reportText.split('CONFUSION MATRIX')[1] as string).split(
      'on diagonal',
    )[0] as string;
    const isDivider = (character: string) => character === '│' || character === '┼';
    const matrixLines = confusionMatrixSection
      .split('\n')
      .filter((line) => [...line].some(isDivider));
    const dividerColumns = new Set(matrixLines.map((line) => [...line].findIndex(isDivider)));
    expect(matrixLines.length).toBeGreaterThan(2);
    expect(dividerColumns.size).toBe(1);
  });

  it('ranks judges best first and names the weak category', () => {
    const text = renderTerminal(report, { colour: false });
    const table = text.split('CONFUSION MATRIX')[0] as string;
    const rubric = table.indexOf('haiku-4.5 · rubric-v3');
    const zero = table.indexOf('gpt-5-mini · zero-shot');
    expect(rubric).toBeGreaterThan(-1);
    expect(rubric).toBeLessThan(zero);
    expect(text).toContain('human ceiling (2 raters)');
    expect(text).toContain('PER CATEGORY');
    expect(text).toMatch(/tone\s+[█·]+\s+0\.\d\d/);
  });

  it('prints gate failures', () => {
    const gate = evaluateGate(report, { kappa: 0.9 });
    const text = renderTerminal(report, { colour: false, gate });
    expect(text).toContain('FAIL');
    expect(text).toContain('floor 0.90');
    const ok = renderTerminal(report, { colour: false, gate: evaluateGate(report, {}) });
    expect(ok).toContain('gate passed');
  });

  it('can focus on a different judge', () => {
    const text = renderTerminal(report, { colour: false, focus: 'gpt-5-mini · zero-shot' });
    expect(text).toContain('CONFUSION MATRIX   gpt-5-mini · zero-shot');
  });
});

describe('wrapText', () => {
  it('hard wraps with a hanging indent', () => {
    const lines = wrapText('one two three four five six seven eight nine ten', 20, '   ', 0);
    expect(lines).toEqual(['one two three four', '   five six seven', '   eight nine ten']);
    expect(lines.every((l) => l.length <= 20)).toBe(true);
  });
});
