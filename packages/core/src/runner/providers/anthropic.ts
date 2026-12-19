import {
  type CompletionRequest,
  type CompletionResponse,
  type Provider,
  ProviderError,
  postJson,
  readKey,
} from './types.js';

export interface AnthropicOptions {
  apiKeyEnv?: string;
  baseUrl?: string;
}

/** Anthropic Messages API. Reads ANTHROPIC_API_KEY unless told otherwise. */
export function anthropicProvider(options: AnthropicOptions = {}): Provider {
  const envName = options.apiKeyEnv ?? 'ANTHROPIC_API_KEY';
  const baseUrl = (options.baseUrl ?? 'https://api.anthropic.com').replace(/\/+$/, '');
  return {
    name: 'anthropic',
    async complete(req: CompletionRequest): Promise<CompletionResponse> {
      const key = readKey(envName);
      const body: Record<string, unknown> = {
        model: req.model,
        max_tokens: req.maxTokens ?? 1024,
        messages: [{ role: 'user', content: req.prompt }],
      };
      if (req.system) {
        body.system = req.system;
      }
      if (req.temperature !== undefined) {
        body.temperature = req.temperature;
      }
      const data = (await postJson(
        `${baseUrl}/v1/messages`,
        { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body,
        req.signal,
        'anthropic',
      )) as {
        content?: Array<{ type: string; text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const text = (data.content ?? [])
        .filter((c) => c.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text as string)
        .join('');
      if (!Array.isArray(data.content)) {
        throw new ProviderError('anthropic: unexpected response shape', { retryable: false });
      }
      const usage: CompletionResponse['usage'] = {};
      if (data.usage?.input_tokens !== undefined) {
        usage.inputTokens = data.usage.input_tokens;
      }
      if (data.usage?.output_tokens !== undefined) {
        usage.outputTokens = data.usage.output_tokens;
      }
      return { text, usage };
    },
  };
}
