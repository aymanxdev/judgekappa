/**
 * Shared data model. Everything the CLI writes to disk (run files, agreement
 * JSON) is one of these shapes, so the report package and third party tools
 * can consume them without importing the runner.
 */

/** One labelled example: what the model saw, what it produced, what people said about it. */
export interface Item {
  id: string;
  input: string;
  output: string;
  /** One label per human rater. Most datasets have one; two or more unlocks a human ceiling. */
  humanLabels: string[];
  category?: string;
}

export type ProviderName = 'anthropic' | 'openai' | 'openai-compatible' | 'systemone' | 'fake';

/** How to turn the judge's raw text into a label. Data only, never code. */
export type ExtractRule =
  | {
      /** Regular expression with the label in a capture group (group 1 by default). */
      type: 'regex';
      pattern: string;
      flags?: string;
      group?: number;
    }
  | {
      /** Parse the first JSON object in the response and read a field. */
      type: 'json';
      field: string;
      confidenceField?: string;
      reasonField?: string;
    }
  | {
      /** Take the last mention of any label in the response. The default. */
      type: 'label';
    };

export interface JudgeConfig {
  /** Display name, unique within a run. */
  name: string;
  provider: ProviderName;
  model: string;
  /** Prompt template. Supports {{input}}, {{output}}, {{labels}}, {{id}} and {{category}}. */
  prompt: string;
  system?: string;
  temperature?: number;
  maxTokens?: number;
  extract: ExtractRule;
  /** Environment variable holding the API key. Defaults per provider. */
  apiKeyEnv?: string;
  /** Base URL for openai-compatible and systemone endpoints. */
  baseUrl?: string;
  /** What a systemone judge is asked. Its prompt is the material to judge. */
  question?: TypedQuestion;
}

/** One question with fixed answers, for models that pick an answer instead of writing one. */
export interface TypedQuestion {
  /** 'score' when the labels are an ordered scale, 'choice' when they are not. */
  type: 'score' | 'choice';
  instructions: string;
  /** Every label with its meaning, in the order of the labels list (best first). */
  criteria: Array<{ label: string; meaning: string }>;
}

export type LabelType = 'nominal' | 'ordinal';

export interface GateConfig {
  kappa?: number;
  alpha?: number;
  perCategory?: number;
  /** Maximum share of items where the judge was more lenient than the human. */
  maxLenient?: number;
}

export interface JudgekappaConfig {
  labels: string[];
  labelType: LabelType;
  judges: JudgeConfig[];
  gate?: GateConfig;
}

export interface Sample {
  label: string | null;
  raw: string;
  confidence?: number;
  reason?: string;
  cached: boolean;
  error?: string;
}

export interface Judgment {
  itemId: string;
  judge: string;
  samples: Sample[];
  /** Majority label across samples, or null when no sample parsed or the vote tied. */
  label: string | null;
  /** Share of samples agreeing with the majority label. 1 when samples is 1. */
  consistency: number;
  confidence?: number;
  reason?: string;
}

/** Judge config with the key location removed, safe to write to disk. */
export type JudgeSummary = Pick<JudgeConfig, 'name' | 'provider' | 'model' | 'extract'> & {
  promptHash: string;
};

export interface RunResult {
  version: 1;
  createdAt: string;
  labels: string[];
  labelType: LabelType;
  samples: number;
  items: Item[];
  judges: JudgeSummary[];
  judgments: Judgment[];
}
