// Runs the built judgekappa CLI and saves its real demo output for the site,
// so every number, terminal line and the version shown on the site come from
// the current package instead of being typed in by hand.
//   node scripts/write-demo-data.mjs   (needs `pnpm build` at the repo root first)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const siteFolder = join(dirname(fileURLToPath(import.meta.url)), '..');
const repositoryFolder = join(siteFolder, '..', '..');
const cliEntryPoint = join(repositoryFolder, 'packages', 'cli', 'dist', 'cli.js');
const cliPackageJson = join(repositoryFolder, 'packages', 'cli', 'package.json');
const outputFile = join(siteFolder, 'src', 'generated', 'demo.json');

// Chosen so the CI gate example on the docs page shows a short, realistic failure.
const GATE_FLOORS = { kappa: 0.6, alpha: 0.6, perCategory: 0.55, maxLenient: 0.1 };
const DISAGREEMENTS_IN_TERMINAL = 3;

if (!existsSync(cliEntryPoint)) {
  throw new Error(`${cliEntryPoint} is missing. Run "pnpm build" at the repository root first.`);
}

const environmentWithColour = { ...process.env, FORCE_COLOR: '1' };
environmentWithColour.NO_COLOR = undefined;

function runCli(cliArguments, { colour = false, failureIsExpected = false } = {}) {
  const options = {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: colour ? environmentWithColour : { ...process.env, NO_COLOR: '1' },
  };
  try {
    return execFileSync(process.execPath, [cliEntryPoint, ...cliArguments], options);
  } catch (error) {
    if (failureIsExpected && typeof error.stdout === 'string') {
      return error.stdout;
    }
    throw error;
  }
}

const COLOUR_CODE_TO_TONE = {
  1: 'bright',
  '1;37': 'bright',
  90: 'dim',
  35: 'accent',
  32: 'good',
  33: 'warn',
  31: 'bad',
};
const BOX_DRAWING_ONLY = /^[─┼│\s]+$/;
// biome-ignore lint/suspicious/noControlCharactersInRegex: matching terminal colour codes on purpose
const COLOUR_CODE = /\u001b\[([0-9;]*)m/;

/** Turns one line of coloured terminal output into text segments with a tone each. */
function splitLineIntoToneSegments(lineWithColourCodes) {
  const parts = lineWithColourCodes.split(COLOUR_CODE);
  const segments = [];
  let currentTone = 'plain';
  parts.forEach((part, index) => {
    const isColourCode = index % 2 === 1;
    if (isColourCode) {
      currentTone = COLOUR_CODE_TO_TONE[part] ?? 'plain';
      return;
    }
    if (part === '') {
      return;
    }
    const tone = currentTone === 'dim' && BOX_DRAWING_ONLY.test(part) ? 'rule' : currentTone;
    segments.push({ text: part, tone });
  });
  return segments;
}

function splitOutputIntoLines(terminalOutput) {
  return terminalOutput.replace(/\n+$/, '').split('\n').map(splitLineIntoToneSegments);
}

const workingFolder = mkdtempSync(join(tmpdir(), 'judgekappa-site-'));
try {
  const runFile = join(workingFolder, 'run.json');
  const reportFile = join(workingFolder, 'report.json');
  runCli(['demo', '--out', runFile]);
  runCli(['report', runFile, '--json', reportFile]);
  const fullReportOutput = runCli(
    ['report', runFile, '--disagreements', String(DISAGREEMENTS_IN_TERMINAL)],
    { colour: true },
  );
  const gateOutput = runCli(
    [
      'gate',
      runFile,
      '--kappa',
      String(GATE_FLOORS.kappa),
      '--alpha',
      String(GATE_FLOORS.alpha),
      '--per-category',
      String(GATE_FLOORS.perCategory),
      '--max-lenient',
      String(GATE_FLOORS.maxLenient),
    ],
    { colour: true, failureIsExpected: true },
  );

  const report = JSON.parse(readFileSync(reportFile, 'utf8'));
  const cliVersion = JSON.parse(readFileSync(cliPackageJson, 'utf8')).version;
  const siteData = {
    cliVersion,
    report,
    gateFloors: GATE_FLOORS,
    terminal: {
      fullReport: splitOutputIntoLines(fullReportOutput),
      gate: splitOutputIntoLines(gateOutput),
    },
  };
  mkdirSync(dirname(outputFile), { recursive: true });
  writeFileSync(outputFile, `${JSON.stringify(siteData, null, 2)}\n`);
  process.stdout.write(`wrote ${outputFile} for judgekappa ${cliVersion}\n`);
} finally {
  rmSync(workingFolder, { recursive: true, force: true });
}
