export interface CompletionRequest {
  model: string;
  prompt: string;
  system?: string;
  temperature?: number;
  maxTokens?: number;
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
    throw new ProviderError(
      `Missing API key: set the ${envName} environment variable (keys are only read from the environment).`,
      { retryable: false },
    );
  }
  return value.trim();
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
      ...(signal ? { signal } : {}),
    });
  } catch (err) {
    throw new ProviderError(`${provider}: network error: ${(err as Error).message}`, {
      retryable: true,
    });
  }
  const text = await response.text();
  if (!response.ok) {
    // Keep the body short: provider errors can echo request content.
    const snippet = text.slice(0, 300).replace(/\s+/g, ' ');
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
