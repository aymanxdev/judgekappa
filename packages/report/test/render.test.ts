import { createHash } from 'node:crypto';
import { computeReport, evaluateGate, sampleRun } from '@judgekappa/core';
import type { RunResult } from '@judgekappa/core';
import { describe, expect, it } from 'vitest';
import { renderHtml } from '../src/index.js';

const report = computeReport(sampleRun({ items: 120 }), { bootstrapIterations: 100 });

describe('renderHtml', () => {
  it('matches the snapshot', () => {
    expect(renderHtml(report, { title: 'snapshot', version: '0.1.0' })).toMatchSnapshot();
  });

  it('is self contained with a hash pinned script', () => {
    const html = renderHtml(report);
    expect(html).not.toMatch(/<(script|link|img)[^>]+(src|href)=["']https?:/);
    const [, script] = html.match(/<script>([\s\S]*?)<\/script>/) ?? [];
    const hash = createHash('sha256')
      .update(script ?? '')
      .digest('base64');
    expect(html).toContain(`script-src 'sha256-${hash}'`);
    expect(html).toContain("default-src 'none'");
  });

  it('escapes everything that came from the data', () => {
    const run = sampleRun({ items: 12 });
    const hostile = '<img src=x onerror=alert(1)>"\'&';
    const item = run.items[0] as RunResult['items'][number];
    item.output = hostile;
    item.input = hostile;
    item.category = 'x<b>y';
    for (const j of run.judgments) {
      if (j.itemId === item.id) {
        j.reason = hostile;
        j.label = j.label === 'pass' ? 'fail' : 'pass';
      }
    }
    const judge = run.judges[0] as RunResult['judges'][number];
    judge.name = '</script><script>alert(2)</script>';
    for (const j of run.judgments) {
      if (j.judge === 'haiku-4.5 · rubric-v3') {
        j.judge = judge.name;
      }
    }
    const html = renderHtml(computeReport(run, { bootstrapIterations: 10 }), { title: hostile });
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('</script><script>alert');
    expect(html).not.toContain('x<b>y');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('renders every judge, the ceiling, the gate and the categories', () => {
    const gate = evaluateGate(report, { kappa: 0.9 });
    const html = renderHtml(report, { gate });
    for (const j of report.judges) {
      expect(html).toContain(j.name.replace(/'/g, '&#39;'));
    }
    expect(html).toContain('human ceiling');
    expect(html).toContain('gate failed');
    expect(html).toContain('Agreement per category');
    expect(html).toContain('class="tab"');
    expect((html.match(/class="row"/g) ?? []).length).toBe(
      report.judges.reduce((s, j) => s + j.disagreements.length, 0),
    );
  });

  it('copes with one judge, one rater and no categories', () => {
    const run = sampleRun({ items: 20, raters: 1 });
    run.judges = run.judges.slice(0, 1);
    run.judgments = run.judgments.filter((j) => j.judge === run.judges[0]?.name);
    for (const it of run.items) {
      it.category = undefined;
    }
    const html = renderHtml(computeReport(run, { bootstrapIterations: 10 }));
    expect(html).not.toContain('class="tab"');
    expect(html).not.toContain('human ceiling');
    expect(html).toContain('No categories in this dataset');
  });
});
