import { existsSync, mkdtempSync } from 'node:fs';
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '@judgekappa/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseArgs } from '../src/args.js';
import { main } from '../src/cli.js';
import { ITEMS_CSV } from '../src/commands/init.js';
import type { Io } from '../src/commands/shared.js';

function fakeIo(env: NodeJS.ProcessEnv = {}): Io & { out: string; err: string } {
  const io = {
    out: '',
    err: '',
    env: { NO_COLOR: '1', ...env },
    isTTY: false,
    // An empty folder outside any repository, so a developer's own .env is never read.
    cwd: mkdtempSync(join(tmpdir(), 'judgekappa-cwd-')),
    stdout(s: string) {
      io.out += s;
    },
    stderr(s: string) {
      io.err += s;
    },
  };
  return io;
}

describe('parseArgs', () => {
  const specs = {
    items: { type: 'string', alias: 'i', description: '' },
    samples: { type: 'number', description: '', default: 1 },
    cache: { type: 'boolean', description: '', default: true },
    tag: { type: 'list', description: '' },
  } as const;

  it('parses long, short, inline, negated and repeated flags', () => {
    const p = parseArgs(
      ['a', '-i', 'x.csv', '--samples=3', '--no-cache', '--tag', 'p', '--tag', 'q', '--', '--b'],
      specs,
    );
    expect(p.positionals).toEqual(['a', '--b']);
    expect(p.flags).toEqual({ items: 'x.csv', samples: 3, cache: false, tag: ['p', 'q'] });
  });

  it('rejects unknown options and missing values', () => {
    expect(() => parseArgs(['--nope'], specs)).toThrow(/unknown option/);
    expect(() => parseArgs(['--items'], specs)).toThrow(/needs a value/);
    expect(() => parseArgs(['--samples', 'x'], specs)).toThrow(/must be a number/);
  });
});

describe('judgekappa cli', () => {
  it('prints usage and version', async () => {
    const io = fakeIo();
    expect(await main([], io)).toBe(0);
    expect(io.out).toContain('Usage');
    expect(io.out).toContain('judgekappa <command>');
    const v = fakeIo();
    expect(await main(['--version'], v)).toBe(0);
    expect(v.out).toMatch(/^\d+\.\d+\.\d+/);
    const bad = fakeIo();
    expect(await main(['nope'], bad)).toBe(2);
    expect(bad.err).toContain("unknown command 'nope'");
    const help = fakeIo();
    expect(await main(['run', '--help'], help)).toBe(0);
    expect(help.out).toContain('--items');
  });

  it('demo prints a full report and can write html and json', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'judgekappa-cli-'));
    const io = fakeIo();
    const code = await main(
      [
        'demo',
        '--items',
        '60',
        '--html',
        join(dir, 'r.html'),
        '--json',
        join(dir, 'r.json'),
        '--csv',
        dir,
      ],
      io,
    );
    expect(code).toBe(0);
    expect(io.out).toContain('AGREEMENT WITH HUMAN LABELS');
    expect(io.out).toContain('CONFUSION MATRIX');
    expect(io.out).toContain('wrote');
    const html = await readFile(join(dir, 'r.html'), 'utf8');
    expect(html).toContain('<title>judgekappa demo (synthetic data)</title>');
    const json = JSON.parse(await readFile(join(dir, 'r.json'), 'utf8')) as { judges: unknown[] };
    expect(json.judges).toHaveLength(3);
    expect((await readdir(dir)).sort()).toEqual(
      ['agreement.csv', 'disagreements.csv', 'matrix.csv', 'r.html', 'r.json'].sort(),
    );
  });

  it('demo --format json prints the report as JSON', async () => {
    const io = fakeIo();
    expect(await main(['demo', '--items', '30', '--format', 'json'], io)).toBe(0);
    const parsed = JSON.parse(io.out) as { items: number };
    expect(parsed.items).toBe(30);
  });

  it('init scaffolds an example and refuses to overwrite', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'judgekappa-init-'));
    const target = join(dir, 'example');
    const io = fakeIo();
    expect(await main(['init', target], io)).toBe(0);
    expect((await readdir(target)).sort()).toEqual([
      '.gitignore',
      'items.csv',
      'judges.yaml',
      'prompts',
    ]);
    const again = fakeIo();
    expect(await main(['init', target], again)).toBe(1);
    expect(again.err).toContain('exists');
    expect(await main(['init', target, '--force'], fakeIo())).toBe(0);
    // The scaffolded config must pass validation.
    await expect(loadConfig(join(target, 'judges.yaml'))).resolves.toBeDefined();
  });

  it('every example config in the repository loads', async () => {
    const root = join(import.meta.dirname, '..', '..', '..', 'examples');
    for (const dir of await readdir(root)) {
      const file = join(root, dir, 'judges.yaml');
      if (!existsSync(file)) continue;
      await expect(loadConfig(file), file).resolves.toBeDefined();
    }
  });
});

