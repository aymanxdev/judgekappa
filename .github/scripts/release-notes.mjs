// Prints the changelog section for one version, for the GitHub release notes.
//   node .github/scripts/release-notes.mjs 0.1.2
import { readFileSync } from 'node:fs';

const version = process.argv[2];
if (!version) {
  throw new Error('usage: node .github/scripts/release-notes.mjs <version>');
}
const changelogLines = readFileSync('packages/cli/CHANGELOG.md', 'utf8').split('\n');
const headingIndex = changelogLines.findIndex((line) => line.trim() === `## ${version}`);
if (headingIndex === -1) {
  throw new Error(`no "## ${version}" section in packages/cli/CHANGELOG.md`);
}
const linesAfterHeading = changelogLines.slice(headingIndex + 1);
const nextHeadingOffset = linesAfterHeading.findIndex((line) => line.startsWith('## '));
const sectionLines =
  nextHeadingOffset === -1 ? linesAfterHeading : linesAfterHeading.slice(0, nextHeadingOffset);
const installLine = `\n\n\`\`\`sh\npnpm add -D judgekappa@${version}\n\`\`\`\n`;
process.stdout.write(`${sectionLines.join('\n').trim()}${installLine}`);
