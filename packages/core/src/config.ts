import { readFile, realpath } from 'node:fs/promises';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { validateExtractRule } from './runner/extract.js';
import { validateTemplate } from './runner/template.js';
import type {
  ExtractRule,
  GateConfig,
  JudgeConfig,
  JudgekappaConfig,
  LabelType,
  ProviderName,
  TypedQuestion,
} from './types.js';

const PROVIDERS: ReadonlySet<string> = new Set([
  'anthropic',
  'openai',
  'openai-compatible',
  'systemone',
  'fake',
]);
const MAX_LABELS = 32;
const MAX_JUDGES = 32;
const MAX_PROMPT_BYTES = 200_000;
// The middle dot is allowed because names like 'haiku-4.5 · rubric' are the documented style.
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 ._:/@+\u00b7-]{0,79}$/;

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

function fail(where: string, msg: string): never {
  throw new ConfigError(`${where}: ${msg}`);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function optionalString(
  obj: Record<string, unknown>,
  key: string,
  where: string,
): string | undefined {
  const v = obj[key];
  if (v === undefined || v === null) {
    return undefined;
  }
  if (typeof v !== 'string') {
    fail(where, `'${key}' must be a string`);
  }
  return v;
}

function optionalNumber(
  obj: Record<string, unknown>,
  key: string,
  where: string,
  min: number,
  max: number,
): number | undefined {
  const v = obj[key];
  if (v === undefined || v === null) {
    return undefined;
  }
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
    fail(where, `'${key}' must be a number between ${min} and ${max}`);
  }
  return v;
}

/** Validate a labels list from any source. */
export function validateLabels(value: unknown, where = 'labels'): string[] {
  if (!Array.isArray(value) || value.length < 2) {
    fail(where, 'must be a list of at least two labels');
  }
  if (value.length > MAX_LABELS) {
    fail(where, `may not have more than ${MAX_LABELS} labels`);
  }
  const labels = value.map((l) => (typeof l === 'number' ? String(l) : l));
  for (const l of labels) {
    if (typeof l !== 'string' || l.trim() === '' || l.length > 40) {
      fail(where, 'every label must be a non-empty string of at most 40 characters');
    }
  }
  const lower = new Set<string>();
  for (const l of labels as string[]) {
    const k = l.toLowerCase();
    if (lower.has(k)) {
      fail(where, `duplicate label '${l}' (labels are case insensitive)`);
    }
    lower.add(k);
  }
  return labels as string[];
}

function parseExtract(value: unknown, where: string): ExtractRule {
  if (value === undefined) {
    return { type: 'label' };
  }
  if (!isRecord(value)) {
    fail(where, "'extract' must be an object");
  }
  const type = value.type;
  let rule: ExtractRule;
  switch (type) {
    case 'regex': {
      rule = { type: 'regex', pattern: String(value.pattern ?? '') };
      const flags = optionalString(value, 'flags', where);
      if (flags !== undefined) {
        rule.flags = flags;
      }
      const group = optionalNumber(value, 'group', where, 0, 20);
      if (group !== undefined) {
        rule.group = group;
      }
      break;
    }
    case 'json': {
      rule = { type: 'json', field: String(value.field ?? '') };
      const c = optionalString(value, 'confidenceField', where);
      if (c !== undefined) {
        rule.confidenceField = c;
      }
      const r = optionalString(value, 'reasonField', where);
      if (r !== undefined) {
        rule.reasonField = r;
      }
      break;
    }
    case 'label':
    case undefined:
      rule = { type: 'label' };
      break;
    default:
      fail(where, `unknown extract type '${String(type)}' (use regex, json or label)`);
  }
  validateExtractRule(rule, where);
  return rule;
}

/** A line such as `DEEPSEEK_API_KEY=...`, which means the file holds keys, not a prompt. */
const FILE_HOLDS_API_KEYS_PATTERN = /^\s*(export\s+)?[A-Z][A-Z0-9_]*_API_KEY\s*=/m;

function isOutsideFolder(folder: string, path: string): boolean {
  const pathFromFolder = relative(folder, path);
  return (
    pathFromFolder === '' ||
    pathFromFolder === '..' ||
    pathFromFolder.startsWith(`..${sep}`) ||
    isAbsolute(pathFromFolder)
  );
}

