import { loadConfig } from '@judgekappa/core';
import { type FlagSpecs, formatFlags, parseArgs } from '../args.js';
import { CliError, readRun } from '../io.js';
import {
  type CommandEnvironment,
  GATE_FLAGS,
  REPORT_FLAGS,
  buildReport,
  emitReport,
  gateFromFlags,
} from './shared.js';

const FLAGS: FlagSpecs = {
  judges: {
    type: 'string',
    alias: 'j',
    value: '<path>',
    description: 'judges.yaml, only needed to read its gate section',
  },
  gate: { type: 'boolean', description: 'apply the gate and exit 1 on failure' },
  ...GATE_FLAGS,
  ...REPORT_FLAGS,
};

export const help = `judgekappa report <run.json> [options]

Recompute the agreement report from a saved run. No API calls are made.

Options
${formatFlags(FLAGS)}`;

export async function report(
  argv: string[],
  commandEnvironment: CommandEnvironment,
): Promise<number> {
  const { positionals, flags } = parseArgs(argv, FLAGS);
  const path = positionals[0];
  if (!path) {
    throw new CliError('report: give the path to a run.json (see judgekappa run)');
  }
  const run = await readRun(path);
  const rep = buildReport(run, flags);
  let base = undefined;
  if (typeof flags.judges === 'string') {
    base = (await loadConfig(flags.judges)).gate;
  }
  const gate = flags.gate || gateFromFlags(flags) ? gateFromFlags(flags, base) : undefined;
  const { gatePassed } = await emitReport(rep, flags, commandEnvironment, { gate, title: path });
  return gatePassed ? 0 : 1;
}
