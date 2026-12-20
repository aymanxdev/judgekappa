// Fails CI when a pending changeset does not start with a Conventional
// Commits type, so the changelog stays consistent and the release never
// breaks at version time.
//   node .github/scripts/check-changesets.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseConventionalSummary } = require('../../.changeset/changelog.cjs');

const changesetFolder = new URL('../../.changeset/', import.meta.url);
const changesetFileNames = readdirSync(changesetFolder).filter(
  (fileName) => fileName.endsWith('.md') && fileName !== 'README.md',
);

const problems = changesetFileNames.flatMap((fileName) => {
  const fileText = readFileSync(new URL(fileName, changesetFolder), 'utf8');
  const summaryAfterFrontmatter = fileText
    .split(/^---\s*$/m)
    .slice(2)
    .join('---');
  const { problem } = parseConventionalSummary(summaryAfterFrontmatter);
  return problem ? [`.changeset/${fileName}: ${problem}`] : [];
});

if (problems.length > 0) {
  process.stderr.write(`${problems.join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`${changesetFileNames.length} changesets follow Conventional Commits\n`);
