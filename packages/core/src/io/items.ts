import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { validateLabels } from '../config.js';
import type { Item } from '../types.js';
import { parseCsvObjects } from './csv.js';

const MAX_ITEMS = 100_000;
const MAX_FIELD_BYTES = 1_000_000;
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/;

export class ItemsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ItemsError';
  }
}

export interface LoadItemsOptions {
  /** Known label set. When given, every human label is checked against it. */
  labels?: ReadonlyArray<string>;
}

export interface LoadedItems {
  items: Item[];
  /** Label set: the one passed in, or inferred from the human labels in file order. */
  labels: string[];
  /** Highest number of human raters on any item. */
  raters: number;
}

/** Parse JSON Lines: one object per non-empty line. */
export function parseJsonl(text: string): unknown[] {
  const out: unknown[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = (lines[i] as string).trim();
    if (line === '') {
      continue;
    }
    try {
      out.push(JSON.parse(line));
    } catch (err) {
      throw new ItemsError(`line ${i + 1}: invalid JSON (${(err as Error).message})`);
    }
  }
  return out;
}

function asString(v: unknown): string | null {
  if (typeof v === 'string') {
    return v;
  }
  if (typeof v === 'number' || typeof v === 'boolean') {
    return String(v);
  }
  return null;
}

/**
 * Turn a raw record into an Item. Accepts:
 *   - human_label (string), plus human_label_2, human_label_3, ... for extra raters
 *   - human_labels (array, JSONL) or a "|" separated string (CSV)
 *   - labels (array) as a synonym for human_labels
 */
export function toItem(record: unknown, index: number): Item {
  const where = `item ${index + 1}`;
  if (record === null || typeof record !== 'object' || Array.isArray(record)) {
    throw new ItemsError(`${where}: expected an object`);
  }
  const r = record as Record<string, unknown>;
  const id = asString(r.id)?.trim() ?? '';
  if (!ID_RE.test(id)) {
    throw new ItemsError(
      `${where}: 'id' is required (letters, digits and . _ : / -, up to 128 characters)`,
    );
  }
  const input = asString(r.input);
  const output = asString(r.output);
  if (input === null) {
    throw new ItemsError(`${where} (${id}): 'input' is required`);
  }
  if (output === null) {
    throw new ItemsError(`${where} (${id}): 'output' is required`);
  }
  for (const [k, v] of [
    ['input', input],
    ['output', output],
  ] as const) {
    if (Buffer.byteLength(v) > MAX_FIELD_BYTES) {
      throw new ItemsError(`${where} (${id}): '${k}' is larger than ${MAX_FIELD_BYTES} bytes`);
    }
  }

  const humanLabels: string[] = [];
  const multi = r.human_labels ?? r.labels;
  if (Array.isArray(multi)) {
    for (const v of multi) {
      const s = asString(v);
      if (s !== null && s.trim() !== '') {
        humanLabels.push(s.trim());
      }
    }
  } else if (typeof multi === 'string') {
    for (const part of multi.split('|')) {
      if (part.trim() !== '') {
        humanLabels.push(part.trim());
      }
    }
  }
  const single = asString(r.human_label);
  if (single !== null && single.trim() !== '') {
    humanLabels.unshift(single.trim());
  }
  for (let n = 2; n <= 16; n++) {
    const extra = asString(r[`human_label_${n}`]);
    if (extra !== null && extra.trim() !== '') {
      humanLabels.push(extra.trim());
    }
  }
  if (humanLabels.length === 0) {
    throw new ItemsError(`${where} (${id}): needs a 'human_label' (or 'human_labels')`);
  }

  const item: Item = { id, input, output, humanLabels };
  const category = asString(r.category)?.trim();
  if (category) {
    if (category.length > 60) {
      throw new ItemsError(`${where} (${id}): 'category' is too long`);
    }
    item.category = category;
  }
  return item;
}

/** Validate a list of items: unique ids, labels in the set, size caps. */
export function validateItems(items: Item[], options: LoadItemsOptions = {}): LoadedItems {
  if (items.length === 0) {
    throw new ItemsError('no items found');
  }
  if (items.length > MAX_ITEMS) {
    throw new ItemsError(`more than ${MAX_ITEMS} items`);
  }
  const ids = new Set<string>();
  for (const it of items) {
    if (ids.has(it.id)) {
      throw new ItemsError(`duplicate item id '${it.id}'`);
    }
    ids.add(it.id);
  }
  let labels: string[];
  if (options.labels) {
    labels = validateLabels([...options.labels]);
  } else {
    const seen: string[] = [];
    for (const it of items) {
      for (const l of it.humanLabels) {
        if (!seen.includes(l)) {
          seen.push(l);
        }
      }
    }
    labels = validateLabels(seen, 'human labels');
  }
  const lookup = new Map(labels.map((l) => [l.toLowerCase(), l] as const));
  let raters = 0;
  for (const it of items) {
    it.humanLabels = it.humanLabels.map((l) => {
      const canonical = lookup.get(l.toLowerCase());
      if (!canonical) {
        throw new ItemsError(
          `item '${it.id}': human label '${l}' is not one of ${labels.join(', ')}`,
        );
      }
      return canonical;
    });
    raters = Math.max(raters, it.humanLabels.length);
  }
  return { items, labels, raters };
}

/** Parse items from CSV or JSONL text. `format` defaults from the file name. */
export function parseItems(
  text: string,
  format: 'csv' | 'jsonl',
  options: LoadItemsOptions = {},
): LoadedItems {
  const records: unknown[] = format === 'csv' ? parseCsvObjects(text) : parseJsonl(text);
  const items = records.map((r, i) => toItem(r, i));
  return validateItems(items, options);
}

export function detectFormat(path: string): 'csv' | 'jsonl' {
  const ext = extname(path).toLowerCase();
  if (ext === '.csv') {
    return 'csv';
  }
  if (ext === '.jsonl' || ext === '.ndjson' || ext === '.json') {
    return 'jsonl';
  }
  throw new ItemsError(`cannot tell the format of '${path}': use .csv or .jsonl`);
}

export async function loadItems(
  path: string,
  options: LoadItemsOptions = {},
): Promise<LoadedItems> {
  const format = detectFormat(path);
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (err) {
    throw new ItemsError(`cannot read '${path}': ${(err as Error).message}`);
  }
  return parseItems(text, format, options);
}
