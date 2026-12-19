// Build items.csv for this example from NVIDIA's HelpSteer2 dataset (CC BY 4.0).
//
//   node prepare.mjs              200 items, seed 7
//   node prepare.mjs --n 50       fewer items for a cheaper first run
//
// Downloads two files from a pinned revision on Hugging Face, checks their
// SHA-256, and keeps them in .data/ so later runs work offline. Node 22+,
// no dependencies.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { gunzipSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const REVISION = '990b2711a36180dd19d9c94b8627844866f8982a';
const BASE = `https://huggingface.co/datasets/nvidia/HelpSteer2/resolve/${REVISION}`;
const FILES = {
  validation: {
    remote: 'validation.jsonl.gz',
    sha256: '610eeb5289494d613c4c0f70aade2df8df0b499f3a24e76d232f74e6909d010a',
  },
  disagreements: {
    remote: 'disagreements/disagreements.jsonl.gz',
    sha256: '53435e0e2926620bf08ce91f278d7368ee6903f416a47764fe8839f3b71b3ab4',
  },
};
const SCORES = new Set([0, 1, 2, 3, 4]);

const { values } = parseArgs({
  options: {
    n: { type: 'string', default: '200' },
    seed: { type: 'string', default: '7' },
    out: { type: 'string', default: 'items.csv' },
  },
});
const n = Number(values.n);
const seed = Number(values.seed);
if (!Number.isInteger(n) || n < 1) {
  throw new Error('--n must be a positive whole number');
}
if (!Number.isInteger(seed)) {
  throw new Error('--seed must be a whole number');
}

async function load(file) {
  const dir = join(here, '.data');
  const local = join(dir, file.remote.replaceAll('/', '_'));
  let bytes;
  if (existsSync(local)) {
    bytes = readFileSync(local);
  } else {
    process.stderr.write(`downloading ${file.remote} ...\n`);
    const res = await fetch(`${BASE}/${file.remote}`);
    if (!res.ok) {
      throw new Error(`download failed: ${res.status} ${res.statusText}`);
    }
    bytes = Buffer.from(await res.arrayBuffer());
  }
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (digest !== file.sha256) {
    throw new Error(`${file.remote}: checksum mismatch (got ${digest}); delete .data/ and retry`);
  }
  if (!existsSync(local)) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(local, bytes);
  }
  return gunzipSync(bytes)
    .toString('utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line));
}

// Multi-turn prompts use NeMo markers; turn them into plain speaker labels.
function readable(prompt) {
  if (!prompt.includes('<extra_id_1>')) {
    return prompt;
  }
  const text = `User: ${prompt}`
    .replaceAll('\n<extra_id_1>Assistant\n', '\n\nAssistant: ')
    .replaceAll('\n<extra_id_1>User\n', '\n\nUser: ');
  if (text.includes('<extra_id_1>')) {
    throw new Error('unexpected turn marker in a prompt');
  }
  return text;
}

// Small seeded generator (mulberry32) so the sample is the same on every machine.
function random(s) {
  let a = s >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const csvField = (v) => `"${String(v).replaceAll('"', '""')}"`;

const validation = await load(FILES.validation);
const disagreements = await load(FILES.disagreements);

// Individual annotator scores, keyed by prompt and response. A pair that
// appears twice is ambiguous and skipped.
const raters = new Map();
const seen = new Set();
for (const row of disagreements) {
  const key = `${row.prompt}\u0000${row.response}`;
  if (seen.has(key)) {
    raters.delete(key);
  } else {
    raters.set(key, row.helpfulness);
  }
  seen.add(key);
}

const pool = [];
validation.forEach((row, index) => {
  const scores = (raters.get(`${row.prompt}\u0000${row.response}`) ?? []).filter((s) =>
    SCORES.has(s),
  );
  if (scores.length < 2) {
    return;
  }
  pool.push({ index, row, scores });
});
if (n > pool.length) {
  throw new Error(`--n is larger than the ${pool.length} usable items`);
}

const next = random(seed);
for (let i = pool.length - 1; i > 0; i--) {
  const j = Math.floor(next() * (i + 1));
  [pool[i], pool[j]] = [pool[j], pool[i]];
}
const sample = pool.slice(0, n).sort((a, b) => a.index - b.index);

const width = Math.max(...sample.map((s) => s.scores.length));
const header = ['id', 'category', 'input', 'output', 'human_label'];
for (let r = 2; r <= width; r++) {
  header.push(`human_label_${r}`);
}
const lines = [header.join(',')];
for (const { index, row, scores } of sample) {
  const labels = Array.from({ length: width }, (_, r) => (r < scores.length ? scores[r] : ''));
  lines.push(
    [
      `hs2-val-${String(index).padStart(4, '0')}`,
      row.prompt.includes('<extra_id_1>') ? 'multi-turn' : 'single-turn',
      readable(row.prompt),
      row.response,
      ...labels,
    ]
      .map(csvField)
      .join(','),
  );
}
writeFileSync(join(here, values.out), `${lines.join('\n')}\n`);

const multi = sample.filter((s) => s.row.prompt.includes('<extra_id_1>')).length;
process.stdout.write(
  `wrote ${values.out}: ${sample.length} items (${multi} multi-turn), ` +
    `${width} rater columns, seed ${seed}\n`,
);
