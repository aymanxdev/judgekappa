import { sampleRun } from '@judgekappa/core';
import { type FlagSpecs, formatFlags, parseArgs } from '../args.js';
import { writeText } from '../io.js';
import { type CommandEnvironment, REPORT_FLAGS, buildReport, emitReport } from './shared.js';

const FLAGS: FlagSpecs = {
  items: { type: 'number', value: '<n>', description: 'synthetic items to generate', default: 480 },
  raters: { type: 'number', value: '<n>', description: 'human raters per item', default: 2 },
  out: { type: 'string', value: '<path>', description: 'also save the synthetic run as JSON' },
  ...REPORT_FLAGS,
};

export const help = `judgekappa demo [options]

Print a full report over synthetic data. No API keys, no network. Useful for
seeing what the output looks like and for trying --html and --json.

Options
${formatFlags(FLAGS)}`;

export async function demo(
  argv: string[],
  commandEnvironment: CommandEnvironment,
): Promise<number> {
  const { flags } = parseArgs(argv, FLAGS);
  const run = sampleRun({
    items: Math.max(12, Math.min(5000, Number(flags.items) || 480)),
    raters: Math.max(1, Math.min(6, Number(flags.raters) || 2)),
  });
  if (typeof flags.out === 'string') {
    const path = await writeText(flags.out, `${JSON.stringify(run, null, 2)}\n`);
    commandEnvironment.printMessage(`ok    saved synthetic run to ${path}\n`);
  }
  const report = buildReport(run, flags);
  await emitReport(report, flags, commandEnvironment, {
    title: 'judgekappa demo (synthetic data)',
  });
  return 0;
}
