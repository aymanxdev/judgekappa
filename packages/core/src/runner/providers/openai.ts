import {
  type CompletionRequest,
  type CompletionResponse,
  type Provider,
  ProviderError,
  postJson,
  readKey,
} from './types.js';

export interface OpenAIOptions {
  apiKeyEnv?: string;
  baseUrl?: string;
  /** Provider label used in errors and cache keys. */
  name?: string;
}

/**
 * OpenAI Chat Completions, and any server that speaks the same protocol
 * (Ollama, vLLM, LM Studio, OpenRouter, Groq and so on) via `baseUrl`.
 */
export function openaiProvider(options: OpenAIOptions = {}): Provider {
  const name = options.name ?? 'openai';
  const envName = options.apiKeyEnv ?? 'OPENAI_API_KEY';
  const baseUrl = (options.baseUrl ?? 'https://api.openai.com/v1').replace(/\/+$/, '');
  return {
    name,
    async complete(req: CompletionRequest): Promise<CompletionResponse> {
      const messages: Array<{ role: string; content: string }> = [];
      if (req.system) {
        messages.push({ role: 'system', content: req.system });
      }
      messages.push({ role: 'user', content: req.prompt });
      const body: Record<string, unknown> = { model: req.model, messages };
      if (req.maxTokens !== undefined) {
        body.max_tokens = req.maxTokens;
      }
      if (req.temperature !== undefined) {
        body.temperature = req.temperature;
      }
      const headers: Record<string, string> = {};
      // OPENAI_API_KEY only ever goes to OpenAI. Any other host gets a key only when
      // the config names one with apiKeyEnv; local servers usually need none.
      const sendsToOpenAI = baseUrl.startsWith('https://api.openai.com');
      if (options.apiKeyEnv || sendsToOpenAI) {
        headers.authorization = `Bearer ${readKey(envName)}`;
      }
      const data = (await postJson(
        `${baseUrl}/chat/completions`,
        headers,
        body,
        req.signal,
        name,
      )) as {
        choices?: Array<{ message?: { content?: string | null } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const content = data.choices?.[0]?.message?.content;
      if (typeof content !== 'string') {
        throw new ProviderError(`${name}: unexpected response shape`, { retryable: false });
      }
      const usage: CompletionResponse['usage'] = {};
      if (data.usage?.prompt_tokens !== undefined) {
        usage.inputTokens = data.usage.prompt_tokens;
      }
      if (data.usage?.completion_tokens !== undefined) {
        usage.outputTokens = data.usage.completion_tokens;
      }
      return { text: content, usage };
    },
  };
}
