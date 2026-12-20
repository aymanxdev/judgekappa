import { realpathSync } from 'node:fs';
import { relative } from 'node:path';
import type { RunProgress, RunResult } from '@judgekappa/core';
import {
  ConfigError,
  type JudgeConfig,
  apiKeyVariableForJudge,
  fileCache,
  hostForJudge,
  isOfficialApiKeyName,
  loadConfig,
  loadItems,
  noCache,
  problemWithJudgeKeySetup,
  redact,
  rememberSecretForRedaction,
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
  'allow-key': {
    type: 'list',
    value: '<NAME@host>',
    description:
      'send this key to this host without asking (repeatable; needed outside a terminal)',
  },
  ...GATE_FLAGS,
  ...REPORT_FLAGS,
};

export const help = `judgekappa run --items <path> --judges <path> [options]

Send every item to every judge, save the judgments, and print the agreement
report. API keys (ANTHROPIC_API_KEY, OPENAI_API_KEY, or the apiKeyEnv named
in judges.yaml) come from the environment, or from the nearest .env file in
this folder or a parent folder up to the repository root. Only those key
variables, and only names ending in _API_KEY, are read from the file. A key
already set in the environment wins over it.

ANTHROPIC_API_KEY and OPENAI_API_KEY only ever go to Anthropic and OpenAI.
Any other key is only sent once you approve it: answer y when asked, or pass
--allow-key NAME@host (needed in CI, where nobody can answer).

Options
${formatFlags(FLAGS)}`;

export async function run(argv: string[], commandEnvironment: CommandEnvironment): Promise<number> {
  const keysLoadedFromEnvFile: string[] = [];
  try {
    return await runWithKeysFromEnvFile(argv, commandEnvironment, keysLoadedFromEnvFile);
  } finally {
    // Keys read from .env only live for this run, so nothing started later inherits them.
    for (const loadedKeyName of keysLoadedFromEnvFile) {
      Reflect.deleteProperty(process.env, loadedKeyName);
    }
  }
}

async function runWithKeysFromEnvFile(
  argv: string[],
  commandEnvironment: CommandEnvironment,
  keysLoadedFromEnvFile: string[],
): Promise<number> {
  const { flags } = parseArgs(argv, FLAGS);
  if (typeof flags.items !== 'string') {
    throw new CliError('run: --items <path> is required');
  }
  if (typeof flags.judges !== 'string') {
    throw new CliError('run: --judges <path> is required');
  }

  const config = await loadConfig(flags.judges);
  for (const judge of config.judges) {
    const keySetupProblem = problemWithJudgeKeySetup(judge);
    if (keySetupProblem) {
      throw new ConfigError(`judge '${judge.name}': ${keySetupProblem}`);
    }
  }
  const apiKeyNames = [
    ...new Set(
      config.judges
        .map(apiKeyVariableForJudge)
        .filter((name): name is string => name !== undefined),
    ),
  ];
  const nearestEnvFile = findNearestEnvFile(commandEnvironment.workingFolder);
  if (nearestEnvFile && apiKeyNames.length > 0) {
    // The search returns a real path, so compare it with the real working folder.
    const envFileForDisplay = relative(
      realpathSync(commandEnvironment.workingFolder),
      nearestEnvFile,
    );
    try {
      const filledInNames = loadApiKeysFromEnvFile(nearestEnvFile, apiKeyNames, process.env);
      for (const filledInName of filledInNames) {
        rememberSecretForRedaction(process.env[filledInName] ?? '');
        keysLoadedFromEnvFile.push(filledInName);
      }
      if (filledInNames.length > 0) {
        commandEnvironment.printMessage(
          `env   read ${filledInNames.join(', ')} from ${envFileForDisplay}\n`,
        );
      }
    } catch (readError) {
      // An unreadable .env should not stop a run whose keys may already be exported.
      const reason = redact(readError instanceof Error ? readError.message : String(readError));
      commandEnvironment.printMessage(`warn  could not read ${envFileForDisplay}: ${reason}\n`);
    }
  }
  const approvedKeyDestinations = await confirmWhereKeysGo(
    config.judges,
    flags['allow-key'],
    commandEnvironment,
  );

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

  let result: RunResult;
  try {
    result = await runJudges({
      items,
      judges: config.judges,
      labels: config.labels,
      labelType: config.labelType,
      samples,
      concurrency: typeof flags.concurrency === 'number' ? flags.concurrency : 4,
      timeoutMs: typeof flags.timeout === 'number' ? flags.timeout : 60_000,
      cache,
      approvedKeyDestinations,
      onProgress: progress,
      onWarning: (m) =>
        commandEnvironment.printMessage(
          `${commandEnvironment.isInteractiveTerminal ? '\n' : ''}warn  ${m}\n`,
        ),
    });
  } finally {
    // End the progress line so a message after it starts on its own line.
    if (commandEnvironment.isInteractiveTerminal && lastLine) {
      commandEnvironment.printMessage('\n');
    }
  }

  const outPath = typeof flags.out === 'string' ? flags.out : 'out/run.json';
  await writeText(outPath, `${JSON.stringify(result, null, 2)}\n`);
  commandEnvironment.printMessage(`ok    saved run to ${outPath}\n\n`);

  const report = buildReport(result, flags);
  const gate = flags.gate || gateFromFlags(flags) ? gateFromFlags(flags, config.gate) : undefined;
  const { gatePassed } = await emitReport(report, flags, commandEnvironment, { gate });
  return gatePassed ? 0 : 1;
}

/**
 * Shows which key goes to which host before anything is sent. ANTHROPIC_API_KEY
 * and OPENAI_API_KEY can only reach their own provider, so they go without
 * asking. Any other key that is set is only sent with your approval: a yes in
 * the terminal, or --allow-key NAME@host when there is no terminal (CI). The
 * approval names the host, so a changed judges.yaml cannot redirect a key.
 */
async function confirmWhereKeysGo(
  judges: ReadonlyArray<JudgeConfig>,
  allowKeyFlag: unknown,
  commandEnvironment: CommandEnvironment,
): Promise<string[]> {
  const approvedDestinations: string[] = [];
  const approvedFromFlags = new Set(
    (Array.isArray(allowKeyFlag) ? allowKeyFlag : []).map((approval) => String(approval).trim()),
  );
  const keyDestinations = new Map<string, { keyName: string; host: string }>();
  for (const judge of judges) {
    const keyName = apiKeyVariableForJudge(judge);
    const host = hostForJudge(judge);
    if (keyName && host) {
      keyDestinations.set(`${keyName}@${host}`, { keyName, host });
    }
  }
  for (const [approvalText, { keyName, host }] of keyDestinations) {
    commandEnvironment.printMessage(`key   ${keyName} goes to ${host}\n`);
    const keyIsSet = (process.env[keyName] ?? '').trim() !== '';
    const needsApproval =
      keyIsSet && !isOfficialApiKeyName(keyName) && !approvedFromFlags.has(approvalText);
    if (!needsApproval) {
      approvedDestinations.push(approvalText);
      continue;
    }
    const approvedInTerminal = commandEnvironment.askYesOrNo
      ? await commandEnvironment.askYesOrNo(`      send ${keyName} to ${host}? [y/N] `)
      : false;
    if (!approvedInTerminal) {
      throw new CliError(
        `not sending ${keyName} to ${host}. Approve it when asked in a terminal, or pass --allow-key ${approvalText}`,
        2,
      );
    }
    approvedDestinations.push(approvalText);
  }
  return approvedDestinations;
}
