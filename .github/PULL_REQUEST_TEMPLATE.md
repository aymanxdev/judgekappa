## What

<!-- One or two sentences. What changes for a user? -->

## Why

<!-- The problem this solves, or the issue it closes. -->

## Checklist

- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm build` and `pnpm test` pass locally
- [ ] Stats changes come with a worked example test, not just a regression test
- [ ] Output changes include the snapshot diff, and the terminal report still fits 80 columns with `NO_COLOR=1`
- [ ] Input boundaries (config, items, provider responses, HTML) are unchanged, or the change is called out here
- [ ] A changeset was added (`pnpm changeset`) if users would notice
- [ ] No secrets, personal data or real customer content in tests or examples
