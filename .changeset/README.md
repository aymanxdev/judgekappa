# Changesets

Run `pnpm changeset` after a user visible change, choose the bump for
`judgekappa`, and write one line for the changelog. The version
workflow turns accumulated changesets into a version pull request. Merging
it runs the release workflow, which stages the new version on npm through
trusted publishing (no token) with provenance. Nothing is public until a
maintainer approves the staged version on npmjs.com with a passkey.
