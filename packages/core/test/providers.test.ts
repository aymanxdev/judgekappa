import { type IncomingMessage, type Server, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  ProviderError,
  anthropicProvider,
  apiKeyVariableForJudge,
  defaultProviderFactory,
  openaiProvider,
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
    process.env.ANTHROPIC_API_KEY = 'test-key-abc';
    s.set(200, {
      content: [
        { type: 'text', text: 'Verdict: ' },
        { type: 'tool_use', id: 'x' },
        { type: 'text', text: 'pass' },
      ],
      usage: { input_tokens: 12, output_tokens: 3 },
    });
    const p = anthropicProvider({ baseUrl: s.base });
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

  it('reads the key from a custom variable and fails clearly when it is missing', async () => {
    const p = anthropicProvider({ baseUrl: s.base, apiKeyEnv: 'MY_CLAUDE_KEY' });
    await expect(p.complete({ model: 'm', prompt: 'x' })).rejects.toThrow(/MY_CLAUDE_KEY/);
    expect(s.seen).toHaveLength(0);
    process.env.MY_CLAUDE_KEY = 'k2';
    s.set(200, { content: [{ type: 'text', text: 'ok' }] });
    expect((await p.complete({ model: 'm', prompt: 'x' })).text).toBe('ok');
    expect((s.seen[0] as Seen).headers['x-api-key']).toBe('k2');
  });

  it('maps HTTP failures to retryable or not and never echoes the key', async () => {
    process.env.ANTHROPIC_API_KEY = 'sk-ant-api03-SECRETVALUE';
    const p = anthropicProvider({ baseUrl: s.base });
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
    process.env.OPENAI_API_KEY = 'oa-key';
    s.set(200, {
      choices: [{ message: { content: 'VERDICT: fail' } }],
      usage: { prompt_tokens: 9, completion_tokens: 4 },
    });
    const p = openaiProvider({ baseUrl: `${s.base}/v1`, apiKeyEnv: 'OPENAI_API_KEY' });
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

  it('names the key each provider sends', () => {
    expect(apiKeyVariableForJudge(judgeWith({ provider: 'anthropic' }))).toBe('ANTHROPIC_API_KEY');
    expect(apiKeyVariableForJudge(judgeWith({ provider: 'openai' }))).toBe('OPENAI_API_KEY');
    expect(
      apiKeyVariableForJudge(
        judgeWith({
          provider: 'openai-compatible',
          baseUrl: 'https://llm.example.com/v1',
        }),
      ),
    ).toBeUndefined();
    expect(
      apiKeyVariableForJudge(
        judgeWith({ provider: 'openai', baseUrl: 'https://openrouter.ai/api/v1' }),
      ),
    ).toBeUndefined();
    expect(apiKeyVariableForJudge(judgeWith({ provider: 'fake' }))).toBeUndefined();
  });

  it('prefers the variable named by apiKeyEnv', () => {
    const judge = judgeWith({ provider: 'openai-compatible', apiKeyEnv: 'EXAMPLE_PROVIDER_KEY' });
    expect(apiKeyVariableForJudge(judge)).toBe('EXAMPLE_PROVIDER_KEY');
  });
});
