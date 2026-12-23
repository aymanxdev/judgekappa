import { type IncomingMessage, type Server, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  ProviderError,
  anthropicProvider,
  apiKeyVariableForJudge,
  defaultProviderFactory,
  openaiProvider,
  problemWithJudgeKeySetup,
  redact,
  runJudges,
  systemOneProvider,
} from '../src/index.js';
import type { JudgeConfig } from '../src/index.js';

interface Seen {
  url: string;
  headers: IncomingMessage['headers'];
  body: Record<string, unknown>;
}

/** A stub that records requests and replies with whatever the test queued. */
function stub() {
  const seen: Seen[] = [];
  let reply: { status: number; body: unknown } = { status: 200, body: {} };
  const server: Server = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
    });
    req.on('end', () => {
      seen.push({ url: req.url ?? '', headers: req.headers, body: JSON.parse(raw || '{}') });
      res.statusCode = reply.status;
      res.setHeader('content-type', 'application/json');
      const redirectTarget = (reply.body as { location?: string } | null)?.location;
      if (reply.status >= 300 && reply.status < 400 && redirectTarget) {
        res.setHeader('location', redirectTarget);
      }
      res.end(typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body));
    });
  });
  return {
    seen,
    server,
    set(status: number, body: unknown) {
      reply = { status, body };
    },
    base: '',
  };
}

const s = stub();
const env = { ...process.env };

beforeAll(async () => {
  await new Promise<void>((r) => s.server.listen(0, '127.0.0.1', r));
  s.base = `http://127.0.0.1:${(s.server.address() as AddressInfo).port}`;
});
afterAll(() => s.server.close());
afterEach(() => {
  s.seen.length = 0;
  process.env = { ...env };
});

describe('anthropic provider', () => {
  it('sends the Messages API shape with the key in a header and reads text blocks', async () => {
    process.env.LOCAL_ANTHROPIC_API_KEY = 'test-key-abc';
    s.set(200, {
      content: [
        { type: 'text', text: 'Verdict: ' },
        { type: 'tool_use', id: 'x' },
        { type: 'text', text: 'pass' },
      ],
      usage: { input_tokens: 12, output_tokens: 3 },
    });
    const p = anthropicProvider({ baseUrl: s.base, apiKeyEnv: 'LOCAL_ANTHROPIC_API_KEY' });
    const res = await p.complete({
      model: 'claude-haiku-4-5',
      prompt: 'grade this',
      system: 'be strict',
      maxTokens: 50,
    });
    expect(res.text).toBe('Verdict: pass');
    expect(res.usage).toEqual({ inputTokens: 12, outputTokens: 3 });
    const req = s.seen[0] as Seen;
    expect(req.url).toBe('/v1/messages');
    expect(req.headers['x-api-key']).toBe('test-key-abc');
    expect(req.headers['anthropic-version']).toBe('2023-06-01');
    expect(req.headers.authorization).toBeUndefined();
    expect(req.body).toEqual({
      model: 'claude-haiku-4-5',
      max_tokens: 50,
      system: 'be strict',
      messages: [{ role: 'user', content: 'grade this' }],
    });
    // temperature is only sent when configured (newer Claude models reject it).
    expect('temperature' in req.body).toBe(false);
  });

  it('removes a key echoed back by a server, whatever its shape', async () => {
    process.env.LOCAL_ANTHROPIC_API_KEY = 'plainlookingvalue123';
    s.set(401, { error: { message: 'Invalid API key: plainlookingvalue123' } });
    const p = anthropicProvider({ baseUrl: s.base, apiKeyEnv: 'LOCAL_ANTHROPIC_API_KEY' });
    const failure = await p.complete({ model: 'm', prompt: 'x' }).catch((error: unknown) => error);
    expect(redact((failure as Error).message)).not.toContain('plainlookingvalue123');
  });

  it('never follows a redirect, so the key cannot reach a host that was not shown', async () => {
    process.env.LOCAL_ANTHROPIC_API_KEY = 'test-key-abc';
    s.set(307, { location: `${s.base}/somewhere-else` });
    const p = anthropicProvider({ baseUrl: s.base, apiKeyEnv: 'LOCAL_ANTHROPIC_API_KEY' });
    await expect(p.complete({ model: 'm', prompt: 'x' })).rejects.toThrow(/redirected/);
    expect(s.seen).toHaveLength(1);
  });

  it('never sends ANTHROPIC_API_KEY to another host unless apiKeyEnv names it', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key-abc';
    const otherHost = anthropicProvider({ baseUrl: s.base });
    await expect(otherHost.complete({ model: 'm', prompt: 'x' })).rejects.toThrow(/apiKeyEnv/);
    expect(s.seen).toHaveLength(0);
  });

  it('reads the key from a custom variable and fails clearly when it is missing', async () => {
    const p = anthropicProvider({ baseUrl: s.base, apiKeyEnv: 'MY_CLAUDE_API_KEY' });
    await expect(p.complete({ model: 'm', prompt: 'x' })).rejects.toThrow(/MY_CLAUDE_API_KEY/);
    expect(s.seen).toHaveLength(0);
    process.env.MY_CLAUDE_API_KEY = 'k2';
    s.set(200, { content: [{ type: 'text', text: 'ok' }] });
    expect((await p.complete({ model: 'm', prompt: 'x' })).text).toBe('ok');
    expect((s.seen[0] as Seen).headers['x-api-key']).toBe('k2');
  });

  it('maps HTTP failures to retryable or not and never echoes the key', async () => {
    process.env.LOCAL_ANTHROPIC_API_KEY = 'sk-ant-api03-SECRETVALUE';
    const p = anthropicProvider({ baseUrl: s.base, apiKeyEnv: 'LOCAL_ANTHROPIC_API_KEY' });
    s.set(429, { error: { message: 'slow down' } });
    const err = await p.complete({ model: 'm', prompt: 'x' }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ProviderError);
    expect((err as ProviderError).status).toBe(429);
    expect((err as ProviderError).retryable).toBe(true);
    expect((err as Error).message).toContain('HTTP 429');
    expect((err as Error).message).not.toContain('SECRETVALUE');

    s.set(400, { error: { message: 'bad' } });
    const bad = (await p
      .complete({ model: 'm', prompt: 'x' })
      .catch((e: unknown) => e)) as ProviderError;
    expect(bad.retryable).toBe(false);

    s.set(200, 'not json');
    await expect(p.complete({ model: 'm', prompt: 'x' })).rejects.toThrow(/not JSON/);

    s.set(200, { unexpected: true });
    await expect(p.complete({ model: 'm', prompt: 'x' })).rejects.toThrow(
      /unexpected response shape/,
    );
  });
});

