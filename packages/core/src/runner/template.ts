import type { Item } from '../types.js';

const VARIABLES = new Set(['input', 'output', 'labels', 'id', 'category']);

/** Every {{name}} placeholder in a template. */
export function templateVariables(template: string): string[] {
  const out = new Set<string>();
  for (const m of template.matchAll(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g)) {
    out.add(m[1] as string);
  }
  return [...out];
}

export function validateTemplate(template: string, where: string): void {
  if (typeof template !== 'string' || template.trim() === '') {
    throw new Error(`${where}: prompt is empty`);
  }
  const unknown = templateVariables(template).filter((v) => !VARIABLES.has(v));
  if (unknown.length > 0) {
    throw new Error(
      `${where}: unknown template variable(s) ${unknown.map((v) => `{{${v}}}`).join(', ')}. ` +
        `Available: ${[...VARIABLES].map((v) => `{{${v}}}`).join(', ')}`,
    );
  }
}

/**
 * Plain placeholder substitution. There is deliberately no expression
 * language: a prompt file can never execute anything.
 */
export function renderPrompt(template: string, item: Item, labels: ReadonlyArray<string>): string {
  const values: Record<string, string> = {
    input: item.input,
    output: item.output,
    labels: labels.join(', '),
    id: item.id,
    category: item.category ?? '',
  };
  return template.replace(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g, (whole, name: string) =>
    name in values ? (values[name] as string) : whole,
  );
}
