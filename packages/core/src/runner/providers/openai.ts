import {
  type CompletionRequest,
  type CompletionResponse,
  type Provider,
  ProviderError,
  apiKeyVariableForRequest,
  officialBaseUrl,
  postJson,
  problemWithApiKeySetup,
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
  const baseUrl = (options.baseUrl ?? officialBaseUrl('openai')).replace(/\/+$/, '');
  // Local servers usually need no key, so a missing one is only an error when a key is due.
  const keyVariable = apiKeyVariableForRequest('openai', baseUrl, options.apiKeyEnv);
  const keySetupProblem = problemWithApiKeySetup('openai', baseUrl, options.apiKeyEnv);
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
      if (keySetupProblem) {
        throw new ProviderError(`${keySetupProblem}.`, { retryable: false });
      }
      if (keyVariable) {
        headers.authorization = `Bearer ${readKey(keyVariable)}`;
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