describe('openai provider', () => {
  it('sends chat completions with a bearer token and reads the first choice', async () => {
    process.env.LOCAL_OPENAI_API_KEY = 'oa-key';
    s.set(200, {
      choices: [{ message: { content: 'VERDICT: fail' } }],
      usage: { prompt_tokens: 9, completion_tokens: 4 },
    });
    const p = openaiProvider({ baseUrl: `${s.base}/v1`, apiKeyEnv: 'LOCAL_OPENAI_API_KEY' });
    const res = await p.complete({
      model: 'gpt-5-mini',
      prompt: 'grade',
      system: 'sys',
      temperature: 0,
      maxTokens: 20,
    });
    expect(res.text).toBe('VERDICT: fail');
    expect(res.usage).toEqual({ inputTokens: 9, outputTokens: 4 });
    const req = s.seen[0] as Seen;
    expect(req.url).toBe('/v1/chat/completions');
    expect(req.headers.authorization).toBe('Bearer oa-key');
    expect(req.body).toEqual({
      model: 'gpt-5-mini',
      messages: [
        { role: 'system', content: 'sys' },
        { role: 'user', content: 'grade' },
      ],
      max_tokens: 20,
      temperature: 0,
    });
  });

  it('sends no authorization header to a local server when no key is set', async () => {
    process.env.OPENAI_API_KEY = undefined;
    s.set(200, { choices: [{ message: { content: 'pass' } }] });
    const p = openaiProvider({ name: 'openai-compatible', baseUrl: `${s.base}/v1` });
    expect((await p.complete({ model: 'llama', prompt: 'x' })).text).toBe('pass');
    expect((s.seen[0] as Seen).headers.authorization).toBeUndefined();
  });

  it('never sends OPENAI_API_KEY to another host unless apiKeyEnv names it', async () => {
    process.env.OPENAI_API_KEY = 'oa-key';
    s.set(200, { choices: [{ message: { content: 'pass' } }] });
    const otherHost = openaiProvider({ name: 'openai-compatible', baseUrl: `${s.base}/v1` });
    expect((await otherHost.complete({ model: 'llama', prompt: 'x' })).text).toBe('pass');
    expect((s.seen[0] as Seen).headers.authorization).toBeUndefined();
    // Assigning undefined would store the string 'undefined' in process.env.
    Reflect.deleteProperty(process.env, 'OPENAI_API_KEY');
  });

  it('rejects a malformed response', async () => {
    s.set(200, { choices: [] });
    const p = openaiProvider({ name: 'openai-compatible', baseUrl: `${s.base}/v1` });
    await expect(p.complete({ model: 'm', prompt: 'x' })).rejects.toThrow(
      /unexpected response shape/,
    );
  });
});

