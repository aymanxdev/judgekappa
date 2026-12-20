# Changesets

Run `pnpm changeset` after a user visible change, choose the bump for
`judgekappa`, and write one line in Conventional Commits style, ending with
the pull request number when you know it:

```
fix: wrap the unparsed line in the terminal report (#5)
```

Allowed types: `feat` ✨, `fix` 🐛, `perf` ⚡️, `docs` 📝, `refactor` ♻️,
`test` ✅, `build` 📦, `ci` 👷, `chore` 🔧, `style` 💄, `revert` ⏪. Add `!`
after the type for a breaking change (💥). `changelog.cjs` turns the line
into the changelog entry with its emoji, and CI rejects a changeset that does
not follow the format.

Describe what changed for the user. Never describe a vulnerability in a
changelog line; security fixes are announced through a GitHub security
advisory instead (see `SECURITY.md`).

To release, a maintainer runs `pnpm version-packages` on a branch and opens a
version pull request. Merging it runs the release workflow, which stages the
new version on npm through trusted publishing (no token) with provenance and
drafts a GitHub release from the changelog. Nothing is public until a
maintainer approves the staged version on npmjs.com with a passkey and then
publishes the draft release.
