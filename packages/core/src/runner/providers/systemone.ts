import type { TypedQuestion } from '../../types.js';
import {
  type CompletionRequest,
  type CompletionResponse,
  type Provider,
  ProviderError,
  apiKeyVariableForRequest,
  postJson,
  problemWithApiKeySetup,
  readKey,
} from './types.js';

export interface SystemOneOptions {
  /** Including the version, for example http://localhost:11434/v1 for Ollama. */
  baseUrl: string;
  apiKeyEnv?: string;
}

const NAME = 'systemone';
const QUESTION_ID = 'verdict';

/**
 * Models that pick one of the allowed answers and give each a probability,
 * such as Nimble and Jev, over the `/systemone` endpoint they share. The reply
 * is turned into JSON holding the most likely label and its probability, so it
 * is cached, saved and read like any other judge's.
 */
export function systemOneProvider(options: SystemOneOptions): Provider {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const keyVariable = apiKeyVariableForRequest('openai', baseUrl, options.apiKeyEnv);
  const keySetupProblem = problemWithApiKeySetup('openai', baseUrl, options.apiKeyEnv);
  return {
    name: NAME,
    async complete(req: CompletionRequest): Promise<CompletionResponse> {
      if (!req.question) {
        throw new ProviderError(`${NAME}: the judge has no question`, { retryable: false });
      }
      if (keySetupProblem) {
        throw new ProviderError(`${keySetupProblem}.`, { retryable: false });
      }
      const headers: Record<string, string> = {};
      if (keyVariable) {
        headers.authorization = `Bearer ${readKey(keyVariable)}`;
      }
      const data = (await postJson(
        `${baseUrl}/systemone`,
        headers,
        {
          model: req.model,
          state: req.prompt,
          questions: { [QUESTION_ID]: requestQuestion(req.question) },
        },
        req.signal,
        NAME,
      )) as { answers?: Record<string, { probabilities?: unknown } | undefined> } | null;
      return {
        text: JSON.stringify(
          mostLikelyLabel(data?.answers?.[QUESTION_ID]?.probabilities, req.question),
        ),
      };
    },
  };
}

/** The API lists a scale lowest first, and judgekappa lists labels best first. */
const lowestFirst = (question: TypedQuestion) => [...question.criteria].reverse();

function requestQuestion(question: TypedQuestion): Record<string, unknown> {
  return {
    type: question.type,
    instructions: question.instructions,
    criteria:
      question.type === 'score'
        ? lowestFirst(question).map((c) => c.meaning)
        : Object.fromEntries(question.criteria.map((c) => [c.label, c.meaning])),
  };
}

function mostLikelyLabel(reply: unknown, question: TypedQuestion) {
  const byKey = (reply ?? {}) as Record<string, unknown>;
  // A scale is answered by level number, a choice by the label itself.
  const answers =
    question.type === 'score'
      ? lowestFirst(question).map((c, level) => ({ label: c.label, value: byKey[String(level)] }))
      : question.criteria.map((c) => ({ label: c.label, value: byKey[c.label] }));
  const probabilities: Array<{ label: string; probability: number }> = [];
  for (const { label, value } of answers) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new ProviderError(`${NAME}: the reply has no probability for '${label}'`, {
        retryable: false,
      });
    }
    probabilities.push({ label, probability: value });
  }
  const best = probabilities.reduce((a, b) => (b.probability > a.probability ? b : a));
  return {
    label: best.label,
    confidence: best.probability,
    // A list, because JavaScript would reorder an object with number-like labels.
    probabilities,
  };
}
