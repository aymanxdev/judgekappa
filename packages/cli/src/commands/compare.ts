import { basename } from 'node:path';
import type { RunResult } from '@judgekappa/core';
import { type FlagSpecs, formatFlags, parseArgs } from '../args.js';
import { CliError, readRun } from '../io.js';
import { type CommandEnvironment, REPORT_FLAGS, buildReport, emitReport } from './shared.js';

const FLAGS: FlagSpecs = { ...REPORT_FLAGS };

export const help = `judgekappa compare <run-a.json> <run-b.json> [more runs...] [options]

Put judges from several runs side by side. The runs must cover the same items
with the same label set, which is what you get from running different judges
or prompts over one dataset. Judge names that collide are suffixed with the
file name.

Options
${formatFlags(FLAGS)}`;

/** Merge runs over identical items into one run with the union of judges. */
export function mergeRuns(runs: Array<{ path: string; run: RunResult }>): RunResult {
  const first = runs[0];
  if (!first) {
    throw new CliError('compare: give at least one run file');
  }
  const base = first.run;
  const ids = base.items.map((i) => i.id).join('\n');
  const labels = base.labels.join('\n');
  const merged: RunResult = {
    ...base,
    items: base.items,
    judges: [],
    judgments: [],
    samples: Math.max(...runs.map((r) => r.run.samples)),
  };
  const names = new Set<string>();
  for (const { path, run } of runs) {
    if (run.items.map((i) => i.id).join('\n') !== ids) {
      throw new CliError(`compare: '${path}' covers different items from '${first.path}'`);
    }
    if (run.labels.join('\n') !== labels) {
      throw new CliError(`compare: '${path}' uses a different label set from '${first.path}'`);
    }
    if (run.labelType !== base.labelType) {
      throw new CliError(`compare: '${path}' has a different labelType from '${first.path}'`);
    }
    for (const judge of run.judges) {
      let name = judge.name;
      if (names.has(name)) {
        name = `${judge.name} (${basename(path, '.json')})`;
      }
      names.add(name);
      merged.judges.push({ ...judge, name });
      for (const j of run.judgments) {
        if (j.judge === judge.name) {
          merged.judgments.push({ ...j, judge: name });
        }
      }
    }
  }
  return merged;
}

export async function compare(
  argv: string[],
  commandEnvironment: CommandEnvironment,
): Promise<number> {
  const { positionals, flags } = parseArgs(argv, FLAGS);
  if (positionals.length === 0) {
    throw new CliError('compare: give one or more run.json files');
  }
  const runs = [];
  for (const path of positionals) {
    runs.push({ path, run: await readRun(path) });
  }
  const merged = mergeRuns(runs);
  const rep = buildReport(merged, flags);
  await emitReport(rep, flags, commandEnvironment, { title: positionals.join(' vs ') });
  return 0;
}
