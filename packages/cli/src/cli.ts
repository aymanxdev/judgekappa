#!/usr/bin/env node
import { createInterface } from 'node:readline/promises';
import {
  ConfigError,
  ItemsError,
  ProviderError,
  problemWithNodeVersion,
  redact,
} from '@judgekappa/core';
import { ArgsError } from './args.js';
import * as compare from './commands/compare.js';
import * as demo from './commands/demo.js';
import * as gate from './commands/gate.js';
import * as init from './commands/init.js';
import * as report from './commands/report.js';
import * as run from './commands/run.js';
import type { CommandEnvironment } from './commands/shared.js';
import { CliError } from './io.js';
import { version } from './version.js';

const COMMANDS = {
  run: { help: run.help, exec: run.run, summary: 'send items to judges and report agreement' },
  report: {
    help: report.help,
    exec: report.report,
    summary: 'recompute a report from a saved run',
  },
  compare: {
    help: compare.help,
    exec: compare.compare,
    summary: 'put judges from several runs side by side',
  },
  gate: { help: gate.help, exec: gate.gate, summary: 'fail the build when a floor is breached' },
  init: {
    help: init.help,
    exec: init.init,
    summary: 'scaffold an example dataset and judges.yaml',
  },
  demo: {
    help: demo.help,
    exec: demo.demo,
    summary: 'print a report over synthetic data, no keys needed',
  },
} as const;

type CommandName = keyof typeof COMMANDS;

export function usage(): string {
  const width = Math.max(...Object.keys(COMMANDS).map((k) => k.length));
  const lines = Object.entries(COMMANDS).map(([k, v]) => `  ${k.padEnd(width)}  ${v.summary}`);
  return `judgekappa ${version()}
Measure whether your LLM judge agrees with your human labels.

Usage
  judgekappa <command> [options]

Commands
${lines.join('\n')}

Run judgekappa <command> --help for options.
Docs: https://github.com/aymanxdev/judgekappa
`;
}

/** Dispatch and map errors to exit codes. Exported so tests can drive it. */
export async function main(
  argv: string[],
  commandEnvironment: CommandEnvironment,
): Promise<number> {
  const nodeVersionProblem = problemWithNodeVersion(process.versions.node);
  if (nodeVersionProblem) {
    commandEnvironment.printMessage(`error: ${nodeVersionProblem}\n`);
    return 1;
  }
  const [first, ...rest] = argv;
  if (!first || first === '--help' || first === '-h' || first === 'help') {
    commandEnvironment.printOutput(usage());
    return 0;
  }
  if (first === '--version' || first === '-v' || first === 'version') {
    commandEnvironment.printOutput(`${version()}\n`);
    return 0;
  }
  if (!(first in COMMANDS)) {
    commandEnvironment.printMessage(`unknown command '${first}'\n\n${usage()}`);
    return 2;
  }
  const command = COMMANDS[first as CommandName];
  if (rest.includes('--help') || rest.includes('-h')) {
    commandEnvironment.printOutput(`${command.help}\n`);
    return 0;
  }
  try {
    return await command.exec(rest, commandEnvironment);
  } catch (err) {
    if (err instanceof ArgsError) {
      commandEnvironment.printMessage(`error: ${err.message}\n\n${command.help}\n`);
      return 2;
    }
    if (err instanceof CliError) {
      commandEnvironment.printMessage(`error: ${redact(err.message)}\n`);
      return err.exitCode;
    }
    if (err instanceof ConfigError || err instanceof ItemsError || err instanceof ProviderError) {
      commandEnvironment.printMessage(`error: ${redact(err.message)}\n`);
      return 2;
    }
    const message = err instanceof Error ? err.message : String(err);
    commandEnvironment.printMessage(`error: ${redact(message)}\n`);
    if (
      commandEnvironment.environmentVariables.JUDGEKAPPA_DEBUG &&
      err instanceof Error &&
      err.stack
    ) {
      commandEnvironment.printMessage(`${redact(err.stack)}\n`);
    }
    return 1;
  }
}

async function askYesOrNoInTerminal(question: string): Promise<boolean> {
  const terminal = createInterface({ input: process.stdin, output: process.stderr });
  try {
    const answer = await terminal.question(question);
    return /^y(es)?$/i.test(answer.trim());
  } finally {
    terminal.close();
  }
}

const isEntry = process.argv[1] && /[\\/]cli\.(js|ts)$/.test(process.argv[1]);
if (isEntry) {
  const commandEnvironment: CommandEnvironment = {
    printOutput: (text) => process.stdout.write(text),
    printMessage: (text) => process.stderr.write(text),
    environmentVariables: process.env,
    isInteractiveTerminal: Boolean(process.stderr.isTTY),
    workingFolder: process.cwd(),
    ...(process.stdin.isTTY && process.stderr.isTTY ? { askYesOrNo: askYesOrNoInTerminal } : {}),
  };
  main(process.argv.slice(2), commandEnvironment).then(
    (code) => {
      process.exitCode = code;
    },
    (err) => {
      process.stderr.write(`error: ${redact(err instanceof Error ? err.message : String(err))}\n`);
      process.exitCode = 1;
    },
  );
}
