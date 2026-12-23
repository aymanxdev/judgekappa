import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { TypedQuestion } from '../types.js';

/** A completion cache keyed by a content hash. */
export interface Cache {
  get(key: string): Promise<string | null>;
  set(key: string, raw: string): Promise<void>;
}

export interface CacheKeyInput {
  provider: string;
  /** So a reply cached from one host is never reused for a judge pointed at another. */
  host: string;
  model: string;
  system: string | undefined;
  prompt: string;
  temperature: number | undefined;
  maxTokens: number | undefined;
  sample: number;
  question?: TypedQuestion | undefined;
}

/** Stable SHA-256 over everything that could change the model's answer. */
export function cacheKey(input: CacheKeyInput): string {
  const canonical = JSON.stringify([
    input.provider,
    input.host,
    input.model,
    input.system ?? '',
    input.prompt,
    input.temperature ?? null,
    input.maxTokens ?? null,
    input.sample,
    // Only added when set, so replies cached before it existed are still found.
    ...(input.question ? [input.question] : []),
  ]);
  return createHash('sha256').update(canonical).digest('hex');
}

/** Cache that forgets everything when the process exits. Used in tests. */
export function memoryCache(): Cache & { size(): number } {
  const map = new Map<string, string>();
  return {
    async get(key) {
      return map.get(key) ?? null;
    },
    async set(key, raw) {
      map.set(key, raw);
    },
    size: () => map.size,
  };
}

/** Cache that never hits. */
export const noCache: Cache = {
  async get() {
    return null;
  },
  async set() {},
};

/**
 * One JSON file per completion under `dir`. Keys are hex digests, so a file
 * name can never be influenced by prompt content.
 */
export function fileCache(dir: string): Cache {
  const pathFor = (key: string) => {
    if (!/^[a-f0-9]{64}$/.test(key)) {
      throw new Error('fileCache: malformed key');
    }
    return join(dir, `${key}.json`);
  };
  let ensured: Promise<void> | null = null;
  const ensure = () => {
    ensured ??= mkdir(dir, { recursive: true }).then(() => undefined);
    return ensured;
  };
  return {
    async get(key) {
      try {
        const text = await readFile(pathFor(key), 'utf8');
        const parsed = JSON.parse(text) as { raw?: unknown };
        return typeof parsed.raw === 'string' ? parsed.raw : null;
      } catch {
        // Missing or corrupt entries are treated as a miss and rewritten.
        return null;
      }
    },
    async set(key, raw) {
      await ensure();
      const body = JSON.stringify({ raw, createdAt: new Date().toISOString() });
      await writeFile(pathFor(key), body, 'utf8');
    },
  };
}
