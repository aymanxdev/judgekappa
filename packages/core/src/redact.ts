/**
 * Scrub anything that looks like a credential before it reaches a log line,
 * an error message or a file on disk. Deliberately over eager: a false
 * positive costs a few asterisks, a false negative costs a key.
 */
const RULES: ReadonlyArray<{ re: RegExp; to: string }> = [
  // Anthropic, OpenAI and similar prefixed keys.
  { re: /\bsk-(?:ant-)?[A-Za-z0-9_-]{12,}\b/g, to: '[redacted]' },
  // GitHub tokens.
  { re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, to: '[redacted]' },
  // AWS access key ids.
  { re: /\bAKIA[0-9A-Z]{16}\b/g, to: '[redacted]' },
  // Google API keys.
  { re: /\bAIza[0-9A-Za-z_-]{30,}\b/g, to: '[redacted]' },
  // Bearer tokens in headers or prose.
  { re: /\b(Bearer|Token)\s+[A-Za-z0-9._~+/=-]{16,}/gi, to: '$1 [redacted]' },
  // key=value style assignments.
  {
    re: /\b([A-Za-z_]*(?:api[_-]?key|secret|token|password)[A-Za-z_]*)(\s*[:=]\s*["']?)[^\s"',;]{8,}/gi,
    to: '$1$2[redacted]',
  },
  // Long hex blobs that are very likely secrets.
  { re: /\b[A-Fa-f0-9]{40,}\b/g, to: '[redacted]' },
];

/** Shorter values are too likely to match ordinary words in a message. */
const MINIMUM_REMEMBERED_SECRET_LENGTH = 8;
const secretValuesReadThisProcess = new Set<string>();

/**
 * Remember a key value that was actually read, so redact() removes it by value
 * even when it has no recognisable shape, for example when a server echoes it
 * back in an error message.
 */
export function rememberSecretForRedaction(secretValue: string): void {
  if (secretValue.length >= MINIMUM_REMEMBERED_SECRET_LENGTH) {
    secretValuesReadThisProcess.add(secretValue);
  }
}

/**
 * Remove only the exact key values read in this process. Unlike redact(), it
 * never touches ordinary text, so a model reply can still be read for its label.
 */
export function removeRememberedSecrets(text: string): string {
  let scrubbedText = text;
  for (const secretValue of secretValuesReadThisProcess) {
    scrubbedText = scrubbedText.split(secretValue).join('[redacted]');
  }
  return scrubbedText;
}

export function redact(text: string): string {
  let out = removeRememberedSecrets(text);
  for (const { re, to } of RULES) {
    out = out.replace(re, to);
  }
  return out;
}

/** Wrap an Error so its message and stack are redacted. */
export function redactError(err: unknown): Error {
  if (err instanceof Error) {
    const e = new Error(redact(err.message));
    e.name = err.name;
    if (err.stack) {
      e.stack = redact(err.stack);
    }
    return e;
  }
  return new Error(redact(String(err)));
}
