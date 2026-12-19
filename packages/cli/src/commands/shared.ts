import type { GateConfig, Report } from '@judgekappa/core';
import { computeReport, evaluateGate } from '@judgekappa/core';
import type { RunResult } from '@judgekappa/core';
import { renderHtml } from '@judgekappa/report';
import { shouldColour } from '../ansi.js';
import type { FlagSpecs, Parsed } from '../args.js';
import { disagreementsCsv, matrixCsv, reportCsv, writeText } from '../io.js';
import { renderTerminal } from '../terminal.js';
import { version } from '../version.js';

/** Everything a command reads from or writes to the outside world, so tests can pass in fakes. */
export interface CommandEnvironment {
  /** The report itself, which can be piped to a file. */
  printOutput: (text: string) => void;
  /** Progress, warnings and errors, kept apart from the report. */
  printMessage: (text: string) => void;
  /** Used for colour and debug settings. API keys are always read from process.env. */
  environmentVariables: NodeJS.ProcessEnv;
  /** False when output is piped or in CI, which turns off colour and the live progress line. */
  isInteractiveTerminal: boolean;
  /** The folder the command runs from; the .env search starts here. */
  workingFolder: string;
  /** Asks a yes or no question; only present when a person is at a terminal. */
  askYesOrNo?: (question: string) => Promise<boolean>;
}

/** Flags shared by every command that prints a report. */
export const REPORT_FLAGS: FlagSpecs = {
  html: { type: 'string', value: '<path>', description: 'write a self contained HTML report' },
  json: { type: 'string', value: '<path>', description: 'write the full report as JSON' },
  csv: {
    type: 'string',
    value: '<dir>',
    description: 'write agreement.csv, matrix.csv and disagreements.csv into a directory',
  },
  judge: {
    type: 'string',
    value: '<name>',
    description: 'judge to focus the matrix and disagreements on (default: best kappa)',
  },
  disagreements: {
    type: 'number',
    value: '<n>',
    description: 'disagreements to print in the terminal',
    default: 4,
  },
  format: {
    type: 'string',
    value: 'table|json',
    description: 'terminal output format',
    default: 'table',
  },
  seed: { type: 'number', value: '<n>', description: 'bootstrap seed', default: 7 },
  bootstrap: {
    type: 'number',
    value: '<n>',
    description: 'bootstrap iterations for confidence intervals',
    default: 1000,
  },
  color: { type: 'boolean', description: 'force colour on or off (also NO_COLOR, FORCE_COLOR)' },
};

export const GATE_FLAGS: FlagSpecs = {
  kappa: { type: 'number', value: '<floor>', description: 'minimum kappa for every judge' },
  alpha: { type: 'number', value: '<floor>', description: 'minimum alpha for every judge' },
  'per-category': {
    type: 'number',
    value: '<floor>',
    description: 'minimum kappa in every category',
  },
  'max-lenient': {
    type: 'number',
    value: '<share>',
    description: 'maximum share of items where the judge was more lenient than the human',
  },
};

export function gateFromFlags(flags: Parsed['flags'], base?: GateConfig): GateConfig | undefined {
  const gate: GateConfig = { ...(base ?? {}) };
  if (typeof flags.kappa === 'number') {
    gate.kappa = flags.kappa;
  }
  if (typeof flags.alpha === 'number') {
    gate.alpha = flags.alpha;
  }
  if (typeof flags['per-category'] === 'number') {
    gate.perCategory = flags['per-category'];
  }
  if (typeof flags['max-lenient'] === 'number') {
    gate.maxLenient = flags['max-lenient'];
  }
  return Object.keys(gate).length > 0 ? gate : undefined;
}

export function buildReport(run: RunResult, flags: Parsed['flags']): Report {
  return computeReport(run, {
    bootstrapIterations: clampInt(flags.bootstrap, 0, 100_000, 1000),
    seed: clampInt(flags.seed, 0, 2 ** 31 - 1, 7),
  });
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(v)));
}

/**
 * Print the terminal report and write whichever files were asked for.
 * Returns the gate result so callers can pick the exit code.
 */
export async function emitReport(
  report: Report,
  flags: Parsed['flags'],
  commandEnvironment: CommandEnvironment,
  options: { gate?: GateConfig | undefined; title?: string } = {},
): Promise<{ gatePassed: boolean }> {
  const written: string[] = [];
  const gate = options.gate ? evaluateGate(report, options.gate) : null;

  if (typeof flags.html === 'string') {
    written.push(await writeText(flags.html, renderHtml(report, { title: options.title, gate })));
  }
  if (typeof flags.json === 'string') {
    written.push(await writeText(flags.json, `${JSON.stringify({ ...report, gate }, null, 2)}\n`));
  }
  if (typeof flags.csv === 'string') {
    const dir = flags.csv;
    written.push(await writeText(`${dir}/agreement.csv`, reportCsv(report)));
    written.push(await writeText(`${dir}/matrix.csv`, matrixCsv(report)));
    written.push(await writeText(`${dir}/disagreements.csv`, disagreementsCsv(report)));
  }

  if (flags.format === 'json') {
    commandEnvironment.printOutput(`${JSON.stringify({ ...report, gate }, null, 2)}\n`);
  } else {
    const colour =
      typeof flags.color === 'boolean'
        ? flags.color
        : shouldColour(
            commandEnvironment.environmentVariables,
            commandEnvironment.isInteractiveTerminal,
          );
    const footer = written.length > 0 ? [`ok    wrote ${written.join('  ')}`] : [];
    commandEnvironment.printOutput(
      renderTerminal(report, {
        colour,
        version: version(),
        disagreements: typeof flags.disagreements === 'number' ? flags.disagreements : 4,
        gate,
        footer,
        ...(typeof flags.judge === 'string' ? { focus: flags.judge } : {}),
      }),
    );
  }
  return { gatePassed: gate ? gate.passed : true };
}
