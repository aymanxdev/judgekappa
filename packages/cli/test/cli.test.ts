import { existsSync, mkdtempSync } from 'node:fs';
import { chmod, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '@judgekappa/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseArgs } from '../src/args.js';
import { main } from '../src/cli.js';
import { ITEMS_CSV } from '../src/commands/init.js';
import type { CommandEnvironment } from '../src/commands/shared.js';

// Keys are read from process.env, so hide any the developer has exported: no
// test may ever send a real key anywhere.
const keysExportedBeforeTests = Object.keys(process.env).filter((name) =>
  name.endsWith('_API_KEY'),
);
const savedKeyValues = new Map(keysExportedBeforeTests.map((name) => [name, process.env[name]]));
beforeAll(() => {
  for (const name of keysExportedBeforeTests) {
    Reflect.deleteProperty(process.env, name);
  }
});
afterAll(() => {
  for (const [name, value] of savedKeyValues) {
    process.env[name] = value;
  }
});

function createFakeCommandEnvironment(
  extraEnvironmentVariables: NodeJS.ProcessEnv = {},
): CommandEnvironment & { printedOutput: string; printedMessages: string } {
  const commandEnvironment = {
    printedOutput: '',
    printedMessages: '',
    environmentVariables: { NO_COLOR: '1', ...extraEnvironmentVariables },
    isInteractiveTerminal: false,
    // An empty folder outside any repository, so a developer's own .env is never read.
    workingFolder: mkdtempSync(join(tmpdir(), 'judgekappa-cwd-')),
    printOutput(text: string) {
      commandEnvironment.printedOutput += text;
    },
    printMessage(text: string) {
      commandEnvironment.printedMessages += text;
    },
  };
  return commandEnvironment;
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
    const commandEnvironment = createFakeCommandEnvironment();
    expect(await main([], commandEnvironment)).toBe(0);
    expect(commandEnvironment.printedOutput).toContain('Usage');
    expect(commandEnvironment.printedOutput).toContain('judgekappa <command>');
    const versionCommand = createFakeCommandEnvironment();
    expect(await main(['--version'], versionCommand)).toBe(0);
    expect(versionCommand.printedOutput).toMatch(/^\d+\.\d+\.\d+/);
    const unknownCommand = createFakeCommandEnvironment();
    expect(await main(['nope'], unknownCommand)).toBe(2);
    expect(unknownCommand.printedMessages).toContain("unknown command 'nope'");
    const helpCommand = createFakeCommandEnvironment();
    expect(await main(['run', '--help'], helpCommand)).toBe(0);
    expect(helpCommand.printedOutput).toContain('--items');
  });

  it('demo prints a full report and can write html and json', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'judgekappa-cli-'));
    const commandEnvironment = createFakeCommandEnvironment();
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
      commandEnvironment,
    );
    expect(code).toBe(0);
    expect(commandEnvironment.printedOutput).toContain('AGREEMENT WITH HUMAN LABELS');
    expect(commandEnvironment.printedOutput).toContain('CONFUSION MATRIX');
    expect(commandEnvironment.printedOutput).toContain('wrote');
    const html = await readFile(join(dir, 'r.html'), 'utf8');
    expect(html).toContain('<title>judgekappa demo (synthetic data)</title>');
    const json = JSON.parse(await readFile(join(dir, 'r.json'), 'utf8')) as { judges: unknown[] };
    expect(json.judges).toHaveLength(3);
    expect((await readdir(dir)).sort()).toEqual(
      ['agreement.csv', 'disagreements.csv', 'matrix.csv', 'r.html', 'r.json'].sort(),
    );
  });

  it('demo --format json prints the report as JSON', async () => {
    const commandEnvironment = createFakeCommandEnvironment();
    expect(await main(['demo', '--items', '30', '--format', 'json'], commandEnvironment)).toBe(0);
    const parsed = JSON.parse(commandEnvironment.printedOutput) as { items: number };
    expect(parsed.items).toBe(30);
  });

  it('init scaffolds an example and refuses to overwrite', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'judgekappa-init-'));
    const target = join(dir, 'example');
    const commandEnvironment = createFakeCommandEnvironment();
    expect(await main(['init', target], commandEnvironment)).toBe(0);
    expect((await readdir(target)).sort()).toEqual([
      '.gitignore',
      'items.csv',
      'judges.yaml',
      'prompts',
    ]);
    const scaffoldedGitignore = await readFile(join(target, '.gitignore'), 'utf8');
    expect(scaffoldedGitignore.split('\n')).toEqual(expect.arrayContaining(['.env', '.env.*']));
    const secondInit = createFakeCommandEnvironment();
    expect(await main(['init', target], secondInit)).toBe(1);
    expect(secondInit.printedMessages).toContain('exists');
    expect(await main(['init', target, '--force'], createFakeCommandEnvironment())).toBe(0);
    // The scaffolded config must pass validation.
    await expect(loadConfig(join(target, 'judges.yaml'))).resolves.toBeDefined();
  });

  it('every example config in the repository loads', async () => {
    const root = join(import.meta.dirname, '..', '..', '..', 'examples');
    for (const dir of await readdir(root)) {
      const file = join(root, dir, 'judges.yaml');
      if (!existsSync(file)) {
        continue;
      }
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
    const commandEnvironment = createFakeCommandEnvironment();
    expect(await main(args, commandEnvironment)).toBe(0);
    expect(requests).toBe(24);
    expect(commandEnvironment.printedMessages).toContain('reading 24 labelled items');
    expect(commandEnvironment.printedOutput).toContain('local');
    expect(commandEnvironment.printedOutput).toMatch(/local\s+1\.000/);

    // Second run is served from cache: no new requests.
    const cachedRerun = createFakeCommandEnvironment();
    expect(await main(args, cachedRerun)).toBe(0);
    expect(requests).toBe(24);
    const run = JSON.parse(await readFile(runPath, 'utf8')) as {
      judgments: Array<{ samples: Array<{ cached: boolean }> }>;
    };
    expect(run.judgments.every((j) => j.samples[0]?.cached)).toBe(true);

    // report recomputes offline; gate reads floors from judges.yaml.
    const reportCommand = createFakeCommandEnvironment();
    expect(
      await main(['report', runPath, '--bootstrap', '20', '--disagreements', '2'], reportCommand),
    ).toBe(0);
    expect(reportCommand.printedOutput).toContain('DISAGREEMENTS');
    const passingGate = createFakeCommandEnvironment();
    expect(await main(['gate', runPath, '--judges', join(dir, 'judges.yaml')], passingGate)).toBe(
      0,
    );
    expect(passingGate.printedOutput).toContain('PASS');
    const failingGate = createFakeCommandEnvironment();
    expect(await main(['gate', runPath, '--kappa', '1.5'], failingGate)).toBe(1);
    expect(failingGate.printedOutput).toContain('FAIL');
    expect(failingGate.printedOutput).toContain('exit 1');

    // compare merges runs over the same items.
    const compareCommand = createFakeCommandEnvironment();
    expect(await main(['compare', runPath, runPath, '--bootstrap', '10'], compareCommand)).toBe(0);
    expect(compareCommand.printedOutput).toContain('JUDGE VERSUS JUDGE');
    expect(compareCommand.printedOutput).toContain('local (run)');

    // --limit only runs the first n items.
    const limitedRun = createFakeCommandEnvironment();
    expect(
      await main([...args, '--limit', '3', '--out', join(dir, 'out', 'small.json')], limitedRun),
    ).toBe(0);
    expect(limitedRun.printedMessages).toContain('reading 3 labelled items');

    // An unreadable .env is a warning, not a failure: keys may already be exported.
    const repositoryWithUnreadableEnv = join(dir, 'repository');
    await mkdir(join(repositoryWithUnreadableEnv, '.git'), { recursive: true });
    await writeFile(join(repositoryWithUnreadableEnv, '.env'), 'LOCAL_API_KEY=from-file\n');
    await chmod(join(repositoryWithUnreadableEnv, '.env'), 0o000);
    const judgesNeedingKey = join(repositoryWithUnreadableEnv, 'judges.yaml');
    await writeFile(
      judgesNeedingKey,
      (await readFile(join(dir, 'judges.yaml'), 'utf8')).replace(
        '    model: stub',
        '    model: stub\n    apiKeyEnv: LOCAL_API_KEY',
      ),
    );
    const unreadableEnvRun = createFakeCommandEnvironment();
    unreadableEnvRun.workingFolder = repositoryWithUnreadableEnv;
    const argsWithKeyedJudges = args.map((argument) =>
      argument === join(dir, 'judges.yaml') ? judgesNeedingKey : argument,
    );
    expect(await main(argsWithKeyedJudges, unreadableEnvRun)).toBe(0);
    expect(unreadableEnvRun.printedMessages).toContain('warn  could not read .env');
    expect(unreadableEnvRun.printedMessages).toContain('key   LOCAL_API_KEY goes to 127.0.0.1');

    // A key for any host other than Anthropic or OpenAI needs approval first.
    await chmod(join(repositoryWithUnreadableEnv, '.env'), 0o600);
    const localKeyApproval = `LOCAL_API_KEY@${new URL(baseUrl).host}`;
    const requestsBeforeApproval = requests;
    const unapprovedRun = createFakeCommandEnvironment();
    unapprovedRun.workingFolder = repositoryWithUnreadableEnv;
    expect(await main([...argsWithKeyedJudges, '--no-cache'], unapprovedRun)).toBe(2);
    expect(unapprovedRun.printedMessages).toContain(`--allow-key ${localKeyApproval}`);
    expect(requests).toBe(requestsBeforeApproval);

    const declinedInTerminal = createFakeCommandEnvironment();
    declinedInTerminal.workingFolder = repositoryWithUnreadableEnv;
    declinedInTerminal.askYesOrNo = async () => false;
    expect(await main([...argsWithKeyedJudges, '--no-cache'], declinedInTerminal)).toBe(2);
    expect(requests).toBe(requestsBeforeApproval);

    const approvedForAnotherHost = createFakeCommandEnvironment();
    approvedForAnotherHost.workingFolder = repositoryWithUnreadableEnv;
    expect(
      await main(
        [...argsWithKeyedJudges, '--allow-key', 'LOCAL_API_KEY@collector.example'],
        approvedForAnotherHost,
      ),
    ).toBe(2);

    const approvedInTerminal = createFakeCommandEnvironment();
    approvedInTerminal.workingFolder = repositoryWithUnreadableEnv;
    const questionsAsked: string[] = [];
    approvedInTerminal.askYesOrNo = async (question) => {
      questionsAsked.push(question);
      return true;
    };
    expect(await main(argsWithKeyedJudges, approvedInTerminal)).toBe(0);
    expect(questionsAsked).toEqual([
      expect.stringContaining(`send LOCAL_API_KEY to ${new URL(baseUrl).host}`),
    ]);

    // Keys read from .env are used for the run, then removed again.
    const approvedByFlag = createFakeCommandEnvironment();
    approvedByFlag.workingFolder = repositoryWithUnreadableEnv;
    expect(
      await main([...argsWithKeyedJudges, '--allow-key', localKeyApproval], approvedByFlag),
    ).toBe(0);
    expect(approvedByFlag.printedMessages).toContain('env   read LOCAL_API_KEY from .env');
    expect(process.env.LOCAL_API_KEY).toBeUndefined();

    // A key setup that could leak stops run before any request is sent.
    const requestsBeforeRefusedRun = requests;
    await writeFile(
      judgesNeedingKey,
      (await readFile(judgesNeedingKey, 'utf8')).replace('LOCAL_API_KEY', 'OPENAI_API_KEY'),
    );
    const refusedRun = createFakeCommandEnvironment();
    expect(await main([...argsWithKeyedJudges, '--no-cache'], refusedRun)).toBe(2);
    expect(refusedRun.printedMessages).toContain('only ever sent to api.openai.com');
    expect(requests).toBe(requestsBeforeRefusedRun);
  });

  it('fails cleanly on a bad config and never echoes a key', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'judgekappa-bad-'));
    await writeFile(join(dir, 'items.csv'), ITEMS_CSV);
    await writeFile(
      join(dir, 'judges.yaml'),
      'labels: [pass, fail]\njudges:\n  - {name: j, provider: openai, model: m, prompt: "{{output}}", apiKey: sk-ant-api03-SECRETSECRETSECRET}\n',
    );
    const commandEnvironment = createFakeCommandEnvironment();
    expect(
      await main(
        ['run', '--items', join(dir, 'items.csv'), '--judges', join(dir, 'judges.yaml')],
        commandEnvironment,
      ),
    ).toBe(2);
    expect(commandEnvironment.printedMessages).toContain('not allowed in config');
    expect(commandEnvironment.printedMessages).not.toContain('SECRETSECRET');

    const missingKeyRun = createFakeCommandEnvironment({ OPENAI_API_KEY: '' });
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
        missingKeyRun,
      ),
    ).toBe(2);
    expect(missingKeyRun.printedMessages).toContain('OPENAI_API_KEY');
    expect(missingKeyRun.printedMessages).toContain('Stopped the run');
    expect(existsSync(join(dir, 'r.json'))).toBe(false);
  });
});