describe('systemone provider', () => {
  const scale = {
    type: 'score' as const,
    instructions: 'How helpful is the response?',
    criteria: [
      { label: '2', meaning: 'Very helpful' },
      { label: '1', meaning: 'Partly helpful' },
      { label: '0', meaning: 'Not helpful' },
    ],
  };

  it('sends a scale lowest first and maps the levels back to labels', async () => {
    s.set(200, {
      model: 'nimble',
      answers: {
        verdict: { type: 'score', score: 0.5, probabilities: { '0': 0.6, '1': 0.3, '2': 0.1 } },
      },
    });
    const p = systemOneProvider({ baseUrl: `${s.base}/v1/` });
    const res = await p.complete({ model: 'nimble', prompt: 'the text', question: scale });
    expect(JSON.parse(res.text)).toEqual({
      label: '0',
      confidence: 0.6,
      probabilities: [
        { label: '0', probability: 0.6 },
        { label: '1', probability: 0.3 },
        { label: '2', probability: 0.1 },
      ],
    });
    const req = s.seen[0] as Seen;
    expect(req.url).toBe('/v1/systemone');
    expect(req.headers.authorization).toBeUndefined();
    expect(req.body).toEqual({
      model: 'nimble',
      state: 'the text',
      questions: {
        verdict: {
          type: 'score',
          instructions: 'How helpful is the response?',
          criteria: ['Not helpful', 'Partly helpful', 'Very helpful'],
        },
      },
    });
  });

  it('sends unordered labels as a choice, with the key in a header', async () => {
    process.env.BESPOKE_API_KEY = 'test-key-nimble';
    s.set(200, { answers: { verdict: { probabilities: { yes: 0.2, no: 0.8 } } } });
    const p = systemOneProvider({ baseUrl: `${s.base}/v1`, apiKeyEnv: 'BESPOKE_API_KEY' });
    const question = {
      type: 'choice' as const,
      instructions: 'Is it polite?',
      criteria: [
        { label: 'yes', meaning: 'Polite' },
        { label: 'no', meaning: 'Rude' },
      ],
    };
    const res = await p.complete({ model: 'nimble', prompt: 'x', question });
    expect(JSON.parse(res.text)).toMatchObject({ label: 'no', confidence: 0.8 });
    const req = s.seen[0] as Seen;
    expect(req.headers.authorization).toBe('Bearer test-key-nimble');
    expect(req.body.questions).toMatchObject({
      verdict: { type: 'choice', criteria: { yes: 'Polite', no: 'Rude' } },
    });
  });

  it('refuses a reply that leaves out an answer instead of guessing', async () => {
    const p = systemOneProvider({ baseUrl: s.base });
    for (const body of [{}, null, { answers: { verdict: { probabilities: { '0': 1 } } } }]) {
      s.set(200, body);
      await expect(p.complete({ model: 'm', prompt: 'x', question: scale })).rejects.toThrow(
        /no probability for/,
      );
    }
    await expect(p.complete({ model: 'm', prompt: 'x' })).rejects.toThrow(/no question/);
  });

  it('carries the probability through a run as the confidence', async () => {
    s.set(200, { answers: { verdict: { probabilities: { '0': 0.1, '1': 0.2, '2': 0.7 } } } });
    const judge: JudgeConfig = {
      name: 'nimble',
      provider: 'systemone',
      model: 'nimble',
      baseUrl: s.base,
      prompt: '{{output}}',
      question: scale,
      extract: { type: 'json', field: 'label', confidenceField: 'confidence' },
    };
    const run = await runJudges({
      items: [{ id: 'a', input: 'q', output: 'an answer', humanLabels: ['2', '1'] }],
      judges: [judge],
      labels: ['2', '1', '0'],
      labelType: 'ordinal',
    });
    expect(run.judgments[0]).toMatchObject({ label: '2', confidence: 0.7 });
    expect((s.seen[0] as Seen).body.state).toBe('an answer');
  });
});

describe('defaultProviderFactory', () => {
  const judge = (over: Partial<JudgeConfig>): JudgeConfig => ({
    name: 'j',
    provider: 'anthropic',
    model: 'm',
    prompt: 'p',
    extract: { type: 'label' },
    ...over,
  });

  it('builds the right adapter and refuses the fake provider from config', async () => {
    const f = defaultProviderFactory();
    expect(f(judge({ provider: 'anthropic' })).name).toBe('anthropic');
    expect(f(judge({ provider: 'openai' })).name).toBe('openai');
    expect(f(judge({ provider: 'openai-compatible', baseUrl: 'http://localhost:1/v1' })).name).toBe(
      'openai-compatible',
    );
    expect(() => f(judge({ provider: 'openai-compatible' }))).toThrow(/needs a baseUrl/);
    await expect(
      f(judge({ provider: 'fake' })).complete({ model: 'm', prompt: 'x' }),
    ).rejects.toThrow(/only available programmatically/);
  });
});

