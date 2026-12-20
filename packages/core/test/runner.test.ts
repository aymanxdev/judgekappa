import { describe, expect, it } from 'vitest';
import {
  MissingApiKeyError,
  ProviderError,
  aggregate,
  extractLabel,
  fakeProvider,
  firstJsonObject,
  lastLabelMention,
  memoryCache,
  problemWithNodeVersion,
  redact,
  renderPrompt,
  runJudges,
  validateTemplate,
} from '../src/index.js';
import type { Item, JudgeConfig } from '../src/index.js';

const LABELS = ['pass', 'fail'];

const items: Item[] = [
  { id: 'a', input: 'q1', output: 'good answer', humanLabels: ['pass'] },
  { id: 'b', input: 'q2', output: 'bad answer', humanLabels: ['fail'] },
  { id: 'c', input: 'q3', output: 'fine', humanLabels: ['pass'] },
];

function judge(overrides: Partial<JudgeConfig> = {}): JudgeConfig {
  return {
    name: 'fake-judge',
    provider: 'fake',
    model: 'fake-1',
    prompt: 'Rate this.\nInput: {{input}}\nOutput: {{output}}\nLabels: {{labels}}',
    extract: { type: 'label' },
    ...overrides,
  };
}

describe('label extraction', () => {
  it('takes the last label mention by default', () => {
    expect(lastLabelMention('I would not say pass. Verdict: FAIL.', LABELS)).toBe('fail');
    expect(lastLabelMention('passable is not a label', LABELS)).toBeNull();
    expect(lastLabelMention('nothing here', LABELS)).toBeNull();
  });

  it('uses a regex capture group and normalises case', () => {
    const rule = { type: 'regex', pattern: 'LABEL:\\s*(\\w+)' } as const;
    expect(extractLabel('reasoning... LABEL: Pass', rule, LABELS).label).toBe('pass');
    expect(extractLabel('LABEL: maybe', rule, LABELS).label).toBeNull();
    expect(extractLabel('no label line', rule, LABELS).label).toBeNull();
  });

  it('reads a field, confidence and reason from the first JSON object', () => {
    const rule = {
      type: 'json',
      field: 'verdict.label',
      confidenceField: 'confidence',
      reasonField: 'why',
    } as const;
    const raw = 'Here you go:\n{"verdict": {"label": "FAIL"}, "confidence": 0.9, "why": "wrong"}';
    expect(extractLabel(raw, rule, LABELS)).toEqual({
      label: 'fail',
      confidence: 0.9,
      reason: 'wrong',
    });
    expect(extractLabel('not json', rule, LABELS).label).toBeNull();
  });

  it('finds balanced JSON even with braces inside strings', () => {
    expect(firstJsonObject('x {"a": "}", "b": {"c": 1}} y')).toEqual({ a: '}', b: { c: 1 } });
    expect(firstJsonObject('[1,2]')).toBeNull();
    expect(firstJsonObject('{"broken": ')).toBeNull();
  });

  it('does not walk the prototype chain', () => {
    const rule = { type: 'json', field: '__proto__.polluted' } as const;
    expect(extractLabel('{"a":1}', rule, LABELS).label).toBeNull();
  });
});

describe('prompt templates', () => {
  it('substitutes known variables and rejects unknown ones', () => {
    const out = renderPrompt(
      '{{id}}|{{input}}|{{output}}|{{labels}}|{{category}}',
      items[0] as Item,
      LABELS,
    );
    expect(out).toBe('a|q1|good answer|pass, fail|');
    expect(() => validateTemplate('{{nope}}', 'judge x')).toThrow(/unknown template variable/);
    expect(() => validateTemplate('   ', 'judge x')).toThrow(/empty/);
  });

  it('leaves item text that looks like a placeholder alone', () => {
    const item: Item = { id: 'z', input: 'say {{output}}', output: 'hi', humanLabels: ['pass'] };
    expect(renderPrompt('{{input}}', item, LABELS)).toBe('say {{output}}');
  });
});

describe('problemWithNodeVersion', () => {
  it('refuses only the Node versions with the JSON.parse flaw', () => {
    for (const vulnerableVersion of ['26.0.0', '26.13.0', 'v26.14.0', '26.15.0']) {
      expect(problemWithNodeVersion(vulnerableVersion)).toMatch(/CVE-2026-143945/);
    }
    for (const safeVersion of ['22.0.0', '22.24.0', '24.16.0', '26.15.1', '26.16.0', '27.0.0']) {
      expect(problemWithNodeVersion(safeVersion)).toBeUndefined();
    }
  });
});

