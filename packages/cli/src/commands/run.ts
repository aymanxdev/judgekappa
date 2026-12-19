import { relative, resolve } from 'node:path';
import type { RunProgress } from '@judgekappa/core';
import {
  apiKeyVariableForJudge,
  fileCache,
  loadConfig,
  loadItems,
  noCache,
  runJudges,
} from '@judgekappa/core';
import { type FlagSpecs, formatFlags, parseArgs } from '../args.js';
import { findNearestEnvFile, loadApiKeysFromEnvFile } from '../env-file.js';
import { CliError, writeText } from '../io.js';
import {
  type CommandEnvironment,
  GATE_FLAGS,
  REPORT_FLAGS,
  buildReport,
  emitReport,
  gateFromFlags,
} from './shared.js';

const FLAGS: FlagSpecs = {
  items: {
    type: 'string',
    alias: 'i',
    value: '<path>',
    description: 'CSV or JSONL of labelled items',
  },
  judges: { type: 'string', alias: 'j', value: '<path>', description: 'judges.yaml' },
  out: {
    type: 'string',
    alias: 'o',
    value: '<path>',
    description: 'where to save the run (judgments and raw responses)',
    default: 'out/run.json',
  },
  samples: {
    type: 'number',
    value: '<n>',
    description: 'completions per item per judge; the majority label wins',
    default: 1,
  },
  concurrency: { type: 'number', value: '<n>', description: 'parallel requests', default: 4 },
  cache: {
    type: 'boolean',
    description: 'reuse cached completions (--no-cache to disable)',
    default: true,
  },
  'cache-dir': {
    type: 'string',
    value: '<dir>',
    description: 'cache location',
    default: '.judgekappa/cache',
  },
  timeout: { type: 'number', value: '<ms>', description: 'per request timeout', default: 60000 },
  limit: { type: 'number', value: '<n>', description: 'only run the first n items (smoke test)' },
  gate: {
    type: 'boolean',
    description: 'apply the gate section of judges.yaml and exit 1 on failure',
  },
  ...GATE_FLAGS,
  ...REPORT_FLAGS,
};

export const help = `judgekappa run --items <path> --judges <path> [options]

Send every item to every judge, save the judgments, and print the agreement
report. API keys (ANTHROPIC_API_KEY, OPENAI_API_KEY, or the apiKeyEnv named
in judges.yaml) come from the environment, or from the nearest .env file in
this folder or a parent folder up to the repository root. Only those key
variables are read from the file, and a key already set in the environment
wins over it.

Options
${formatFlags(FLAGS)}`;

export async function run(argv: string[], commandEnvironment: CommandEnvironment): Promise<number> {
  const { flags } = parseArgs(argv, FLAGS);
  if (typeof flags.items !== 'string') {
    throw new CliError('run: --items <path> is required');
  }
  if (typeof flags.judges !== 'string') {
    throw new CliError('run: --judges <path> is required');
  }

  const config = await loadConfig(flags.judges);
  const apiKeyNames = [
    ...new Set(
      config.judges
        .map(apiKeyVariableForJudge)
        .filter((name): name is string => name !== undefined),
    ),
  ];
  const nearestEnvFile = findNearestEnvFile(commandEnvironment.workingFolder);
  if (nearestEnvFile && apiKeyNames.length > 0) {
    const filledInNames = loadApiKeysFromEnvFile(nearestEnvFile, apiKeyNames, process.env);
    if (filledInNames.length > 0) {
      commandEnvironment.printMessage(
        `env   read ${filledInNames.join(', ')} from ${relative(commandEnvironment.workingFolder, nearestEnvFile)}\n`,
      );
    }
  }

  const loaded = await loadItems(flags.items, { labels: config.labels });
  let items = loaded.items;
  if (typeof flags.limit === 'number' && flags.limit > 0) {
    items = items.slice(0, flags.limit);
  }

  const cache = flags.cache === false ? noCache : fileCache(String(flags['cache-dir']));
  const samples = typeof flags.samples === 'number' ? flags.samples : 1;
  const total = items.length * config.judges.length * samples;
  commandEnvironment.printMessage(
    `reading ${items.length} labelled items · ${config.labels.length} classes · ${config.judges.length} judge${config.judges.length === 1 ? '' : 's'} · ${samples} sample${samples === 1 ? '' : 's'} · ${total} calls\n`,
  );

  let lastLine = '';
  const progress = (p: RunProgress) => {
    if (!commandEnvironment.isInteractiveTerminal) {
      return;
    }
    const line = `  ${p.done}/${p.total}  cached ${p.cached}  failed ${p.failed}  ${p.judge}`;
    if (line !== lastLine) {
      commandEnvironment.printMessage(`\r${line.padEnd(78)}`);
      lastLine = line;
    }
  };

  const result = await runJudges({
    items,
    judges: config.judges,
    labels: config.labels,
    labelType: config.labelType,
    samples,
    concurrency: typeof flags.concurrency === 'number' ? flags.concurrency : 4,
    timeoutMs: typeof flags.timeout === 'number' ? flags.timeout : 60_000,
    cache,
    onProgress: progress,
    onWarning: (m) =>
      commandEnvironment.printMessage(
        `${commandEnvironment.isInteractiveTerminal ? '\n' : ''}warn  ${m}\n`,
      ),
  });
  if (commandEnvironment.isInteractiveTerminal && lastLine) {
    commandEnvironment.printMessage('\n');
  }

  const outPath = typeof flags.out === 'string' ? flags.out : 'out/run.json';
  await writeText(outPath, `${JSON.stringify(result, null, 2)}\n`);
  commandEnvironment.printMessage(`ok    saved run to ${resolve(outPath)}\n\n`);

  const report = buildReport(result, flags);
  const gate = flags.gate || gateFromFlags(flags) ? gateFromFlags(flags, config.gate) : undefined;
  const { gatePassed } = await emitReport(report, flags, commandEnvironment, { gate });
  return gatePassed ? 0 : 1;
}
