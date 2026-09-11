# Security audit note, 0.1.0

Date: 11 September 2026. Scope: the `@aymanx/judgekappa` package (core, report,
CLI) and the static site. Method: threat model walk through, code review of
every input boundary, targeted tests, dependency audit.

## Threat model

judgekappa is a developer tool. The assets are: API keys in the environment,
the labelled dataset, and the integrity of the numbers it prints. The
adversaries considered are: a malicious dataset (items from an untrusted
source), a malicious or compromised model provider response, a malicious
config or prompt file shared between colleagues, a compromised dependency,
and a viewer of a shared HTML report.

## Findings and mitigations

| Area | Risk | Mitigation | Verified by |
| --- | --- | --- | --- |
| Keys in config | Key committed to git via `judges.yaml` | Config rejects `apiKey`, `api_key`, `key`, `token`; keys only from env | `io.test.ts` "refuses keys in config" |
| Keys in output | Key leaks through error text or logs | `redact()` applied to every warning, error and stored `error` field | `runner.test.ts` redact cases; `cli.test.ts` "never echoes a key" |
| Config as code | Config triggers execution | YAML core schema, no custom tags; prompts are placeholder substitution only; extract rules are data | `config` tests, `validateTemplate` |
| Regex from config | Catastrophic backtracking on hostile output | Pattern length cap (500), flags limited to `gimsu`, compiled once, run per response only | `validateExtractRule` |
| Path traversal | `promptFile: ../../etc/passwd` | Resolved path must start with the config directory | `io.test.ts` "refuses paths outside it" |
| SSRF via baseUrl | Config points a key at an attacker's host | `https` required except loopback; note that a user editing their own config is the trust boundary | `io.test.ts` "bad URLs" |
| Cache poisoning | Response written to an attacker chosen path | File name is the SHA-256 hex digest only; malformed keys throw | `fileCache` |
| Prototype pollution | JSON field path like `__proto__.x` | Dangerous segments refused in `getPath` | `runner.test.ts` "does not walk the prototype chain" |
| HTML injection | Item text or judge reply contains markup | Every value escaped (`esc`/`attr`); CSP `default-src 'none'`, script pinned by hash; no external resources | `render.test.ts` hostile input and CSP tests |
| CSV formula injection | Report opened in a spreadsheet runs `=CMD()` | Cells starting with `= + - @ \t \r` are prefixed with `'` | `io.test.ts` "neutralising spreadsheet formulas" |
| Resource exhaustion | Huge inputs | Caps on items, field size, prompt size, labels, judges, samples; bootstrap iterations clamped | `items.ts`, `config.ts`, `run.ts` |
| Provider response shape | Unexpected JSON crashes the run | Shape checked; failures recorded per item, run continues | adapters |
| Supply chain | Malicious dependency version | One runtime dependency; `minimumReleaseAge` 7 days; lockfile committed; Dependabot; `pnpm audit` in CI; npm provenance | `pnpm audit` clean at time of writing |
| Site | Tracking or third party scripts | Static export, no analytics, fonts bundled at build time, no cookies | manual review |

## Out of scope and known limitations

- judgekappa trusts the person editing `judges.yaml`. A colleague who can
  change your config can direct your key at any `https` host; review config
  changes as you would review code.
- The `label` extraction rule takes the last label mention in a response. A
  model that is prompt injected by item content could be steered to emit a
  different label. That is precisely the failure judgekappa exists to
  measure, but be aware that the disagreement table is the place it shows
  up, not an error.
- Cached responses are not encrypted at rest. Keep `.judgekappa/cache` out of
  shared storage if the data is sensitive.

## Dependency audit

```
pnpm audit --audit-level=moderate
```

Run on 11 September 2026: no known vulnerabilities. The runtime dependency
tree of the published package is `yaml` only.
