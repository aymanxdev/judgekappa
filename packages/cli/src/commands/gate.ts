import { evaluateGate, loadConfig } from '@judgekappa/core';
import { shouldColour } from '../ansi.js';
import { type FlagSpecs, formatFlags, parseArgs } from '../args.js';
import { CliError, readRun } from '../io.js';
import { type CommandEnvironment, GATE_FLAGS, buildReport, gateFromFlags } from './shared.js';

const SHORT_NAME_FOR_GATE_CHECK: Partial<Record<string, string>> = {
  perCategory: 'kappa',
  maxLenient: 'lenient',
};

const FLAGS: FlagSpecs = {
  judges: {
    type: 'string',
    alias: 'j',
    value: '<path>',
    description: 'judges.yaml with a gate section',
  },
  ...GATE_FLAGS,
  seed: { type: 'number', value: '<n>', description: 'bootstrap seed', default: 7 },
  color: { type: 'boolean', description: 'force colour on or off' },
};

export const help = `judgekappa gate <run.json> [--judges judges.yaml] [--kappa 0.6 ...]

Exit 1 when any floor is breached, printing only the rows that broke. Floors
come from the gate section of judges.yaml, and flags override them.

Options
${formatFlags(FLAGS)}`;

export async function gate(
  argv: string[],
  commandEnvironment: CommandEnvironment,
): Promise<number> {
  const { positionals, flags } = parseArgs(argv, FLAGS);
  const path = positionals[0];
  if (!path) {
    throw new CliError('gate: give the path to a run.json');
  }
  const run = await readRun(path);
  let base = undefined;
  if (typeof flags.judges === 'string') {
    base = (await loadConfig(flags.judges)).gate;
  }
  const cfg = gateFromFlags(flags, base);
  if (!cfg) {
    throw new CliError(
      'gate: no floors given. Use --kappa, --alpha, --per-category, --max-lenient or a judges.yaml with a gate section.',
    );
  }
  const report = buildReport({ ...run }, { ...flags, bootstrap: 0 });
  const result = evaluateGate(report, cfg);
  const colour =
    typeof flags.color === 'boolean'
      ? flags.color
      : shouldColour(
          commandEnvironment.environmentVariables,
          commandEnvironment.isInteractiveTerminal,
        );
  const red = (s: string) => (colour ? `[31m${s}[0m` : s);
  const green = (s: string) => (colour ? `[32m${s}[0m` : s);
  const dim = (s: string) => (colour ? `[90m${s}[0m` : s);
  const fmt = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : 'n/a');

  for (const f of result.failures) {
    const what = f.check === 'perCategory' ? `${f.category ?? ''}`.padEnd(14) : ''.padEnd(14);
    const metric = SHORT_NAME_FOR_GATE_CHECK[f.check] ?? f.check;
    const delta = Number.isFinite(f.value) ? (f.value - f.floor).toFixed(2) : 'n/a';
    commandEnvironment.printOutput(
      `${red('FAIL')}  ${f.judge.slice(0, 26).padEnd(27)} ${what} ${metric.padEnd(8)} ${fmt(f.value)}  floor ${fmt(f.floor)}   ${dim(delta.startsWith('-') ? delta : `+${delta}`)}\n`,
    );
  }
  const passed = result.checks - result.failures.length;
  if (result.failures.length === 0) {
    commandEnvironment.printOutput(
      `${green('PASS')}  ${result.checks} checks · ${report.judges.length} judges\n`,
    );
    return 0;
  }
  commandEnvironment.printOutput(`${green('PASS')}  ${passed} other checks\n${dim('exit 1')}\n`);
  return 1;
}