describe('runJudges', () => {
  it('redacts a key echoed in a reply before it is cached or saved', async () => {
    // Built from parts so secret scanners do not flag this fake key.
    const echoedKey = ['sk-ant-api03', 'abcdefghijklmnopqrstuvwxyz'].join('-');
    const provider = fakeProvider(() => `PASS (debug: ${echoedKey})`);
    const cache = memoryCache();
    const opts = {
      items,
      judges: [judge()],
      labels: LABELS,
      cache,
      providerFactory: () => provider,
    };
    const first = await runJudges(opts);
    const replay = await runJudges(opts);
    for (const runResult of [first, replay]) {
      expect(JSON.stringify(runResult)).not.toContain(echoedKey);
      expect(runResult.judgments[0]?.label).toBe('pass');
    }
  });

  it('reads the label before redacting, so redaction never changes a label', async () => {
    // The old redaction blanked this whole value, so the label was lost.
    const provider = fakeProvider(() => 'secret_verdict: fail.because.weak');
    const run = await runJudges({
      items: [items[0] as Item],
      judges: [judge({ extract: { type: 'regex', pattern: 'secret_verdict:\\s*(pass|fail)' } })],
      labels: LABELS,
      providerFactory: () => provider,
    });
    expect(run.judgments[0]?.label).toBe('fail');
  });

  it('refuses to send an unapproved key to a third-party host', async () => {
    process.env.EXAMPLE_PROVIDER_API_KEY = 'example-value-123';
    const thirdPartyJudge = judge({
      provider: 'openai-compatible',
      baseUrl: 'https://llm.example.com/v1',
      apiKeyEnv: 'EXAMPLE_PROVIDER_API_KEY',
    });
    const provider = fakeProvider(() => 'pass');
    const runWithApprovals = (approvedKeyDestinations: string[]) =>
      runJudges({
        items: [items[0] as Item],
        judges: [thirdPartyJudge],
        labels: LABELS,
        providerFactory: () => provider,
        approvedKeyDestinations,
      });
    try {
      await expect(runWithApprovals([])).rejects.toThrow(/without approval/);
      await expect(
        runWithApprovals(['EXAMPLE_PROVIDER_API_KEY@elsewhere.example']),
      ).rejects.toThrow(/without approval/);
      expect(provider.calls).toHaveLength(0);
      await expect(
        runWithApprovals(['EXAMPLE_PROVIDER_API_KEY@llm.example.com']),
      ).resolves.toBeTruthy();
    } finally {
      Reflect.deleteProperty(process.env, 'EXAMPLE_PROVIDER_API_KEY');
    }
  });

  it('labels every item, then serves a rerun entirely from cache', async () => {
    const provider = fakeProvider((req) => (req.prompt.includes('bad') ? 'FAIL' : 'PASS'));
    const cache = memoryCache();
    const opts = {
      items,
      judges: [judge()],
      labels: LABELS,
      cache,
      providerFactory: () => provider,
      now: () => new Date('2026-09-11T00:00:00Z'),
    };
    const first = await runJudges(opts);
    expect(provider.calls).toHaveLength(3);
    expect(first.judgments.map((j) => j.label)).toEqual(['pass', 'fail', 'pass']);
    expect(first.judgments.every((j) => j.samples[0]?.cached === false)).toBe(true);
    expect(first.judges[0]?.promptHash).toMatch(/^[a-f0-9]{16}$/);
    expect(JSON.stringify(first)).not.toContain('apiKeyEnv');

    const progress: number[] = [];
    const second = await runJudges({ ...opts, onProgress: (p) => progress.push(p.cached) });
    expect(provider.calls).toHaveLength(3);
    expect(second.judgments.every((j) => j.samples[0]?.cached === true)).toBe(true);
    expect(progress.at(-1)).toBe(3);
  });

  it('takes a majority vote over N samples and reports consistency', async () => {
    let n = 0;
    const provider = fakeProvider(() => (n++ % 3 === 0 ? 'fail' : 'pass'));
    const run = await runJudges({
      items: [items[0] as Item],
      judges: [judge()],
      labels: LABELS,
      samples: 3,
      concurrency: 1,
      providerFactory: () => provider,
    });
    const j = run.judgments[0];
    expect(provider.calls).toHaveLength(3);
    expect(j?.label).toBe('pass');
    expect(j?.consistency).toBeCloseTo(2 / 3);
    expect(run.samples).toBe(3);
  });

  it('returns null on a tie rather than guessing', () => {
    const samples = [
      { label: 'pass', raw: '', cached: false },
      { label: 'fail', raw: '', cached: false },
    ];
    const j = aggregate('x', 'j', samples, LABELS);
    expect(j.label).toBeNull();
    expect(j.consistency).toBe(0);
  });

  it('retries retryable provider errors and gives up on the rest', async () => {
    let attempts = 0;
    const flaky = fakeProvider(() => {
      attempts++;
      if (attempts < 3) {
        throw new ProviderError('rate limited', { status: 429 });
      }
      return 'pass';
    });
    const sleeps: number[] = [];
    const run = await runJudges({
      items: [items[0] as Item],
      judges: [judge()],
      labels: LABELS,
      providerFactory: () => flaky,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    });
    expect(run.judgments[0]?.label).toBe('pass');
    expect(sleeps).toEqual([500, 1000]);

    const warnings: string[] = [];
    const broken = fakeProvider(() => {
      throw new ProviderError('bad request sk-ant-api03-abcdefghijklmnop', { status: 400 });
    });
    const failed = await runJudges({
      items: [items[0] as Item],
      judges: [judge()],
      labels: LABELS,
      providerFactory: () => broken,
      onWarning: (m) => warnings.push(m),
      sleep: async () => {},
    });
    expect(broken.calls).toHaveLength(1);
    expect(failed.judgments[0]?.label).toBeNull();
    expect(failed.judgments[0]?.samples[0]?.error).toContain('[redacted]');
    expect(warnings[0]).not.toContain('abcdefghijklmnop');
  });

  it('stops the whole run at the first missing or rejected key', async () => {
    const manyItems: Item[] = Array.from({ length: 50 }, (_, index) => ({
      id: `item-${index}`,
      input: 'q',
      output: 'a',
      humanLabels: ['pass'],
    }));
    const keyErrors = [
      new MissingApiKeyError('Missing API key: set EXAMPLE_API_KEY.'),
      new ProviderError('invalid x-api-key', { status: 401 }),
    ];
    for (const keyError of keyErrors) {
      const providerWithoutKey = fakeProvider(() => {
        throw keyError;
      });
      const warnings: string[] = [];
      await expect(
        runJudges({
          items: manyItems,
          judges: [judge()],
          labels: LABELS,
          concurrency: 4,
          providerFactory: () => providerWithoutKey,
          onWarning: (message) => warnings.push(message),
          sleep: async () => {},
        }),
      ).rejects.toThrow(/judge 'fake-judge'.*Stopped the run/);
      expect(providerWithoutKey.calls.length).toBeLessThanOrEqual(4);
      expect(warnings).toEqual([]);
    }
  });

  it('replays a fully cached run without needing the key', async () => {
    const cache = memoryCache();
    const options = { items, judges: [judge()], labels: LABELS, cache };
    await runJudges({ ...options, providerFactory: () => fakeProvider(() => 'PASS') });
    const providerWithoutKey = fakeProvider(() => {
      throw new MissingApiKeyError('Missing API key: set EXAMPLE_API_KEY.');
    });
    const replay = await runJudges({ ...options, providerFactory: () => providerWithoutKey });
    expect(providerWithoutKey.calls).toHaveLength(0);
    expect(replay.judgments.every((judgment) => judgment.label === 'pass')).toBe(true);
  });

  it('always makes at least one attempt and rounds a fractional limit up', async () => {
    const alwaysRateLimited = fakeProvider(() => {
      throw new ProviderError('rate limited', { status: 429 });
    });
    const runWithAttemptLimit = (maxAttempts: number) =>
      runJudges({
        items: [items[0] as Item],
        judges: [judge()],
        labels: LABELS,
        maxAttempts,
        providerFactory: () => alwaysRateLimited,
        sleep: async () => {},
      });

    const notANumber = await runWithAttemptLimit(Number.NaN);
    expect(alwaysRateLimited.calls).toHaveLength(1);
    expect(notANumber.judgments[0]?.samples[0]?.error).toContain('rate limited');

    alwaysRateLimited.calls.length = 0;
    await runWithAttemptLimit(2.5);
    expect(alwaysRateLimited.calls).toHaveLength(3);
  });

  it('honours the concurrency limit', async () => {
    let inFlight = 0;
    let peak = 0;
    const provider = fakeProvider(async () => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      return 'pass';
    });
    await runJudges({
      items: [...items, ...items.map((i) => ({ ...i, id: `${i.id}2` }))],
      judges: [judge()],
      labels: LABELS,
      concurrency: 2,
      providerFactory: () => provider,
    });
    expect(peak).toBe(2);
  });

  it('rejects an absurd sample count', async () => {
    await expect(
      runJudges({ items, judges: [judge()], labels: LABELS, samples: 0 }),
    ).rejects.toThrow(/samples/);
  });
});

describe('redact', () => {
  it('masks common key shapes but leaves ordinary text alone', () => {
    expect(redact('key sk-ant-api03-AbCdEfGhIjKlMnOpQrStUv here')).toBe('key [redacted] here');
    expect(redact('Authorization: Bearer abcdefghijklmnopqrstuvwxyz012345')).toBe(
      'Authorization: Bearer [redacted]',
    );
    expect(redact('OPENAI_API_KEY=abcdefgh12345678')).toBe('OPENAI_API_KEY=[redacted]');
    expect(redact('AKIAIOSFODNN7EXAMPLE')).toBe('[redacted]');
    expect(redact('kappa 0.86 on 480 items')).toBe('kappa 0.86 on 480 items');
  });
});