async function loadPrompt(
  judge: Record<string, unknown>,
  where: string,
  baseDir: string,
): Promise<string> {
  const inline = optionalString(judge, 'prompt', where);
  const file = optionalString(judge, 'promptFile', where);
  if (inline !== undefined && file !== undefined) {
    fail(where, "use either 'prompt' or 'promptFile', not both");
  }
  let text: string;
  if (file !== undefined) {
    const promptPath = isAbsolute(file) ? file : resolve(baseDir, file);
    const configFolder = resolve(baseDir);
    if (isOutsideFolder(configFolder, promptPath)) {
      fail(where, `'promptFile' must live inside ${configFolder}`);
    }
    let realPromptPath: string;
    let realConfigFolder: string;
    try {
      [realPromptPath, realConfigFolder] = await Promise.all([
        realpath(promptPath),
        realpath(configFolder),
      ]);
      text = await readFile(realPromptPath, 'utf8');
    } catch (err) {
      fail(where, `cannot read promptFile '${file}': ${(err as Error).message}`);
    }
    // Checked on the real path too, so a symlink cannot point outside the folder or at a .env.
    if (isOutsideFolder(realConfigFolder, realPromptPath)) {
      fail(where, `'promptFile' must live inside ${configFolder}, and not link outside it`);
    }
    const isEnvFile = [promptPath, realPromptPath].some((candidatePath) =>
      /^\.env(\..*)?$/i.test(basename(candidatePath)),
    );
    if (isEnvFile || FILE_HOLDS_API_KEYS_PATTERN.test(text)) {
      fail(
        where,
        `'promptFile' looks like a secrets file (.env or NAME_API_KEY=...), so it is never sent`,
      );
    }
  } else if (inline !== undefined) {
    text = inline;
  } else {
    fail(where, "needs a 'prompt' (inline) or 'promptFile' (path)");
  }
  if (Buffer.byteLength(text) > MAX_PROMPT_BYTES) {
    fail(where, `prompt is larger than ${MAX_PROMPT_BYTES} bytes`);
  }
  validateTemplate(text, where);
  return text;
}

/** Settings for models that write text. A systemone model does not, so they would do nothing. */
const TEXT_MODEL_SETTINGS = ['extract', 'system', 'temperature', 'maxTokens'];

/** The question a systemone judge answers, with a meaning for every label. */
function parseQuestion(
  judge: Record<string, unknown>,
  where: string,
  labels: string[],
  labelType: LabelType,
): TypedQuestion {
  for (const key of TEXT_MODEL_SETTINGS) {
    if (key in judge) {
      fail(where, `'${key}' has no effect with the systemone provider, so remove it`);
    }
  }
  const instructions = optionalString(judge, 'instructions', where);
  if (!instructions || instructions.trim() === '') {
    fail(where, "the systemone provider needs 'instructions', the question to answer");
  }
  const meanings = judge.criteria ?? {};
  if (!isRecord(meanings)) {
    fail(where, "'criteria' must map each label to what it means");
  }
  const unknown = Object.keys(meanings).filter((key) => !labels.includes(key));
  if (unknown.length > 0) {
    fail(where, `'criteria' has ${unknown.join(', ')}, not in labels: ${labels.join(', ')}`);
  }
  return {
    type: labelType === 'ordinal' ? 'score' : 'choice',
    instructions,
    criteria: labels.map((label) => ({
      label,
      meaning: optionalString(meanings, label, `${where} criteria`) ?? label,
    })),
  };
}