describe('judgekappa run against a local OpenAI compatible server', () => {
  let baseUrl = '';
  let requests = 0;
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => {
      body += c;
    });
    req.on('end', () => {
      requests++;
      const parsed = JSON.parse(body) as { messages: Array<{ content: string }> };
      const prompt = parsed.messages[parsed.messages.length - 1]?.content ?? '';
      // A "judge" that fails anything containing the word "fail"-ish signals in the output.
      const bad =
        /1974|Obviously|somewhere|pick a standard|date wrong|100,000|probably do not|Nothing much|About a month|and so on|Sarah in Leeds|boost their power/.test(
          prompt,
        );
      res.setHeader('content-type', 'application/json');
      res.end(
        JSON.stringify({
          choices: [{ message: { content: `Reasoning...\nVERDICT: ${bad ? 'fail' : 'pass'}` } }],
          usage: { prompt_tokens: 10, completion_tokens: 5 },
        }),
      );
    });
  });

  beforeAll(async () => {
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  });
  afterAll(() => server.close());

  it('runs, caches, reports, compares and gates', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'judgekappa-run-'));
    await writeFile(join(dir, 'items.csv'), ITEMS_CSV);
    await writeFile(
      join(dir, 'judges.yaml'),
      [
        'labels: [pass, fail]',
        'judges:',
        '  - name: local',
        '    provider: openai-compatible',
        `    baseUrl: ${baseUrl}`,
        '    model: stub',
        '    prompt: "Q: {{input}}\\nA: {{output}}\\nLabels: {{labels}}"',
        "    extract: { type: regex, pattern: 'VERDICT:\\s*(pass|fail)' }",
        'gate:',
        '  kappa: 0.5',
        '  perCategory: 0.5',
      ].join('\n'),
    );
    const runPath = join(dir, 'out', 'run.json');
    const args = [
      'run',
      '--items',
      join(dir, 'items.csv'),
      '--judges',
      join(dir, 'judges.yaml'),
      '--out',
      runPath,
      '--cache-dir',
      join(dir, 'cache'),
      '--bootstrap',
      '50',
    ];
    const io = fakeIo();
    expect(await main(args, io)).toBe(0);
    expect(requests).toBe(24);
    expect(io.err).toContain('reading 24 labelled items');
    expect(io.out).toContain('local');
    expect(io.out).toMatch(/local\s+1\.000/);

    // Second run is served from cache: no new requests.
    const io2 = fakeIo();
    expect(await main(args, io2)).toBe(0);
    expect(requests).toBe(24);
    const run = JSON.parse(await readFile(runPath, 'utf8')) as {
      judgments: Array<{ samples: Array<{ cached: boolean }> }>;
    };
    expect(run.judgments.every((j) => j.samples[0]?.cached)).toBe(true);

    // report recomputes offline; gate reads floors from judges.yaml.
    const rep = fakeIo();
    expect(await main(['report', runPath, '--bootstrap', '20', '--disagreements', '2'], rep)).toBe(
      0,
    );
    expect(rep.out).toContain('DISAGREEMENTS');
    const gateOk = fakeIo();
    expect(await main(['gate', runPath, '--judges', join(dir, 'judges.yaml')], gateOk)).toBe(0);
    expect(gateOk.out).toContain('PASS');
    const gateBad = fakeIo();
    expect(await main(['gate', runPath, '--kappa', '1.5'], gateBad)).toBe(1);
    expect(gateBad.out).toContain('FAIL');
    expect(gateBad.out).toContain('exit 1');

    // compare merges runs over the same items.
    const cmp = fakeIo();
    expect(await main(['compare', runPath, runPath, '--bootstrap', '10'], cmp)).toBe(0);
    expect(cmp.out).toContain('JUDGE VERSUS JUDGE');
    expect(cmp.out).toContain('local (run)');

    // --limit only runs the first n items.
    const lim = fakeIo();
    expect(
      await main([...args, '--limit', '3', '--out', join(dir, 'out', 'small.json')], lim),
    ).toBe(0);
    expect(lim.err).toContain('reading 3 labelled items');
  });

  it('fails cleanly on a bad config and never echoes a key', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'judgekappa-bad-'));
    await writeFile(join(dir, 'items.csv'), ITEMS_CSV);
    await writeFile(
      join(dir, 'judges.yaml'),
      'labels: [pass, fail]\njudges:\n  - {name: j, provider: openai, model: m, prompt: "{{output}}", apiKey: sk-ant-api03-SECRETSECRETSECRET}\n',
    );
    const io = fakeIo();
    expect(
      await main(
        ['run', '--items', join(dir, 'items.csv'), '--judges', join(dir, 'judges.yaml')],
        io,
      ),
    ).toBe(2);
    expect(io.err).toContain('not allowed in config');
    expect(io.err).not.toContain('SECRETSECRET');

    const missing = fakeIo({ OPENAI_API_KEY: '' });
    await writeFile(
      join(dir, 'judges.yaml'),
      'labels: [pass, fail]\njudges:\n  - {name: j, provider: openai, model: m, prompt: "{{output}}"}\n',
    );
    expect(
      await main(
        [
          'run',
          '--items',
          join(dir, 'items.csv'),
          '--judges',
          join(dir, 'judges.yaml'),
          '--limit',
          '1',
          '--no-cache',
          '--out',
          join(dir, 'r.json'),
        ],
        missing,
      ),
    ).toBe(0);
    expect(missing.err).toContain('OPENAI_API_KEY');
  });
});
