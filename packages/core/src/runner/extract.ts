import type { ExtractRule } from '../types.js';

export interface Extracted {
  label: string | null;
  confidence?: number;
  reason?: string;
}

const MAX_PATTERN_LENGTH = 500;
const ALLOWED_FLAGS = /^[gimsu]*$/;

/** Validate an extraction rule up front so bad config fails before any API call. */
export function validateExtractRule(rule: ExtractRule, where: string): void {
  switch (rule.type) {
    case 'regex': {
      if (typeof rule.pattern !== 'string' || rule.pattern.length === 0) {
        throw new Error(`${where}: regex extract needs a non-empty 'pattern'`);
      }
      if (rule.pattern.length > MAX_PATTERN_LENGTH) {
        throw new Error(`${where}: regex pattern is longer than ${MAX_PATTERN_LENGTH} characters`);
      }
      if (rule.flags !== undefined && !ALLOWED_FLAGS.test(rule.flags)) {
        throw new Error(`${where}: regex flags may only include g, i, m, s and u`);
      }
      try {
        new RegExp(rule.pattern, rule.flags ?? '');
      } catch (err) {
        throw new Error(`${where}: invalid regex: ${(err as Error).message}`);
      }
      if (rule.group !== undefined && (!Number.isInteger(rule.group) || rule.group < 0)) {
        throw new Error(`${where}: regex 'group' must be a non-negative integer`);
      }
      return;
    }
    case 'json': {
      if (typeof rule.field !== 'string' || rule.field.length === 0) {
        throw new Error(`${where}: json extract needs a non-empty 'field'`);
      }
      return;
    }
    case 'label':
      return;
    default:
      throw new Error(`${where}: unknown extract type '${(rule as { type: string }).type}'`);
  }
}

function convertExtractedValueToString(value: unknown): string | null {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return null;
}

/** Map free text to a label from the set, case and whitespace insensitive. */
export function normaliseLabel(text: unknown, labels: ReadonlyArray<string>): string | null {
  const extractedText = convertExtractedValueToString(text);
  if (extractedText === null) {
    return null;
  }
  const cleaned = extractedText
    .trim()
    .replace(/^["'`*_\s]+|["'`*_.\s]+$/g, '')
    .toLowerCase();
  for (const label of labels) {
    if (label.toLowerCase() === cleaned) {
      return label;
    }
  }
  return null;
}

/**
 * Apply a rule to raw model output. Never throws on bad output: a response the
 * rule cannot read yields a null label, which the report counts as a parse failure.
 */
export function extractLabel(
  raw: string,
  rule: ExtractRule,
  labels: ReadonlyArray<string>,
): Extracted {
  switch (rule.type) {
    case 'regex': {
      const flags = rule.flags ?? 'i';
      const re = new RegExp(rule.pattern, flags.replace('g', ''));
      const match = re.exec(raw);
      if (!match) {
        return { label: null };
      }
      const group = rule.group ?? (match.length > 1 ? 1 : 0);
      return { label: normaliseLabel(match[group], labels) };
    }
    case 'json': {
      const obj = firstJsonObject(raw);
      if (!obj) {
        return { label: null };
      }
      const out: Extracted = { label: normaliseLabel(getPath(obj, rule.field), labels) };
      if (rule.confidenceField) {
        const c = Number(getPath(obj, rule.confidenceField));
        if (Number.isFinite(c)) {
          out.confidence = c;
        }
      }
      if (rule.reasonField) {
        const r = getPath(obj, rule.reasonField);
        if (typeof r === 'string') {
          out.reason = r.slice(0, 2000);
        }
      }
      return out;
    }
    case 'label':
      return { label: lastLabelMention(raw, labels) };
  }
}

/** Last whole word occurrence of any label. Models reason first and conclude last. */
export function lastLabelMention(raw: string, labels: ReadonlyArray<string>): string | null {
  let best: { index: number; label: string } | null = null;
  for (const label of labels) {
    const re = new RegExp(`(^|[^A-Za-z0-9_])${escapeRegExp(label)}(?=$|[^A-Za-z0-9_])`, 'gi');
    let m: RegExpExecArray | null = re.exec(raw);
    while (m !== null) {
      const index = m.index + (m[1]?.length ?? 0);
      if (best === null || index > best.index) {
        best = { index, label };
      }
      if (m[0].length === 0) {
        re.lastIndex++;
      }
      m = re.exec(raw);
    }
  }
  return best?.label ?? null;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Find and parse the first balanced JSON object in a string. */
export function firstJsonObject(text: string): Record<string, unknown> | null {
  const start = text.indexOf('{');
  if (start === -1) {
    return null;
  }
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          const parsed: unknown = JSON.parse(text.slice(start, i + 1));
          return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function getPath(obj: Record<string, unknown>, path: string): unknown {
  let cur: unknown = obj;
  for (const part of path.split('.')) {
    if (cur === null || typeof cur !== 'object') {
      return undefined;
    }
    if (part === '__proto__' || part === 'constructor' || part === 'prototype') {
      return undefined;
    }
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}
