import { createHash } from 'node:crypto';
import { ConfigError } from '../config.js';
import { redact, removeRememberedSecrets } from '../redact.js';
import type {
  Item,
  JudgeConfig,
  JudgeSummary,
  Judgment,
  LabelType,
  RunResult,
  Sample,
} from '../types.js';
import { type Cache, cacheKey, noCache } from './cache.js';
import { extractLabel } from './extract.js';
import { problemWithNodeVersion } from './node-version.js';
import {
  type ProviderFactory,
  apiKeyVariableForJudge,
  defaultProviderFactory,
  hostForJudge,
  problemWithJudgeKeySetup,
} from './providers/index.js';
import { ProviderError, errorStopsTheWholeRun, isOfficialApiKeyName } from './providers/types.js';
import { renderPrompt } from './template.js';

export interface RunProgress {
  done: number;
  total: number;
  cached: number;
  failed: number;
  judge: string;
  itemId: string;
}

export interface RunOptions {
  items: Item[];
  judges: JudgeConfig[];
  labels: string[];
  labelType?: LabelType;
  /** Completions per item per judge. Majority vote decides the label. */
  samples?: number;
  concurrency?: number;
  cache?: Cache;
  providerFactory?: ProviderFactory;
  /** Attempts per request, including the first. */
  maxAttempts?: number;
  /** Per request timeout in milliseconds. */
  timeoutMs?: number;
  onProgress?: (p: RunProgress) => void;
  /** Receives redacted, human readable warnings. */
  onWarning?: (message: string) => void;
  signal?: AbortSignal;
  /**
   * Keys other than ANTHROPIC_API_KEY and OPENAI_API_KEY are only sent to a host
   * listed here as NAME@host, for example DEEPSEEK_API_KEY@api.deepseek.com.
   * Without it, a judge that would send such a key stops the run before any
   * request, so an untrusted judges.yaml cannot send a key anywhere unapproved.
   */
  approvedKeyDestinations?: ReadonlyArray<string>;
  /** Injectable sleep for tests. */
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
}

const DEFAULTS = { samples: 1, concurrency: 4, maxAttempts: 3, timeoutMs: 60_000 };

/**
 * Send every item to every judge, N times, and collect labels. Results are
 * cached by content hash, so re-running an unchanged config costs nothing.
 */
