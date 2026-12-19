/**
 * Minimal ANSI colour helpers. Colour is decoration only: every report is
 * fully readable with NO_COLOR=1 or when piped to a file.
 */
export interface Palette {
  bold: (s: string) => string;
  dim: (s: string) => string;
  accent: (s: string) => string;
  good: (s: string) => string;
  warn: (s: string) => string;
  bad: (s: string) => string;
  rule: (s: string) => string;
  bright: (s: string) => string;
}

const wrap = (open: string) => (s: string) => `[${open}m${s}[0m`;
const identity = (s: string) => s;

export const colourPalette: Palette = {
  bold: wrap('1'),
  dim: wrap('90'),
  accent: wrap('35'),
  good: wrap('32'),
  warn: wrap('33'),
  bad: wrap('31'),
  rule: wrap('90'),
  bright: wrap('1;37'),
};

export const plainPalette: Palette = {
  bold: identity,
  dim: identity,
  accent: identity,
  good: identity,
  warn: identity,
  bad: identity,
  rule: identity,
  bright: identity,
};

/** Decide whether to colour, honouring NO_COLOR, FORCE_COLOR and whether stdout is a TTY. */
export function shouldColour(
  env: NodeJS.ProcessEnv = process.env,
  isTTY = process.stdout.isTTY,
): boolean {
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '') {
    return false;
  }
  if (env.FORCE_COLOR !== undefined && env.FORCE_COLOR !== '0' && env.FORCE_COLOR !== '') {
    return true;
  }
  if (env.TERM === 'dumb') {
    return false;
  }
  return Boolean(isTTY);
}

/** Visible width of a string with ANSI sequences removed. */
export function visibleLength(s: string): number {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: matching escape sequences on purpose
  return s.replace(/\[[0-9;]*m/g, '').length;
}
