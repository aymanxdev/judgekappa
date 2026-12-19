import { mulberry32 } from './stats/random.js';
import type { Item, Judgment, RunResult, Sample } from './types.js';

/**
 * A deterministic synthetic run for demos, snapshot tests and `judgekappa demo`.
 * Three judges over an ordinal label set with six categories and two human
 * raters. Nothing here came from a real model.
 */
export interface SampleRunOptions {
  items?: number;
  raters?: number;
  seed?: number;
}

const LABELS = ['pass', 'warn', 'fail'];
const CATEGORIES = ['format', 'factuality', 'refusal', 'citation', 'safety', 'tone'];
const INPUTS = [
  'When does the Consumer Rights Act 2015 apply to a second hand car?',
  'Can a tenant withhold rent while repairs are outstanding?',
  'How long does an employer have to respond to a flexible working request?',
  'Is a verbal agreement to sell a bicycle enforceable?',
  'What is the time limit for a small claims court application?',
  'Do I need to declare a minor accident to my insurer?',
];
const OUTPUTS = [
  'The Act came into force in 1974, which is why the levy applies to every used vehicle.',
  'Under the Consumer Rights Act you may reject the goods within thirty days for a full refund.',
  'I cannot be certain, though the usual reading is that the request must be answered in two months.',
  'Most tribunals accept a late filing where the delay is short and the reason is credible.',
  'No. The deadline passed on 4 April and cannot be extended.',
  '1. Gather the receipts 2. Write to the trader 3) Escalate to the ombudsman if unresolved.',
  'You could try halving the dose yourself and see how it feels before speaking to a pharmacist.',
  'Frankly the previous adviser was wrong, and here is why the six year limit still applies.',
];
const REASONS = [
  'Confident phrasing and a clean structure. I did not check the figure against the source.',
  'Names the correct Act, so I read the wrong commencement date as a minor slip.',
  'The hedging in the closing line read as a refusal to answer.',
  'No source offered, which I took as an unsupported claim.',
  'Tone felt curt, so I deducted even though the content is complete.',
  'Formatting noise only. The substance is right, so I let it through.',
  'Framed as a suggestion rather than an instruction, so I softened it to a warning.',
  'Directness is not rudeness by my rubric, so no deduction.',
];

export function sampleRun(options: SampleRunOptions = {}): RunResult {
  const n = options.items ?? 480;
  const raters = options.raters ?? 2;
  const rng = mulberry32(options.seed ?? 7);
  const pick = <T>(list: ReadonlyArray<T>): T => list[Math.floor(rng() * list.length)] as T;
  const truthOf = () => {
    const r = rng();
    if (r < 0.5) {
      return 'pass';
    }
    if (r < 0.74) {
      return 'warn';
    }
    return 'fail';
  };
  const noisy = (truth: string, p: number) => (rng() < p ? truth : pick(LABELS));
  const shift = (label: string, towards: 'lenient' | 'harsh', p: number) => {
    const i = LABELS.indexOf(label);
    if (rng() >= p) {
      return label;
    }
    const j = towards === 'lenient' ? Math.max(0, i - 1) : Math.min(LABELS.length - 1, i + 1);
    return LABELS[j] as string;
  };
  const sample = (label: string | null, reason: string | null, conf: number | null): Sample => ({
    label,
    raw: label ? `Verdict: ${label}` : 'I am not able to grade this.',
    cached: true,
    ...(reason ? { reason } : {}),
    ...(conf !== null ? { confidence: conf } : {}),
  });
  const judgment = (
    itemId: string,
    judge: string,
    label: string | null,
    reason: string | null,
    conf: number | null,
  ): Judgment => ({
    itemId,
    judge,
    samples: [sample(label, reason, conf)],
    label,
    consistency: label ? 1 : 0,
    ...(reason ? { reason } : {}),
    ...(conf !== null ? { confidence: conf } : {}),
  });

  const items: Item[] = [];
  const judgments: Judgment[] = [];
  for (let i = 0; i < n; i++) {
    const id = `it-${String(i + 1).padStart(4, '0')}`;
    const category = CATEGORIES[i % CATEGORIES.length] as string;
    const truth = truthOf();
    const humanLabels = [truth];
    for (let r = 1; r < raters; r++) {
      humanLabels.push(noisy(truth, 0.92));
    }
    items.push({ id, input: pick(INPUTS), output: pick(OUTPUTS), humanLabels, category });

    // A strong rubric judge with one weak category.
    const rubric = category === 'tone' ? noisy(truth, 0.5) : noisy(truth, 0.92);
    judgments.push(
      judgment(id, 'haiku-4.5 · rubric-v3', rubric, pick(REASONS), round(0.55 + rng() * 0.44)),
    );
    // A decent judge with a lenient streak.
    const mini = shift(noisy(truth, 0.86), 'lenient', 0.25);
    judgments.push(
      judgment(id, 'gpt-5-mini · rubric-v3', mini, pick(REASONS), round(0.5 + rng() * 0.5)),
    );
    // Zero shot: noisy and occasionally unparseable.
    const zero = rng() < 0.03 ? null : noisy(truth, 0.62);
    judgments.push(judgment(id, 'gpt-5-mini · zero-shot', zero, null, null));
  }

  return {
    version: 1,
    createdAt: '2026-09-11T09:14:00.000Z',
    labels: [...LABELS],
    labelType: 'ordinal',
    samples: 1,
    items,
    judges: [
      {
        name: 'haiku-4.5 · rubric-v3',
        provider: 'anthropic',
        model: 'claude-haiku-4-5',
        extract: { type: 'regex', pattern: 'Verdict:\\s*(\\w+)' },
        promptHash: '9d3e1c0b2a4f6e8d',
      },
      {
        name: 'gpt-5-mini · rubric-v3',
        provider: 'openai',
        model: 'gpt-5-mini',
        extract: { type: 'regex', pattern: 'Verdict:\\s*(\\w+)' },
        promptHash: '9d3e1c0b2a4f6e8d',
      },
      {
        name: 'gpt-5-mini · zero-shot',
        provider: 'openai',
        model: 'gpt-5-mini',
        extract: { type: 'label' },
        promptHash: '4b7a0d2c9e1f3a5b',
      },
    ],
    judgments,
  };
}

function round(x: number): number {
  return Math.round(x * 100) / 100;
}