async function parseJudge(
  value: unknown,
  index: number,
  baseDir: string,
  seen: Set<string>,
  labels: string[],
  labelType: LabelType,
): Promise<JudgeConfig> {
  const where = `judges[${index}]`;
  if (!isRecord(value)) {
    fail(where, 'must be an object');
  }
  const name = optionalString(value, 'name', where);
  if (!name || !NAME_RE.test(name)) {
    fail(where, "'name' is required: letters, digits, spaces and . _ : / @ + · -, up to 80 chars");
  }
  if (seen.has(name)) {
    fail(where, `duplicate judge name '${name}'`);
  }
  seen.add(name);
  const w = `judge '${name}'`;

  const provider = optionalString(value, 'provider', w);
  if (!provider || !PROVIDERS.has(provider)) {
    fail(w, `'provider' must be one of ${[...PROVIDERS].join(', ')}`);
  }
  const model = optionalString(value, 'model', w);
  if (!model || model.length > 120) {
    fail(w, "'model' is required");
  }

  const judge: JudgeConfig = {
    name,
    provider: provider as ProviderName,
    model,
    prompt: await loadPrompt(value, w, baseDir),
    extract: parseExtract(value.extract, w),
  };
  if (provider === 'systemone') {
    judge.question = parseQuestion(value, w, labels, labelType);
    judge.extract = { type: 'json', field: 'label', confidenceField: 'confidence' };
  }
  const system = optionalString(value, 'system', w);
  if (system !== undefined) {
    judge.system = system;
  }
  const temperature = optionalNumber(value, 'temperature', w, 0, 2);
  if (temperature !== undefined) {
    judge.temperature = temperature;
  }
  const maxTokens = optionalNumber(value, 'maxTokens', w, 1, 128_000);
  if (maxTokens !== undefined) {
    judge.maxTokens = maxTokens;
  }
  const apiKeyEnv = optionalString(value, 'apiKeyEnv', w);
  if (apiKeyEnv !== undefined) {
    if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(apiKeyEnv)) {
      fail(w, "'apiKeyEnv' must be an environment variable name like MY_PROVIDER_API_KEY");
    }
    judge.apiKeyEnv = apiKeyEnv;
  }
  const baseUrl = optionalString(value, 'baseUrl', w);
  if (baseUrl !== undefined) {
    let parsed: URL;
    try {
      parsed = new URL(baseUrl);
    } catch {
      fail(w, "'baseUrl' is not a valid URL");
    }
    if (parsed.username !== '' || parsed.password !== '') {
      fail(w, "'baseUrl' must not contain a username or password; use apiKeyEnv for the key");
    }
    const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(parsed.hostname);
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && local)) {
      fail(w, "'baseUrl' must use https (http is allowed for localhost only)");
    }
    judge.baseUrl = baseUrl;
  }

  for (const key of ['apiKey', 'api_key', 'key', 'token']) {
    if (key in value) {
      fail(w, `'${key}' is not allowed in config. Keys are read from environment variables only.`);
    }
  }
  return judge;
}

function parseGate(value: unknown): GateConfig | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (!isRecord(value)) {
    fail('gate', 'must be an object');
  }
  const gate: GateConfig = {};
  const kappa = optionalNumber(value, 'kappa', 'gate', -1, 1);
  if (kappa !== undefined) {
    gate.kappa = kappa;
  }
  const alpha = optionalNumber(value, 'alpha', 'gate', -1, 1);
  if (alpha !== undefined) {
    gate.alpha = alpha;
  }
  const perCategory = optionalNumber(value, 'perCategory', 'gate', -1, 1);
  if (perCategory !== undefined) {
    gate.perCategory = perCategory;
  }
  const maxLenient = optionalNumber(value, 'maxLenient', 'gate', 0, 1);
  if (maxLenient !== undefined) {
    gate.maxLenient = maxLenient;
  }
  return gate;
}

/** Parse and validate a judges config object. `baseDir` resolves promptFile paths. */
export async function parseConfig(raw: unknown, baseDir: string): Promise<JudgekappaConfig> {
  if (!isRecord(raw)) {
    throw new ConfigError('config must be a YAML mapping');
  }
  const labels = validateLabels(raw.labels);
  const labelType = (raw.labelType ?? 'nominal') as LabelType;
  if (labelType !== 'nominal' && labelType !== 'ordinal') {
    fail('labelType', "must be 'nominal' or 'ordinal'");
  }
  if (!Array.isArray(raw.judges) || raw.judges.length === 0) {
    fail('judges', 'must be a list with at least one judge');
  }
  if (raw.judges.length > MAX_JUDGES) {
    fail('judges', `may not have more than ${MAX_JUDGES} judges`);
  }
  const seen = new Set<string>();
  const judges: JudgeConfig[] = [];
  for (let i = 0; i < raw.judges.length; i++) {
    judges.push(await parseJudge(raw.judges[i], i, baseDir, seen, labels, labelType));
  }
  const config: JudgekappaConfig = { labels, labelType, judges };
  const gate = parseGate(raw.gate);
  if (gate) {
    config.gate = gate;
  }
  return config;
}

/** Read a judges.yaml from disk. */
export async function loadConfig(path: string): Promise<JudgekappaConfig> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (err) {
    throw new ConfigError(`cannot read config '${path}': ${(err as Error).message}`);
  }
  if (Buffer.byteLength(text) > 1_000_000) {
    throw new ConfigError('config is larger than 1 MB');
  }
  let raw: unknown;
  try {
    // YAML 1.2 core schema only: no custom tags, no anchors expanding into code.
    raw = parseYaml(text, { schema: 'core', maxAliasCount: 100 });
  } catch (err) {
    throw new ConfigError(`invalid YAML in '${path}': ${(err as Error).message}`);
  }
  return parseConfig(raw, dirname(resolve(path)));
}
