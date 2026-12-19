import type { JudgeConfig } from '../../types.js';
import { anthropicProvider } from './anthropic.js';
import { fakeProvider } from './fake.js';
import { openaiProvider } from './openai.js';
import type { Provider } from './types.js';

export { anthropicProvider } from './anthropic.js';
export { fakeProvider } from './fake.js';
export type { FakeProvider, FakeResponder } from './fake.js';
export { openaiProvider } from './openai.js';
export { ProviderError, isRetryable } from './types.js';
export type { CompletionRequest, CompletionResponse, Provider } from './types.js';

export type ProviderFactory = (judge: JudgeConfig) => Provider;

/** The environment variable holding the API key a judge sends, if it sends one. */
export function apiKeyVariableForJudge(judge: JudgeConfig): string | undefined {
  if (judge.apiKeyEnv) {
    return judge.apiKeyEnv;
  }
  if (judge.provider === 'anthropic') {
    return 'ANTHROPIC_API_KEY';
  }
  const sendsToOpenAI = !judge.baseUrl || judge.baseUrl.startsWith('https://api.openai.com');
  if (judge.provider === 'openai' && sendsToOpenAI) {
    return 'OPENAI_API_KEY';
  }
  return undefined;
}

/**
 * Build the provider a judge config asks for. The fake provider is only
 * available when the caller supplies it, so a config file cannot silently
 * swap a real model for a stub.
 */
export function defaultProviderFactory(overrides: Record<string, Provider> = {}): ProviderFactory {
  return (judge) => {
    const override = overrides[judge.provider];
    if (override) {
      return override;
    }
    switch (judge.provider) {
      case 'anthropic':
        return anthropicProvider({
          ...(judge.apiKeyEnv ? { apiKeyEnv: judge.apiKeyEnv } : {}),
          ...(judge.baseUrl ? { baseUrl: judge.baseUrl } : {}),
        });
      case 'openai':
        return openaiProvider({
          ...(judge.apiKeyEnv ? { apiKeyEnv: judge.apiKeyEnv } : {}),
          ...(judge.baseUrl ? { baseUrl: judge.baseUrl } : {}),
        });
      case 'openai-compatible':
        if (!judge.baseUrl) {
          throw new Error(`judge '${judge.name}': openai-compatible provider needs a baseUrl`);
        }
        return openaiProvider({
          name: 'openai-compatible',
          baseUrl: judge.baseUrl,
          ...(judge.apiKeyEnv ? { apiKeyEnv: judge.apiKeyEnv } : {}),
        });
      case 'fake':
        return fakeProvider(() => {
          throw new Error(
            `judge '${judge.name}': the fake provider is only available programmatically`,
          );
        });
    }
  };
}
