import { cliVersion } from './demo-data';

/** One place for every fact the site repeats. */
export const site = {
  name: 'judgekappa',
  tagline: 'Does your judge agree with you?',
  description:
    'judgekappa measures how far your LLM judge agrees with your human labels: Cohen’s kappa, Krippendorff’s alpha, a confusion matrix and the disagreements worth reading.',
  url: 'https://judgekappa.netlify.app',
  packageName: 'judgekappa',
  version: cliVersion,
  repo: 'https://github.com/aymanxdev/judgekappa',
  npm: 'https://www.npmjs.com/package/judgekappa',
  author: { name: 'Ayman', url: 'https://github.com/aymanxdev' },
  year: 2026,
} as const;

export const links = {
  issues: `${site.repo}/issues`,
  changelog: `${site.repo}/blob/main/packages/cli/CHANGELOG.md`,
  contributing: `${site.repo}/blob/main/CONTRIBUTING.md`,
  security: `${site.repo}/blob/main/SECURITY.md`,
  licence: `${site.repo}/blob/main/LICENSE`,
  conduct: `${site.repo}/blob/main/CODE_OF_CONDUCT.md`,
  releases: `${site.repo}/releases`,
} as const;

export type InstallerKey = 'pnpm' | 'npm' | 'npx';

export const installers: Record<InstallerKey, { label: string; cmd: string; note: string }> = {
  pnpm: {
    label: 'pnpm',
    cmd: `pnpm add -D ${site.packageName}`,
    note: 'Recommended. Adds judgekappa to your project so it runs in CI with the same version every time. Run it with pnpm judgekappa.',
  },
  npm: {
    label: 'npm',
    cmd: `npm install -D ${site.packageName}`,
    note: 'Works anywhere Node 22 or newer runs (on Node 26, 26.15.1 or newer). One runtime dependency (a YAML parser), nothing to compile.',
  },
  npx: {
    label: 'npx',
    cmd: `npx ${site.packageName} demo`,
    note: 'Try it without installing anything. demo prints a full report over synthetic data, no API keys needed.',
  },
};

export interface SearchEntry {
  id: string;
  group: 'start' | 'output' | 'more';
  title: string;
  hint: string;
  keys: string;
}

export const searchIndex: SearchEntry[] = [
  {
    id: 'overview',
    group: 'start',
    title: 'Overview',
    hint: 'What judgekappa measures and why',
    keys: 'intro home kappa agreement',
  },
  {
    id: 'install',
    group: 'start',
    title: 'Install',
    hint: 'pnpm, npm or npx',
    keys: 'pnpm npm npx setup node',
  },
  {
    id: 'quickstart',
    group: 'start',
    title: 'Quickstart',
    hint: 'Labels, judge file, report',
    keys: 'csv jsonl yaml first run',
  },
  {
    id: 'why',
    group: 'start',
    title: 'Why not accuracy',
    hint: 'Chance agreement and the human ceiling',
    keys: 'accuracy chance prior ceiling',
  },
  {
    id: 'terminal',
    group: 'output',
    title: 'Terminal report',
    hint: '80 column agreement table and matrix',
    keys: 'cli terminal ansi no_color 80 columns',
  },
  {
    id: 'terminal',
    group: 'output',
    title: 'Confusion matrix',
    hint: 'Rows human, columns judge',
    keys: 'matrix confusion diagonal lenient',
  },
  {
    id: 'report',
    group: 'output',
    title: 'Disagreements',
    hint: 'Filter by label, category and text',
    keys: 'disagreement reason filter search table',
  },
  {
    id: 'report',
    group: 'output',
    title: 'HTML report',
    hint: 'Self contained file with per category chart',
    keys: 'html chart category export',
  },
  {
    id: 'metrics',
    group: 'output',
    title: 'Metrics reference',
    hint: 'kappa, alpha, acc, n and the bands',
    keys: 'cohen krippendorff alpha bands interpretation',
  },
  {
    id: 'ci',
    group: 'output',
    title: 'CI gate',
    hint: 'judgekappa gate and floors in judges.yaml',
    keys: 'ci github actions gate exit floor',
  },
  {
    id: 'library',
    group: 'output',
    title: 'Library use',
    hint: 'Import the stats and runner from TypeScript',
    keys: 'import api typescript programmatic',
  },
  {
    id: 'faq',
    group: 'more',
    title: 'FAQ',
    hint: 'Sample size, providers, label sets',
    keys: 'faq questions items providers',
  },
];