export async function runJudges(options: RunOptions): Promise<RunResult> {
  const samples = options.samples ?? DEFAULTS.samples;
  const concurrency = Math.max(1, options.concurrency ?? DEFAULTS.concurrency);
  const cache = options.cache ?? noCache;
  const factory = options.providerFactory ?? defaultProviderFactory();
  const maxAttempts = Math.max(1, options.maxAttempts ?? DEFAULTS.maxAttempts);
  const timeoutMs = options.timeoutMs ?? DEFAULTS.timeoutMs;
  const sleep = options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = options.now ?? (() => new Date());
  const labelType = options.labelType ?? 'nominal';

  if (!Number.isInteger(samples) || samples < 1 || samples > 25) {
    throw new Error('samples must be an integer between 1 and 25');
  }

  const nodeVersionProblem = problemWithNodeVersion(process.versions.node);
  if (nodeVersionProblem) {
    throw new Error(nodeVersionProblem);
  }

  const approvedKeyDestinations = new Set(options.approvedKeyDestinations ?? []);
  for (const judge of options.judges) {
    // The same rules judgekappa run checks, for callers that build judges in code.
    const keySetupProblem = problemWithJudgeKeySetup(judge);
    if (keySetupProblem) {
      throw new ConfigError(`judge '${judge.name}': ${keySetupProblem}`);
    }
    const keyName = apiKeyVariableForJudge(judge);
    const host = hostForJudge(judge);
    const keyIsSet = keyName !== undefined && (process.env[keyName] ?? '').trim() !== '';
    const needsApproval =
      keyName !== undefined &&
      host !== undefined &&
      keyIsSet &&
      !isOfficialApiKeyName(keyName) &&
      !approvedKeyDestinations.has(`${keyName}@${host}`);
    if (needsApproval) {
      throw new ConfigError(
        `judge '${judge.name}': ${keyName} would be sent to ${host} without approval. Add '${keyName}@${host}' to approvedKeyDestinations.`,
      );
    }
  }

  const providers = new Map(options.judges.map((j) => [j.name, factory(j)] as const));
  const total = options.items.length * options.judges.length * samples;
  const progress = { done: 0, cached: 0, failed: 0 };

  type Task = { item: Item; judge: JudgeConfig; sample: number };
  const tasks: Task[] = [];
  for (const judge of options.judges) {
    for (const item of options.items) {
      for (let s = 0; s < samples; s++) {
        tasks.push({ item, judge, sample: s });
      }
    }
  }

  const results = new Map<string, Sample[]>();
  const keyOf = (judge: string, itemId: string) => `${judge}::${itemId}`;

  const runTask = async ({ item, judge, sample }: Task): Promise<void> => {
    const provider = providers.get(judge.name);
    if (!provider) {
      throw new Error(`no provider for judge '${judge.name}'`);
    }
    const prompt = renderPrompt(judge.prompt, item, options.labels);
    const key = cacheKey({
      provider: provider.name,
      host: hostForJudge(judge) ?? '',
      model: judge.model,
      system: judge.system,
      prompt,
      temperature: judge.temperature,
      maxTokens: judge.maxTokens,
      sample,
      question: judge.question,
    });

    let raw = await cache.get(key);
    let cached = raw !== null;
    let error: string | undefined;

    if (raw === null) {
      try {
        raw = await withRetries(
          async () => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), timeoutMs);
            const abort = () => controller.abort();
            options.signal?.addEventListener('abort', abort, { once: true });
            try {
              const res = await provider.complete({
                model: judge.model,
                prompt,
                signal: controller.signal,
                ...(judge.system !== undefined ? { system: judge.system } : {}),
                ...(judge.temperature !== undefined ? { temperature: judge.temperature } : {}),
                ...(judge.maxTokens !== undefined ? { maxTokens: judge.maxTokens } : {}),
                ...(judge.question !== undefined ? { question: judge.question } : {}),
              });
              // An echoed key is removed before caching; the full redaction rules run on
              // what is saved, after the label is read, so they cannot change a label.
              return removeRememberedSecrets(res.text);
            } finally {
              clearTimeout(timer);
              options.signal?.removeEventListener('abort', abort);
            }
          },
          maxAttempts,
          sleep,
          options.signal,
        );
        await cache.set(key, raw);
      } catch (err) {
        error = redact(err instanceof Error ? err.message : String(err));
        if (errorStopsTheWholeRun(err)) {
          throw new ProviderError(`judge '${judge.name}': ${error} Stopped the run.`, {
            retryable: false,
          });
        }
        options.onWarning?.(`judge '${judge.name}' item '${item.id}': ${error}`);
        progress.failed++;
      }
      cached = false;
    } else {
      progress.cached++;
    }

    const extracted =
      raw === null ? { label: null } : extractLabel(raw, judge.extract, options.labels);
    const sampleResult: Sample = {
      label: extracted.label,
      // Cached replies from older versions were never redacted, so redact on the way out too.
      raw: redact(raw ?? ''),
      cached,
      ...(extracted.confidence !== undefined ? { confidence: extracted.confidence } : {}),
      ...(extracted.reason !== undefined ? { reason: redact(extracted.reason) } : {}),
      ...(error !== undefined ? { error } : {}),
    };
    const list = results.get(keyOf(judge.name, item.id)) ?? [];
    list[sample] = sampleResult;
    results.set(keyOf(judge.name, item.id), list);

    progress.done++;
    options.onProgress?.({
      done: progress.done,
      total,
      cached: progress.cached,
      failed: progress.failed,
      judge: judge.name,
      itemId: item.id,
    });
  };

  await parallel(tasks, concurrency, runTask, options.signal);

  const judgments: Judgment[] = [];
  for (const judge of options.judges) {
    for (const item of options.items) {
      const list = (results.get(keyOf(judge.name, item.id)) ?? []).filter(Boolean);
      judgments.push(aggregate(item.id, judge.name, list, options.labels));
    }
  }

  return {
    version: 1,
    createdAt: now().toISOString(),
    labels: [...options.labels],
    labelType,
    samples,
    items: options.items,
    judges: options.judges.map(summarise),
    judgments,
  };
}

