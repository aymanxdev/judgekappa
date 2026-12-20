# judgekappa

## 0.1.2

### Patch Changes

- The terminal report wraps the `unparsed` line onto several lines instead of running past 80 columns when many judges have unreadable replies. ([#5](https://github.com/aymanxdev/judgekappa/pull/5))
- The README shows a real run over NVIDIA's HelpSteer2 instead of placeholder images. ([#4](https://github.com/aymanxdev/judgekappa/pull/4))

## 0.1.1

### Fixed

- `judgekappa run` stops at the first missing or rejected API key instead
  of sending every remaining request. A fully cached replay still needs no
  key. ([#2](https://github.com/aymanxdev/judgekappa/pull/2))
- The demo's explanations now match the item they explain.
- "saved run to" shows the path as you gave it, not the full path.
- The disagreements section no longer says the judge and the humans agree
  on every item when no item could be compared.

## 0.1.0

First release.

### Added

- Stats: accuracy, Cohen's kappa (unweighted, linear, quadratic),
  Krippendorff's alpha (nominal, ordinal, interval, any number of raters,
  missing values), seeded percentile bootstrap intervals, agreement bands.
- Runner: Anthropic, OpenAI and OpenAI compatible providers over plain
  `fetch`, N samples with majority vote and self consistency, retries with
  backoff, content hash file cache, regex, JSON and label extraction rules.
- Input: CSV and JSONL items with one or more human raters and an optional
  category; validated `judges.yaml` with an optional gate section.
- Report model: per judge kappa with intervals, alpha, chance agreement,
  confusion matrix, per category kappa, judge versus judge agreement,
  disagreements with lenient or harsh direction, human ceiling.
- Outputs: 80 column terminal report, self contained HTML report with
  filterable disagreements, JSON, CSV.
- CLI: `run`, `report`, `compare`, `gate`, `init`, `demo`.
- Security: keys from environment only, redaction, no code execution from
  config, escaped HTML with a hash pinned content security policy, CSV
  formula neutralisation. See `SECURITY.md`.
