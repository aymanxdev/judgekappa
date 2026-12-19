/**
 * RFC 4180 CSV reader and writer. Small on purpose: quoted fields, escaped
 * quotes, embedded newlines, CRLF or LF line endings, and nothing else.
 */

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  // Strip a UTF-8 byte order mark.
  if (text.charCodeAt(0) === 0xfeff) {
    i = 1;
  }
  for (; i < text.length; i++) {
    const ch = text[i] as string;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i++;
      }
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (inQuotes) {
    throw new Error('CSV: unterminated quoted field');
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  // Drop trailing blank lines.
  while (rows.length > 0) {
    const last = rows[rows.length - 1] as string[];
    if (last.length === 1 && last[0] === '') {
      rows.pop();
    } else {
      break;
    }
  }
  return rows;
}

/** Parse CSV with a header row into objects keyed by header. */
export function parseCsvObjects(text: string): Record<string, string>[] {
  const rows = parseCsv(text);
  const header = rows.shift();
  if (!header) {
    return [];
  }
  const keys = header.map((h) => h.trim());
  return rows.map((row, r) => {
    if (row.length > keys.length) {
      throw new Error(
        `CSV: row ${r + 2} has ${row.length} fields but the header has ${keys.length}`,
      );
    }
    const obj: Record<string, string> = {};
    keys.forEach((k, i) => {
      obj[k] = row[i] ?? '';
    });
    return obj;
  });
}

export function csvField(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  // Prefix cells that a spreadsheet would treat as a formula.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(rows: ReadonlyArray<ReadonlyArray<unknown>>): string {
  return `${rows.map((r) => r.map(csvField).join(',')).join('\n')}\n`;
}
