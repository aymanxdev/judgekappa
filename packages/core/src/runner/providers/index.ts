import type { JudgeConfig } from '../../types.js';
import { anthropicProvider } from './anthropic.js';
import { fakeProvider } from './fake.js';
import { openaiProvider } from './openai.js';
import { systemOneProvider } from './systemone.js';
import {
  type Provider,
  type ProviderFamily,
  apiKeyVariableForRequest,
  hostForDisplay,
  officialBaseUrl,
  problemWithApiKeySetup,
} from './types.js';

export { anthropicProvider } from './anthropic.js';
export { fakeProvider } from './fake.js';
export type { FakeProvider, FakeResponder } from './fake.js';
export { openaiProvider } from './openai.js';
export { systemOneProvider } from './systemone.js';
export {
  ENV_FILE_KEY_NAME_PATTERN,
  MissingApiKeyError,
  ProviderError,
  errorStopsTheWholeRun,
  isOfficialApiKeyName,
  isRetryable,
  officialBaseUrl,
  problemWithApiKeySetup,
} from './types.js';
export type { ProviderFamily } from './types.js';
export type { CompletionRequest, CompletionResponse, Provider } from './types.js';

export type ProviderFactory = (judge: JudgeConfig) => Provider;

function providerFamilyForJudge(judge: JudgeConfig): ProviderFamily | undefined {
  switch (judge.provider) {
    case 'anthropic':
      return 'anthropic';
    case 'openai':
    case 'openai-compatible':
    case 'systemone':
      return 'openai';
    case 'fake':
      return undefined;
  }
}

/** The environment variable holding the API key a judge sends, if it sends one. */
export function apiKeyVariableForJudge(judge: JudgeConfig): string | undefined {
  const family = providerFamilyForJudge(judge);
  if (family === undefined) {
    return undefined;
  }
  return apiKeyVariableForRequest(
    family,
    judge.baseUrl ?? officialBaseUrl(family),
    judge.apiKeyEnv,
  );
}

/** The host a judge's requests go to, for showing which key goes where. */
export function hostForJudge(judge: JudgeConfig): string | undefined {
  const family = providerFamilyForJudge(judge);
  if (family === undefined) {
    return undefined;
  }
  return hostForDisplay(judge.baseUrl ?? officialBaseUrl(family));
}

/** Why this judge's key setup is refused, or undefined when it is fine. */
export function problemWithJudgeKeySetup(judge: JudgeConfig): string | undefined {
  const family = providerFamilyForJudge(judge);
  if (family === undefined) {
    return undefined;
  }
  return problemWithApiKeySetup(family, judge.baseUrl ?? officialBaseUrl(family), judge.apiKeyEnv);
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
      case 'systemone':
        if (!judge.baseUrl) {
          throw new Error(`judge '${judge.name}': systemone provider needs a baseUrl`);
        }
        return systemOneProvider({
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
