/**
 * A very small argument parser. No dependencies, no surprises: `--flag value`,
 * `--flag=value`, `--no-flag`, repeated flags collect into arrays, and `--`
 * ends option parsing.
 */
export interface FlagSpec {
  /** 'string' | 'number' | 'boolean' | 'list' */
  type: 'string' | 'number' | 'boolean' | 'list';
  alias?: string;
  description: string;
  default?: string | number | boolean | string[];
  /** Placeholder for help output, e.g. "<path>". */
  value?: string;
}

export type FlagSpecs = Record<string, FlagSpec>;

export interface Parsed {
  positionals: string[];
  flags: Record<string, string | number | boolean | string[] | undefined>;
}

export class ArgsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArgsError';
  }
}

export function parseArgs(argv: string[], specs: FlagSpecs): Parsed {
  const flags: Parsed['flags'] = {};
  const positionals: string[] = [];
  const byAlias = new Map<string, string>();
  for (const [name, spec] of Object.entries(specs)) {
    if (spec.alias) {
      byAlias.set(spec.alias, name);
    }
    if (spec.default !== undefined) {
      flags[name] = spec.default;
    }
  }

  let i = 0;
  while (i < argv.length) {
    const arg = argv[i] as string;
    if (arg === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (!arg.startsWith('-') || arg === '-') {
      positionals.push(arg);
      i++;
      continue;
    }
    let name: string;
    let inline: string | undefined;
    if (arg.startsWith('--')) {
      const body = arg.slice(2);
      const eq = body.indexOf('=');
      name = eq === -1 ? body : body.slice(0, eq);
      inline = eq === -1 ? undefined : body.slice(eq + 1);
    } else {
      const short = arg.slice(1);
      const full = byAlias.get(short);
      if (!full) {
        throw new ArgsError(`unknown option -${short}`);
      }
      name = full;
    }
    let negated = false;
    if (!specs[name] && name.startsWith('no-') && specs[name.slice(3)]?.type === 'boolean') {
      name = name.slice(3);
      negated = true;
    }
    const spec = specs[name];
    if (!spec) {
      throw new ArgsError(`unknown option --${name}`);
    }

    if (spec.type === 'boolean') {
      if (inline !== undefined) {
        flags[name] = !['false', '0', 'no'].includes(inline.toLowerCase());
      } else {
        flags[name] = !negated;
      }
      i++;
      continue;
    }
    let value = inline;
    if (value === undefined) {
      value = argv[i + 1];
      if (value === undefined || (value.startsWith('--') && value.length > 2)) {
        throw new ArgsError(`option --${name} needs a value`);
      }
      i++;
    }
    i++;
    if (spec.type === 'number') {
      const n = Number(value);
      if (!Number.isFinite(n)) {
        throw new ArgsError(`option --${name} must be a number`);
      }
      flags[name] = n;
    } else if (spec.type === 'list') {
      const list = Array.isArray(flags[name]) ? (flags[name] as string[]) : [];
      flags[name] = [...list, value];
    } else {
      flags[name] = value;
    }
  }
  return { positionals, flags };
}

export function formatFlags(specs: FlagSpecs): string {
  const rows = Object.entries(specs).map(([name, spec]) => {
    const left = `${spec.alias ? `-${spec.alias}, ` : '    '}--${name}${spec.value ? ` ${spec.value}` : ''}`;
    const def =
      spec.default !== undefined && spec.default !== false && spec.type !== 'boolean'
        ? ` (default ${String(spec.default)})`
        : '';
    return [left, `${spec.description}${def}`] as const;
  });
  const width = Math.max(...rows.map(([l]) => l.length));
  return rows.map(([l, r]) => `  ${l.padEnd(width)}  ${r}`).join('\n');
}
