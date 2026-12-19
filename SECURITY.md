# Security policy

judgekappa runs on your machine or your CI runner, reads your data, and sends
prompts to the model providers you configure. This document says what it does
with secrets and data, what it refuses to do, and how to report a problem.

## Supported versions

The latest minor release on npm receives security fixes. Older minors get a
fix only if the issue is severe and the fix is small.

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Use [GitHub private vulnerability reporting](https://github.com/aymanxdev/judgekappa/security/advisories/new)
on this repository. You will get an acknowledgement within five working days
and a fix or a considered answer within thirty. Credit is given in the
changelog unless you ask otherwise.

## What judgekappa does with secrets

- API keys are read from environment variables: `ANTHROPIC_API_KEY`,
  `OPENAI_API_KEY`, or the variable named by `apiKeyEnv` in `judges.yaml`.
  `judgekappa run` fills in only those key variables from the nearest `.env`
  file (current folder up to the repository root; outside a repository, only
  the current folder). It ignores every other variable in the file, never
  overrides one already set and never prints values.
- `OPENAI_API_KEY` is only ever sent to api.openai.com. Any other host gets a
  key only when `apiKeyEnv` names one.
- A key appearing in a config file (`apiKey`, `api_key`, `key`, `token`) is a
  hard error, so a key cannot be committed by way of judgekappa config.
- Keys are placed only in the request header for the configured provider.
  They are never written to run files, reports, the cache, or stdout.
- Anything that looks like a credential (`sk-...`, `ghp_...`, `AKIA...`,
  bearer tokens, `KEY=value` assignments, long hex blobs) is redacted from
  log lines and error messages before they are printed or stored.
- judgekappa has no telemetry, no update check and makes no request to any
  host other than the provider endpoints in your config.

## What judgekappa does with your data

- Items (input, output, labels) are sent to the model provider named for each
  judge, inside the prompt you wrote. Nothing else leaves the machine.
- Provider responses are cached on disk under `.judgekappa/cache`, keyed by
  SHA-256 of the request, one JSON file per completion. File names are hex
  digests, so prompt content never shapes a path. Delete the directory to
  clear it. `judgekappa init` adds it to `.gitignore`.
- Run files and reports contain your items and raw model replies. Treat them
  as you treat the source data.

## Input handling

- Config files are parsed as YAML 1.2 core schema with a capped alias count.
  There is no custom tag support and no code execution from config.
- Prompts are plain `{{placeholder}}` substitution with a fixed variable set.
  There is no expression language, so a prompt file cannot run anything.
- Label extraction rules are data: a regex (length capped, flags restricted,
  compiled once and validated before any API call), a JSON field path (with
  `__proto__`, `constructor` and `prototype` refused), or a label scan.
- `promptFile` must resolve inside the directory that holds `judges.yaml`.
- `baseUrl` for OpenAI compatible endpoints must be `https`, except
  `localhost` and loopback addresses, which may use `http`.
- Items, prompts and config are size capped (1 MB per field, 200 KB per
  prompt, 100 000 items, 32 judges, 32 labels) and ids are restricted to a
  safe character set.
- CSV output prefixes cells that start with `=`, `+`, `-`, `@`, tab or
  carriage return, so a report opened in a spreadsheet cannot run a formula.
- The HTML report escapes every value, ships a content security policy that
  allows only its own inline styles and one script pinned by hash, and makes
  no network requests. It renders fully without JavaScript.

## Dependencies

The published package has one runtime dependency, the `yaml` parser. Dev
dependencies are audited in CI (`pnpm audit --audit-level=moderate`) and
kept current by Dependabot. pnpm's `minimumReleaseAge` is set to seven days
so a freshly published (possibly compromised) version is never pulled in
automatically. Releases are built by GitHub Actions and staged on npm
through trusted publishing, so no npm token exists to steal; each version
carries a signed provenance statement and becomes public only after a
maintainer approves it with a passkey. Workflow actions are pinned to
commit SHAs.

See `docs/security-audit.md` for the audit note from the initial release.
