# Contributing to judgekappa

Thanks for looking. Small, focused pull requests are the easiest to review
and the most likely to be merged quickly.

## Setup

```sh
git clone https://github.com/aymanxdev/judgekappa.git
cd judgekappa
pnpm install          # pnpm only; npm and yarn lockfiles are not accepted
pnpm build            # builds core, report and cli in order
pnpm test             # vitest across the workspace
pnpm lint             # biome (format + lint); pnpm lint:fix to apply
pnpm typecheck
```

Node 22 or newer (on Node 26, 26.15.1 or newer: earlier 26 releases have a
critical JSON.parse flaw, CVE-2026-143945, and judgekappa refuses to run on
them). The workspace pins `minimumReleaseAge` to seven days so a freshly
published dependency version is never resolved.

## Layout

```
packages/core     stats, runner, providers, config, report model   (@judgekappa/core, private)
packages/report   self contained HTML report                        (@judgekappa/report, private)
packages/cli      the judgekappa command and the public library       (judgekappa, published)
apps/site         landing page and docs, Next.js static export
examples/         runnable examples
docs/             assets and notes
```

The published package bundles core and report, so users install one thing.

## Ground rules

- **No new runtime dependencies** without a discussion first. The whole point
  of the stats module is that it is small and readable.
- **Statistics need a worked example.** A change to kappa, alpha or the
  bootstrap must come with a test against a published or hand computed value,
  not just against the previous implementation.
- **Reports are snapshot tested.** If you change output, run
  `pnpm test -- -u` and include the snapshot diff in the PR so it can be
  reviewed.
- **Security boundaries stay where they are.** Keys from the environment
  only, no code execution from config, everything escaped in HTML. See
  `SECURITY.md`. If a change touches an input boundary, say so in the PR.
- **British English** in prose, comments and docs. No em dashes.
- **Keep it 80 columns** in the terminal report, and make sure `NO_COLOR=1`
  loses nothing.

## Changes and releases

This repository uses [changesets](https://github.com/changesets/changesets).
For any user visible change run `pnpm changeset`, pick a bump, and write one
line in Conventional Commits style, such as `fix: wrap the unparsed line (#5)`.
The changelog adds an emoji per type; see `.changeset/README.md` for the list.
To release, a maintainer runs `pnpm version-packages` on a branch and opens a
version PR; merging it lets the release workflow stage the new version on npm,
where a maintainer approves it with 2FA before it goes public, and drafts the
GitHub release notes from the changelog.

## Commit and PR hygiene

- PR titles follow [Conventional Commits](https://www.conventionalcommits.org),
  for example `fix: wrap the unparsed line` or `docs(readme): add badges`. PRs
  are squash merged, so the title becomes the commit on main. CI checks it.
- One topic per PR. Refactors separate from behaviour changes.
- Describe what changed and why; link the issue if there is one.
- Never include secrets, personal data or real customer content in tests,
  fixtures or examples. Use placeholders such as `user@example.com`.
- CI must be green: lint, typecheck, build, test and audit.

## Reporting bugs

Use the bug template. A minimal `items.csv` and `judges.yaml` that reproduce
the problem (with the `fake` provider or a local OpenAI compatible server if
you can) turn a day of guessing into a ten minute fix.

## Code of conduct

Be kind. See `CODE_OF_CONDUCT.md`.
