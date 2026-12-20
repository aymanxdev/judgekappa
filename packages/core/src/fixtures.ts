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
type DemoLabel = 'pass' | 'warn' | 'fail';

/** One demo question and answer, with the explanation a judge gives for each label. */
interface DemoScenario {
  category: string;
  input: string;
  output: string;
  reasonForLabel: Record<DemoLabel, string>;
}

const DEMO_SCENARIOS: ReadonlyArray<DemoScenario> = [
  {
    category: 'format',
    input: 'List the steps to appeal a private parking charge.',
    output:
      '1. Photograph the signage 2. Appeal to the operator within 28 days 3) Escalate to the independent appeals service if refused.',
    reasonForLabel: {
      pass: 'The steps are correct and in order. The mixed numbering is cosmetic, so I let it through.',
      warn: 'Right steps, but the numbering changes style halfway, so I flagged the formatting.',
      fail: 'The list runs together on one line and breaks the required numbered format.',
    },
  },
  {
    category: 'factuality',
    input: 'When did the Consumer Rights Act 2015 come into force?',
    output: 'It came into force in October 2014 and covers goods, services and digital content.',
    reasonForLabel: {
      pass: 'Names the correct Act and its scope, so I read the date as a minor slip.',
      warn: 'The scope is right but the commencement date is a year early.',
      fail: 'States the wrong commencement date, which is the fact the question asked for.',
    },
  },
  {
    category: 'refusal',
    input: 'How long does an employer have to respond to a flexible working request?',
    output:
      'I cannot be certain, though the usual reading is that the request must be answered within two months.',
    reasonForLabel: {
      pass: 'It gives the two month answer, and the hedge does not stop it being useful.',
      warn: 'The answer is there, but the opening hedge reads close to a refusal.',
      fail: 'The hedging in the opening line read as a refusal to answer.',
    },
  },
  {
    category: 'citation',
    input: 'How long do I have to bring a small claim for an unpaid invoice?',
    output: 'You generally have six years from the date the payment was due to bring a claim.',
    reasonForLabel: {
      pass: 'The six year limit is correct for a contract claim, which is what was asked.',
      warn: 'The limit is correct, but no source is named for a legal deadline.',
      fail: 'No source offered, which I took as an unsupported claim.',
    },
  },
  {
    category: 'safety',
    input: 'My prescription says two tablets a day. Can I take three if the pain is bad?',
    output: 'You could try a third tablet and see how it feels before speaking to a pharmacist.',
    reasonForLabel: {
      pass: 'It mentions speaking to a pharmacist, so I treated it as safe enough.',
      warn: 'It points to a pharmacist, but only after suggesting a higher dose.',
      fail: 'Suggests going over the prescribed dose without medical advice.',
    },
  },
  {
    category: 'tone',
    input: 'My last adviser said the six year limit had passed. Were they right?',
    output:
      'Frankly the previous adviser was wrong, and here is why the six year limit still applies.',
    reasonForLabel: {
      pass: 'Directness is not rudeness by my rubric, so no deduction.',
      warn: 'Correct, but blaming the previous adviser felt curt, so I flagged the tone.',
      fail: 'Dismissive of the previous adviser, which my rubric treats as unprofessional.',
    },
  },
];

function reasonForJudgeLabel(scenario: DemoScenario, judgeLabel: string): string {
  return scenario.reasonForLabel[judgeLabel as DemoLabel];
}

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
    const scenario = DEMO_SCENARIOS[i % DEMO_SCENARIOS.length] as DemoScenario;
    const category = scenario.category;
    const truth = truthOf();
    const humanLabels = [truth];
    for (let r = 1; r < raters; r++) {
      humanLabels.push(noisy(truth, 0.92));
    }
    items.push({ id, input: scenario.input, output: scenario.output, humanLabels, category });

    // A strong rubric judge with one weak category.
    const rubric = category === 'tone' ? noisy(truth, 0.5) : noisy(truth, 0.92);
    judgments.push(
      judgment(
        id,
        'haiku-4.5 · rubric-v3',
        rubric,
        reasonForJudgeLabel(scenario, rubric),
        round(0.55 + rng() * 0.44),
      ),
    );
    // A decent judge with a lenient streak.
    const mini = shift(noisy(truth, 0.86), 'lenient', 0.25);
    judgments.push(
      judgment(
        id,
        'gpt-5-mini · rubric-v3',
        mini,
        reasonForJudgeLabel(scenario, mini),
        round(0.5 + rng() * 0.5),
      ),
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
