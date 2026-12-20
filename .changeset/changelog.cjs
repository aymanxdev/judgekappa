// Writes each changeset into packages/cli/CHANGELOG.md as a Conventional
// Commits line with an emoji:
//   fix: wrap the unparsed line (#5)
// becomes
//   - 🐛 **fix:** wrap the unparsed line ([#5](https://github.com/.../pull/5))
const REPOSITORY_URL = 'https://github.com/aymanxdev/judgekappa';

const EMOJI_FOR_COMMIT_TYPE = {
  feat: '✨',
  fix: '🐛',
  perf: '⚡️',
  docs: '📝',
  refactor: '♻️',
  test: '✅',
  build: '📦',
  ci: '👷',
  chore: '🔧',
  style: '💄',
  revert: '⏪',
};
const BREAKING_CHANGE_EMOJI = '💥';
const CONVENTIONAL_FIRST_LINE = /^(\w+)(\([a-z0-9-]+\))?(!)?: (\S.*)$/;
const PULL_REQUEST_REFERENCE = /\(#(\d+)\)/g;

/** Splits "fix(cli)!: text" into its parts, or explains what is wrong with it. */
function parseConventionalSummary(summary) {
  const [firstLine = '', ...followingLines] = summary.trim().split('\n');
  const match = CONVENTIONAL_FIRST_LINE.exec(firstLine.trim());
  if (!match) {
    return {
      problem: `"${firstLine}" must start with a Conventional Commits type, for example "fix: wrap the unparsed line"`,
    };
  }
  const [, commitType, scope = '', breakingMark = '', description] = match;
  if (!(commitType in EMOJI_FOR_COMMIT_TYPE)) {
    const allowedTypes = Object.keys(EMOJI_FOR_COMMIT_TYPE).join(', ');
    return { problem: `"${commitType}" is not one of: ${allowedTypes}` };
  }
  return { commitType, scope, isBreaking: breakingMark === '!', description, followingLines };
}

function linkPullRequestReferences(text) {
  return text.replace(
    PULL_REQUEST_REFERENCE,
    (_reference, pullRequestNumber) =>
      `([#${pullRequestNumber}](${REPOSITORY_URL}/pull/${pullRequestNumber}))`,
  );
}

async function getReleaseLine(changeset) {
  const parsed = parseConventionalSummary(changeset.summary);
  if (parsed.problem) {
    throw new Error(`changeset ${changeset.id}: ${parsed.problem}`);
  }
  const emoji = parsed.isBreaking
    ? BREAKING_CHANGE_EMOJI
    : EMOJI_FOR_COMMIT_TYPE[parsed.commitType];
  const breakingMark = parsed.isBreaking ? '!' : '';
  const firstLine = `- ${emoji} **${parsed.commitType}${parsed.scope}${breakingMark}:** ${linkPullRequestReferences(parsed.description)}`;
  const indentedFollowingLines = parsed.followingLines
    .filter((line) => line.trim() !== '')
    .map((line) => `  ${linkPullRequestReferences(line.trim())}`);
  return `\n${[firstLine, ...indentedFollowingLines].join('\n')}`;
}

// judgekappa bundles its internal packages, so their bumps never need a line.
async function getDependencyReleaseLine() {
  return '';
}

module.exports = { getReleaseLine, getDependencyReleaseLine, parseConventionalSummary };
