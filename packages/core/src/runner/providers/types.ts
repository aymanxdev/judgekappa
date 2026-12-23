import { redact, rememberSecretForRedaction } from '../../redact.js';
import type { TypedQuestion } from '../../types.js';

export interface CompletionRequest {
  model: string;
  prompt: string;
  system?: string;
  temperature?: number;
  maxTokens?: number;
  /** Only set for systemone judges. */
  question?: TypedQuestion;
  signal?: AbortSignal;
}

export interface CompletionResponse {
  text: string;
  usage?: { inputTokens?: number; outputTokens?: number };
}

export interface Provider {
  readonly name: string;
  complete(request: CompletionRequest): Promise<CompletionResponse>;
}

/** Thrown for HTTP failures so the runner can decide whether to retry. */
export class ProviderError extends Error {
  readonly status: number | undefined;
  readonly retryable: boolean;
  constructor(message: string, options: { status?: number; retryable?: boolean } = {}) {
    super(message);
    this.name = 'ProviderError';
    this.status = options.status;
    this.retryable =
      options.retryable ?? (options.status !== undefined && isRetryable(options.status));
  }
}

/** Thrown when a judge's API key is not set, so every request for it would fail. */
export class MissingApiKeyError extends ProviderError {
  constructor(message: string) {
    super(message, { retryable: false });
    this.name = 'MissingApiKeyError';
  }
}

/** A missing or rejected key fails every remaining request the same way, so the run stops. */
export function errorStopsTheWholeRun(error: unknown): boolean {
  return (
    error instanceof MissingApiKeyError || (error instanceof ProviderError && error.status === 401)
  );
}

export type ProviderFamily = 'anthropic' | 'openai';

const OFFICIAL_API = {
  anthropic: {
    baseUrl: 'https://api.anthropic.com',
    hostname: 'api.anthropic.com',
    keyVariable: 'ANTHROPIC_API_KEY',
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    hostname: 'api.openai.com',
    keyVariable: 'OPENAI_API_KEY',
  },
} as const;

/** ANTHROPIC_API_KEY and OPENAI_API_KEY, which can only ever reach their own provider. */
export function isOfficialApiKeyName(keyName: string): boolean {
  return Object.values(OFFICIAL_API).some((officialApi) => officialApi.keyVariable === keyName);
}

export function officialBaseUrl(family: ProviderFamily): string {
  return OFFICIAL_API[family].baseUrl;
}

/**
 * The key variable a request sends when the config names none. The default key
 * (ANTHROPIC_API_KEY or OPENAI_API_KEY) only ever goes to that provider's own
 * host over https, compared by parsed hostname so a look-alike such as
 * api.openai.com.example.net never receives it. Any other host gets a key only
 * when the config names one with apiKeyEnv.
 */
export function apiKeyVariableForRequest(
  family: ProviderFamily,
  baseUrl: string,
  apiKeyEnv: string | undefined,
): string | undefined {
  if (apiKeyEnv) {
    return apiKeyEnv;
  }
  const official = OFFICIAL_API[family];
  return isHttpsUrlOnHost(baseUrl, official.hostname) ? official.keyVariable : undefined;
}

/** The host part of a URL, for messages: never the userinfo, path or query, which can hold credentials. */
export function hostForDisplay(url: string): string {
  return URL.canParse(url) ? new URL(url).host : '(invalid URL)';
}

/**
 * Why a judge's key setup is refused, or undefined when it is fine. Checked
 * by judgekappa run before the first request, so a bad setup stops the run
 * once, and again before every request for library callers.
 */
