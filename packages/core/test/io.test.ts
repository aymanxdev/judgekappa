import { mkdir, mkdtemp, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  csvField,
  loadConfig,
  parseConfig,
  parseCsv,
  parseCsvObjects,
  parseItems,
  parseJsonl,
  toCsv,
} from '../src/index.js';

describe('csv', () => {
  it('handles quotes, embedded commas, newlines and CRLF', () => {
    const text = 'id,text\r\n1,"a, b"\r\n2,"line1\nline2"\r\n3,"she said ""hi"""\r\n';
    expect(parseCsvObjects(text)).toEqual([
      { id: '1', text: 'a, b' },
      { id: '2', text: 'line1\nline2' },
      { id: '3', text: 'she said "hi"' },
    ]);
  });

  it('strips a byte order mark and trailing blank lines', () => {
    expect(parseCsv('﻿a,b\n1,2\n\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('rejects unterminated quotes and ragged rows', () => {
    expect(() => parseCsv('a,"b')).toThrow(/unterminated/);
    expect(() => parseCsvObjects('a,b\n1,2,3')).toThrow(/row 2/);
  });

  it('writes safe fields, neutralising spreadsheet formulas', () => {
    expect(csvField('plain')).toBe('plain');
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(
      toCsv([
        ['x', 1],
        ['y"', null],
      ]),
    ).toBe('x,1\n"y""",\n');
  });
});

describe('items', () => {
  it('reads CSV with one rater and infers the label set', () => {
    const csv = 'id,input,output,human_label,category\n1,q,a,pass,tone\n2,q,b,fail,\n';
    const loaded = parseItems(csv, 'csv');
    expect(loaded.labels).toEqual(['pass', 'fail']);
    expect(loaded.raters).toBe(1);
    expect(loaded.items[0]).toEqual({
      id: '1',
      input: 'q',
      output: 'a',
      humanLabels: ['pass'],
      category: 'tone',
    });
    expect(loaded.items[1]?.category).toBeUndefined();
  });

  it('reads JSONL with several raters in different shapes', () => {
    const jsonl = [
      JSON.stringify({ id: 'a', input: 'q', output: 'x', human_labels: ['pass', 'fail'] }),
      JSON.stringify({
        id: 'b',
        input: 'q',
        output: 'x',
        human_label: 'Pass',
        human_label_2: 'PASS',
      }),
      JSON.stringify({ id: 'c', input: 'q', output: 'x', labels: ['fail'] }),
    ].join('\n');
    const loaded = parseItems(jsonl, 'jsonl', { labels: ['pass', 'fail'] });
    expect(loaded.raters).toBe(2);
    expect(loaded.items.map((i) => i.humanLabels)).toEqual([
      ['pass', 'fail'],
      ['pass', 'pass'],
      ['fail'],
    ]);
  });

  it('accepts a pipe separated human_labels column in CSV', () => {
    const csv = 'id,input,output,human_labels\n1,q,a,pass|fail\n';
    expect(parseItems(csv, 'csv').items[0]?.humanLabels).toEqual(['pass', 'fail']);
  });

  it('rejects bad records with a pointed message', () => {
    expect(() =>
      parseItems('id,input,output,human_label\n1,q,a,maybe\n', 'csv', { labels: ['pass', 'fail'] }),
    ).toThrow(/'maybe' is not one of/);
    expect(() =>
      parseItems('id,input,output,human_label\n1,q,a,pass\n1,q,b,fail\n', 'csv'),
    ).toThrow(/duplicate item id/);
    expect(() => parseItems('id,input,human_label\n1,q,pass\n', 'csv')).toThrow(
      /'output' is required/,
    );
    expect(() => parseItems('id,input,output,human_label\n../x,q,a,pass\n', 'csv')).toThrow(
      /'id' is required/,
    );
    expect(() => parseItems('', 'csv')).toThrow(/no items/);
    expect(() => parseJsonl('{"a":')).toThrow(/line 1/);
  });
});

describe('config', () => {
  const base = {
    labels: ['pass', 'fail'],
    judges: [
      {
        name: 'j1',
        provider: 'anthropic',
        model: 'claude-haiku-4-5',
        prompt: 'Judge {{output}}',
        extract: { type: 'regex', pattern: 'LABEL: (\\w+)' },
      },
    ],
    gate: { kappa: 0.6, perCategory: 0.45 },
  };

  it('parses a valid config', async () => {
    const cfg = await parseConfig(base, '/tmp');
    expect(cfg.labels).toEqual(['pass', 'fail']);
    expect(cfg.labelType).toBe('nominal');
    expect(cfg.judges[0]?.extract).toEqual({ type: 'regex', pattern: 'LABEL: (\\w+)' });
    expect(cfg.gate).toEqual({ kappa: 0.6, perCategory: 0.45 });
  });

  it('refuses keys in config, unknown providers and bad URLs', async () => {
    await expect(
      parseConfig({ ...base, judges: [{ ...base.judges[0], apiKey: 'x' }] }, '/tmp'),
    ).rejects.toThrow(/not allowed in config/);
    await expect(
      parseConfig({ ...base, judges: [{ ...base.judges[0], provider: 'shell' }] }, '/tmp'),
    ).rejects.toThrow(/'provider' must be one of/);
    await expect(
      parseConfig(
        {
          ...base,
          judges: [
            { ...base.judges[0], provider: 'openai-compatible', baseUrl: 'http://evil.example' },
          ],
        },
        '/tmp',
      ),
    ).rejects.toThrow(/https/);
    await expect(
      parseConfig(
        {
          ...base,
          judges: [
            {
              ...base.judges[0],
              provider: 'openai-compatible',
              baseUrl: 'http://localhost:11434/v1',
            },
          ],
        },
        '/tmp',
      ),
    ).resolves.toBeTruthy();
  });

  it('builds a typed question for a systemone judge', async () => {
    const judge = {
      name: 'nimble',
      provider: 'systemone',
      model: 'nimble',
      baseUrl: 'http://localhost:11434/v1',
      prompt: '{{output}}',
      instructions: 'How good is it?',
      criteria: { [base.labels[0] as string]: 'No problems' },
    };
    const parse = (changes: object, labelType = 'ordinal') =>
      parseConfig({ ...base, labelType, judges: [{ ...judge, ...changes }] }, '/tmp');
    const [parsed] = (await parse({})).judges;
    expect(parsed?.question).toEqual({
      type: 'score',
      instructions: 'How good is it?',
      criteria: base.labels.map((label, i) => ({
        label,
        meaning: i === 0 ? 'No problems' : label,
      })),
    });
    expect(parsed?.extract).toEqual({
      type: 'json',
      field: 'label',
      confidenceField: 'confidence',
    });
    expect((await parse({}, 'nominal')).judges[0]?.question?.type).toBe('choice');
    await expect(parse({ instructions: undefined })).rejects.toThrow(/needs 'instructions'/);
    await expect(parse({ criteria: { nope: 'x' } })).rejects.toThrow(/not in labels/);
    await expect(parse({ temperature: 0 })).rejects.toThrow(/'temperature' has no effect/);
  });

  it('refuses a username or password inside baseUrl', async () => {
    await expect(
      parseConfig(
        {
          ...base,
          judges: [
            {
              ...base.judges[0],
              provider: 'openai-compatible',
              baseUrl: 'https://user:hunter2pass@proxy.example/v1',
            },
          ],
        },
        '/tmp',
      ),
    ).rejects.toThrow(/must not contain a username or password/);
  });

  it('leaves key setup checks to run, so gate and report accept any config', async () => {
    await expect(
      parseConfig(
        {
          ...base,
          judges: [
            { ...base.judges[0], provider: 'anthropic', baseUrl: 'https://gateway.example' },
          ],
        },
        '/tmp',
      ),
    ).resolves.toBeTruthy();
  });

  it('rejects invalid regexes, unknown template variables and duplicate names', async () => {
    await expect(
      parseConfig(
        { ...base, judges: [{ ...base.judges[0], extract: { type: 'regex', pattern: '(' } }] },
        '/tmp',
      ),
    ).rejects.toThrow(/invalid regex/);
    await expect(
      parseConfig({ ...base, judges: [{ ...base.judges[0], prompt: '{{evil}}' }] }, '/tmp'),
    ).rejects.toThrow(/unknown template variable/);
    await expect(
      parseConfig({ ...base, judges: [base.judges[0], base.judges[0]] }, '/tmp'),
    ).rejects.toThrow(/duplicate judge name/);
    await expect(parseConfig({ ...base, labels: ['only'] }, '/tmp')).rejects.toThrow(
      /at least two/,
    );
  });

  it('loads promptFile relative to the config and refuses paths outside it', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'judgekappa-'));
    await writeFile(join(dir, 'rubric.md'), 'Rate {{output}} as one of {{labels}}');
    await writeFile(
      join(dir, 'judges.yaml'),
      [
        'labels: [pass, fail]',
        'judges:',
        '  - name: j',
        '    provider: openai',
        '    model: gpt-5-mini',
        '    promptFile: rubric.md',
      ].join('\n'),
    );
    const cfg = await loadConfig(join(dir, 'judges.yaml'));
    expect(cfg.judges[0]?.prompt).toBe('Rate {{output}} as one of {{labels}}');
    expect(cfg.judges[0]?.extract).toEqual({ type: 'label' });

    await writeFile(
      join(dir, 'bad.yaml'),
      'labels: [pass, fail]\njudges:\n  - {name: j, provider: openai, model: m, promptFile: ../../etc/passwd}\n',
    );
    await expect(loadConfig(join(dir, 'bad.yaml'))).rejects.toThrow(/must live inside/);
    await expect(loadConfig(join(dir, 'missing.yaml'))).rejects.toThrow(/cannot read config/);
  });

  it('never uses a secrets file or a file outside the folder as a prompt', async () => {
    const parentFolder = await mkdtemp(join(tmpdir(), 'judgekappa-prompt-'));
    const configFolder = join(parentFolder, 'eval');
    const siblingFolder = join(parentFolder, 'eval-private');
    await mkdir(configFolder);
    await mkdir(siblingFolder);
    await writeFile(join(siblingFolder, 'notes.md'), 'Rate {{output}}');
    await writeFile(join(configFolder, '.env'), 'EXAMPLE_API_KEY=value\n');
    await writeFile(join(configFolder, 'keys.md'), 'export EXAMPLE_API_KEY=value\n');
    await symlink(join(siblingFolder, 'notes.md'), join(configFolder, 'linked.md'));
    const loadWithPromptFile = async (promptFile: string) => {
      await writeFile(
        join(configFolder, 'judges.yaml'),
        `labels: [pass, fail]\njudges:\n  - {name: j, provider: openai, model: m, promptFile: "${promptFile}"}\n`,
      );
      return loadConfig(join(configFolder, 'judges.yaml'));
    };
    await expect(loadWithPromptFile('.env')).rejects.toThrow(/secrets file/);
    await expect(loadWithPromptFile('keys.md')).rejects.toThrow(/secrets file/);
    await expect(loadWithPromptFile('../eval-private/notes.md')).rejects.toThrow(
      /must live inside/,
    );
    await expect(loadWithPromptFile('linked.md')).rejects.toThrow(/not link outside/);
  });
});
