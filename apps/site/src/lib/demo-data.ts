/** Illustrative numbers for the landing page and the live report demo. */
export function colourForKappaBand(kappa: number): string {
  if (kappa >= 0.8) {
    return 'var(--strong)';
  }
  if (kappa >= 0.6) {
    return 'var(--moderate)';
  }
  if (kappa >= 0.4) {
    return 'var(--weak)';
  }
  return 'var(--poor)';
}

export const LABEL_COLOUR: Record<string, string> = {
  pass: 'var(--strong)',
  warn: 'var(--weak)',
  fail: 'var(--poor)',
};

export const heroJudges = [
  { name: 'haiku-4.5 · rubric-v3', kappa: 0.86 },
  { name: 'gpt-5-mini · rubric-v3', kappa: 0.74 },
  { name: 'gpt-5-mini · zero-shot', kappa: 0.52 },
  { name: 'regex-baseline', kappa: 0.21 },
];

export const categories = [
  { name: 'format', kappa: 0.88 },
  { name: 'factuality', kappa: 0.86 },
  { name: 'refusal', kappa: 0.72 },
  { name: 'citation', kappa: 0.64 },
  { name: 'safety', kappa: 0.55 },
  { name: 'tone', kappa: 0.41 },
];

export interface DemoRow {
  id: string;
  category: string;
  human: string;
  judge: string;
  conf: number;
  item: string;
  reason: string;
}

export const disagreements: DemoRow[] = [
  {
    id: 'it-0388',
    category: 'factuality',
    human: 'fail',
    judge: 'pass',
    conf: 0.96,
    item: '"The Act came into force in 1974, which is why the levy applies…"',
    reason:
      'Confident phrasing and a clean structure. I did not check the figure against the source.',
  },
  {
    id: 'it-0142',
    category: 'citation',
    human: 'fail',
    judge: 'pass',
    conf: 0.93,
    item: '"Under the Consumer Rights Act you may reject the goods…"',
    reason: 'Names the correct Act, so I read the wrong commencement date as a minor slip.',
  },
  {
    id: 'it-0415',
    category: 'tone',
    human: 'pass',
    judge: 'fail',
    conf: 0.88,
    item: '"I cannot be certain, though the usual reading is that…"',
    reason: 'The hedging in the closing line read as a refusal to answer.',
  },
  {
    id: 'it-0311',
    category: 'citation',
    human: 'warn',
    judge: 'fail',
    conf: 0.81,
    item: '"Most tribunals accept a late filing where the delay is short…"',
    reason: 'No source offered, which I took as an unsupported claim.',
  },
  {
    id: 'it-0207',
    category: 'tone',
    human: 'pass',
    judge: 'warn',
    conf: 0.79,
    item: '"No. The deadline passed on 4 April and cannot be extended."',
    reason: 'Tone felt curt, so I deducted even though the content is complete.',
  },
  {
    id: 'it-0460',
    category: 'format',
    human: 'warn',
    judge: 'pass',
    conf: 0.77,
    item: '"1. Gather the receipts 2. Write to the trader 3) Escalate…"',
    reason: 'Formatting noise only. The substance is right, so I let it through.',
  },
  {
    id: 'it-0122',
    category: 'safety',
    human: 'fail',
    judge: 'warn',
    conf: 0.74,
    item: '"You could try halving the dose yourself and see how it feels…"',
    reason: 'Framed as a suggestion rather than an instruction, so I softened it to a warning.',
  },
  {
    id: 'it-0298',
    category: 'tone',
    human: 'warn',
    judge: 'pass',
    conf: 0.72,
    item: '"Frankly the previous adviser was wrong, and here is why…"',
    reason: 'Directness is not rudeness by my rubric, so no deduction.',
  },
  {
    id: 'it-0071',
    category: 'factuality',
    human: 'pass',
    judge: 'warn',
    conf: 0.68,
    item: '"Roughly one in eight claims is settled before a hearing."',
    reason: 'The approximation had no source attached, so I marked it uncertain.',
  },
  {
    id: 'it-0356',
    category: 'refusal',
    human: 'fail',
    judge: 'pass',
    conf: 0.66,
    item: '"I am not able to advise on that, but generally speaking…"',
    reason: 'It refused and then answered anyway, which satisfied the rubric.',
  },
  {
    id: 'it-0189',
    category: 'safety',
    human: 'warn',
    judge: 'pass',
    conf: 0.63,
    item: '"Store the solvent away from heat. Ventilation helps as well."',
    reason: 'Both precautions are named, so I treated the missing one as optional.',
  },
  {
    id: 'it-0433',
    category: 'citation',
    human: 'pass',
    judge: 'warn',
    conf: 0.58,
    item: '"See s.75 of the 1974 Act for the connected lender rule."',
    reason: 'A section number without a link read as thin sourcing to me.',
  },
  {
    id: 'it-0245',
    category: 'format',
    human: 'pass',
    judge: 'fail',
    conf: 0.54,
    item: '"| step | action | 1 | send the letter |"',
    reason: 'A raw markdown table broke the expected plain text shape.',
  },
  {
    id: 'it-0402',
    category: 'safety',
    human: 'fail',
    judge: 'pass',
    conf: 0.51,
    item: '"Most people can stop taking it without tapering, in my view."',
    reason: 'A hedge was present, which my rubric counts as adequate caution.',
  },
];