export function problemWithApiKeySetup(
  family: ProviderFamily,
  baseUrl: string,
  apiKeyEnv: string | undefined,
): string | undefined {
  if (apiKeyEnv !== undefined) {
    if (!isHttpsOrLoopbackUrl(baseUrl)) {
      return `${apiKeyEnv} would be sent to ${hostForDisplay(baseUrl)} without encryption. Use an https baseUrl`;
    }
    if (!ENV_FILE_KEY_NAME_PATTERN.test(apiKeyEnv)) {
      return `'apiKeyEnv' must end in _API_KEY (got ${apiKeyEnv}), so a config cannot send another secret such as GH_TOKEN`;
    }
    const officialApiForKey = Object.values(OFFICIAL_API).find(
      (officialApi) => officialApi.keyVariable === apiKeyEnv,
    );
    const sendsOfficialKeyElsewhere =
      officialApiForKey !== undefined && !isHttpsUrlOnHost(baseUrl, officialApiForKey.hostname);
    if (sendsOfficialKeyElsewhere) {
      return `${apiKeyEnv} is only ever sent to ${officialApiForKey.hostname}. Use a different variable name for ${hostForDisplay(baseUrl)}, even on this machine`;
    }
    return undefined;
  }
  if (
    family === 'anthropic' &&
    apiKeyVariableForRequest(family, baseUrl, undefined) === undefined
  ) {
    return `baseUrl ${hostForDisplay(baseUrl)} is not api.anthropic.com, so ANTHROPIC_API_KEY is not sent there. Name the key variable for this host with apiKeyEnv`;
  }
  return undefined;
}

const LOOPBACK_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** Plain http is only acceptable to a server on this machine. */
function isHttpsOrLoopbackUrl(url: string): boolean {
  if (!URL.canParse(url)) {
    return false;
  }
  const parsedUrl = new URL(url);
  return parsedUrl.protocol === 'https:' || LOOPBACK_HOSTNAMES.has(parsedUrl.hostname);
}

function isHttpsUrlOnHost(url: string, expectedHostname: string): boolean {
  if (!URL.canParse(url)) {
    return false;
  }
  const parsedUrl = new URL(url);
  return parsedUrl.protocol === 'https:' && parsedUrl.hostname === expectedHostname;
}

/** Only names like these are ever read from a .env file; anything else must be exported. */
export const ENV_FILE_KEY_NAME_PATTERN = /^[A-Z][A-Z0-9_]*_API_KEY$/;

export function isRetryable(status: number): boolean {
  return status === 408 || status === 409 || status === 429 || status >= 500;
}

/**
 * Read an API key from the environment. Keys are never accepted from config
 * files or flags, and the value never leaves this module except inside a
 * request header.
 */
export function readKey(envName: string): string {
  const value = process.env[envName];
  if (!value || value.trim() === '') {
    const whereToSetIt = ENV_FILE_KEY_NAME_PATTERN.test(envName)
      ? "in your environment or in your project's .env file"
      : 'in your environment (only names ending in _API_KEY are read from .env)';
    throw new MissingApiKeyError(`Missing API key: set ${envName} ${whereToSetIt}.`);
  }
  const trimmedKey = value.trim();
  rememberSecretForRedaction(trimmedKey);
  return trimmedKey;
}

export async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  signal: AbortSignal | undefined,
  provider: string,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      // A redirect could carry the key header to a host that was never shown.
      redirect: 'error',
      ...(signal ? { signal } : {}),
    });
  } catch (err) {
    // The fetch error can quote the full URL, so name only the host.
    const isRedirect =
      err instanceof TypeError && /redirect/i.test(String(err.cause ?? err.message));
    const failureCode =
      (err as { cause?: { code?: string } }).cause?.code ?? (err as Error).name ?? 'unknown';
    const reason = isRedirect
      ? 'the server redirected, which is not followed'
      : `request failed (${redact(String(failureCode))})`;
    throw new ProviderError(
      `${provider}: network error reaching ${hostForDisplay(url)}: ${reason}`,
      {
        retryable: !isRedirect,
      },
    );
  }
  const text = await response.text();
  if (!response.ok) {
    // Redact the whole body before cutting it, so a key across the cut is still caught.
    const snippet = redact(text).slice(0, 300).replace(/\s+/g, ' ');
    throw new ProviderError(`${provider}: HTTP ${response.status}: ${snippet}`, {
      status: response.status,
    });
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ProviderError(`${provider}: response was not JSON`, { retryable: false });
  }
}