/** Majority vote over samples. A tie yields null so it is never silently resolved. */
export function aggregate(
  itemId: string,
  judge: string,
  samples: Sample[],
  labels: ReadonlyArray<string>,
): Judgment {
  const votes = new Map<string, number>();
  for (const s of samples) {
    if (s.label !== null) {
      votes.set(s.label, (votes.get(s.label) ?? 0) + 1);
    }
  }
  let label: string | null = null;
  let best = 0;
  let tie = false;
  for (const l of labels) {
    const v = votes.get(l) ?? 0;
    if (v > best) {
      best = v;
      label = l;
      tie = false;
    } else if (v === best && v > 0) {
      tie = true;
    }
  }
  if (tie) {
    label = null;
  }
  const consistency = samples.length === 0 ? 0 : best / samples.length;
  const winner = samples.find((s) => s.label === label);
  const confidences = samples.map((s) => s.confidence).filter((c): c is number => c !== undefined);
  const out: Judgment = {
    itemId,
    judge,
    samples,
    label,
    consistency: label === null ? 0 : consistency,
  };
  if (confidences.length > 0) {
    out.confidence = confidences.reduce((a, b) => a + b, 0) / confidences.length;
  }
  if (winner?.reason) {
    out.reason = winner.reason;
  }
  return out;
}

function summarise(judge: JudgeConfig): JudgeSummary {
  return {
    name: judge.name,
    provider: judge.provider,
    model: judge.model,
    extract: judge.extract,
    promptHash: createHash('sha256')
      .update(judge.prompt)
      .update(judge.question ? JSON.stringify(judge.question) : '')
      .digest('hex')
      .slice(0, 16),
  };
}

async function withRetries<T>(
  fn: () => Promise<T>,
  maxAttempts: number,
  sleep: (ms: number) => Promise<void>,
  signal: AbortSignal | undefined,
): Promise<T> {
  // Matches the old loop: NaN still makes one attempt, and 2.5 rounds up to 3.
  const attemptLimit = Number.isNaN(maxAttempts) ? 1 : Math.max(1, Math.ceil(maxAttempts));
  let lastError: unknown;
  for (let attempt = 1; attempt <= attemptLimit; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const retryable =
        !(signal?.aborted ?? false) &&
        attempt < attemptLimit &&
        (err instanceof ProviderError ? err.retryable : true);
      if (!retryable) {
        break;
      }
      await sleep(Math.min(8000, 500 * 2 ** (attempt - 1)));
    }
  }
  throw lastError;
}

async function parallel<T>(
  tasks: T[],
  limit: number,
  fn: (t: T) => Promise<void>,
  signal: AbortSignal | undefined,
): Promise<void> {
  let next = 0;
  let firstFailure: { error: unknown } | undefined;
  const workers = Array.from({ length: Math.min(limit, tasks.length) }, async () => {
    while (next < tasks.length && firstFailure === undefined && !signal?.aborted) {
      const task = tasks[next++] as T;
      try {
        await fn(task);
      } catch (error) {
        firstFailure ??= { error };
      }
    }
  });
  await Promise.all(workers);
  if (firstFailure !== undefined) {
    throw firstFailure.error;
  }
}
