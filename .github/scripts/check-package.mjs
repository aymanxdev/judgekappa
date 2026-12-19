// Fails the release if the package about to be staged contains anything
// unexpected. Reads the JSON from `pnpm stage publish --dry-run --json`.
//   node .github/scripts/check-package.mjs dry-run.json
import { readFileSync } from 'node:fs';

const MAX_UNPACKED_BYTES = 2_000_000;
const ALLOWED = [
  /^dist\/[\w.-]+\.(js|js\.map|d\.ts)$/,
  /^README\.md$/,
  /^LICENSE$/,
  /^package\.json$/,
];

const summary = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const pkg = summary.judgekappa;
if (!pkg) {
  throw new Error(`no judgekappa entry in the dry run: ${JSON.stringify(summary)}`);
}

const problems = [];
const paths = pkg.files.map((f) => f.path);
for (const path of paths) {
  if (!ALLOWED.some((re) => re.test(path))) {
    problems.push(`unexpected file: ${path}`);
  }
}
for (const required of [
  'dist/cli.js',
  'dist/index.js',
  'dist/index.d.ts',
  'README.md',
  'LICENSE',
]) {
  if (!paths.includes(required)) {
    problems.push(`missing file: ${required}`);
  }
}
if (pkg.unpackedSize > MAX_UNPACKED_BYTES) {
  problems.push(`unpacked size ${pkg.unpackedSize} bytes is over ${MAX_UNPACKED_BYTES}`);
}

if (problems.length > 0) {
  console.error(`judgekappa@${pkg.version} failed the package check:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(
  `judgekappa@${pkg.version}: ${paths.length} files, ${pkg.unpackedSize} bytes unpacked, ok`,
);