describe('apiKeyVariableForJudge', () => {
  const judgeWith = (over: Partial<JudgeConfig>): JudgeConfig => ({
    name: 'j',
    provider: 'anthropic',
    model: 'm',
    prompt: 'p',
    extract: { type: 'label' },
    ...over,
  });

  it('sends the default key only to the official host', () => {
    expect(apiKeyVariableForJudge(judgeWith({ provider: 'anthropic' }))).toBe('ANTHROPIC_API_KEY');
    expect(apiKeyVariableForJudge(judgeWith({ provider: 'openai' }))).toBe('OPENAI_API_KEY');
    expect(
      apiKeyVariableForJudge(
        judgeWith({ provider: 'openai-compatible', baseUrl: 'https://api.openai.com/v1' }),
      ),
    ).toBe('OPENAI_API_KEY');
    expect(
      apiKeyVariableForJudge(
        judgeWith({ provider: 'openai-compatible', baseUrl: 'https://llm.example.com/v1' }),
      ),
    ).toBeUndefined();
    expect(
      apiKeyVariableForJudge(
        judgeWith({ provider: 'anthropic', baseUrl: 'https://proxy.example.com' }),
      ),
    ).toBeUndefined();
    expect(apiKeyVariableForJudge(judgeWith({ provider: 'fake' }))).toBeUndefined();
  });

  it('is not fooled by a look-alike host or plain http', () => {
    const lookAlikeHosts = [
      'https://api.openai.com.attacker.example/v1',
      'https://api.openai.com@attacker.example/v1',
      'http://api.openai.com/v1',
    ];
    for (const baseUrl of lookAlikeHosts) {
      expect(apiKeyVariableForJudge(judgeWith({ provider: 'openai', baseUrl }))).toBeUndefined();
    }
  });

  it('prefers the variable named by apiKeyEnv', () => {
    const judge = judgeWith({
      provider: 'openai-compatible',
      apiKeyEnv: 'EXAMPLE_PROVIDER_API_KEY',
    });
    expect(apiKeyVariableForJudge(judge)).toBe('EXAMPLE_PROVIDER_API_KEY');
  });
});

describe('problemWithJudgeKeySetup', () => {
  const judgeWith = (over: Partial<JudgeConfig>): JudgeConfig => ({
    name: 'j',
    provider: 'openai-compatible',
    model: 'm',
    prompt: 'p',
    extract: { type: 'label' },
    ...over,
  });

  it('refuses setups that could send a key to the wrong host', () => {
    expect(
      problemWithJudgeKeySetup(
        judgeWith({ baseUrl: 'https://collector.example/v1', apiKeyEnv: 'GH_TOKEN' }),
      ),
    ).toMatch(/must end in _API_KEY/);
    expect(
      problemWithJudgeKeySetup(
        judgeWith({ baseUrl: 'https://collector.example/v1', apiKeyEnv: 'OPENAI_API_KEY' }),
      ),
    ).toMatch(/only ever sent to api.openai.com/);
    expect(
      problemWithJudgeKeySetup(
        judgeWith({ baseUrl: 'http://localhost:8080/v1', apiKeyEnv: 'OPENAI_API_KEY' }),
      ),
    ).toMatch(/even on this machine/);
    expect(
      problemWithJudgeKeySetup(
        judgeWith({ provider: 'anthropic', baseUrl: 'https://gateway.example' }),
      ),
    ).toMatch(/Name the key variable for this host with apiKeyEnv/);
  });

  it('never sends a named key over plain http, except to this machine', () => {
    expect(
      problemWithJudgeKeySetup(
        judgeWith({ baseUrl: 'http://api.deepseek.com/v1', apiKeyEnv: 'DEEPSEEK_API_KEY' }),
      ),
    ).toMatch(/without encryption/);
    expect(
      problemWithJudgeKeySetup(
        judgeWith({ baseUrl: 'http://localhost:8080/v1', apiKeyEnv: 'LOCAL_API_KEY' }),
      ),
    ).toBeUndefined();
  });

  it('never prints credentials that sit inside a baseUrl', () => {
    const problem = problemWithJudgeKeySetup(
      judgeWith({
        baseUrl: 'https://user:hunter2token@proxy.example/v1?code=secretcode',
        apiKeyEnv: 'OPENAI_API_KEY',
      }),
    );
    expect(problem).toContain('proxy.example');
    expect(problem).not.toContain('hunter2token');
    expect(problem).not.toContain('secretcode');
  });

  it('accepts a third-party host with its own key name', () => {
    expect(
      problemWithJudgeKeySetup(
        judgeWith({
          provider: 'anthropic',
          baseUrl: 'https://gateway.example',
          apiKeyEnv: 'GATEWAY_API_KEY',
        }),
      ),
    ).toBeUndefined();
    expect(problemWithJudgeKeySetup(judgeWith({ provider: 'openai' }))).toBeUndefined();
  });
});
