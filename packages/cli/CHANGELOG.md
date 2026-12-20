# judgekappa

## 0.1.2

### Patch Changes

- 🐛 **fix:** wrap the `unparsed` line in the terminal report so it stays within 80 columns when many judges have unreadable replies ([#5](https://github.com/aymanxdev/judgekappa/pull/5))
- 📝 **docs:** show a real run over NVIDIA's HelpSteer2 in the README instead of placeholder images ([#4](https://github.com/aymanxdev/judgekappa/pull/4))

## 0.1.1

### Patch Changes

- 🐛 **fix:** stop `judgekappa run` at the first missing or rejected API key instead of sending every remaining request; a fully cached replay still needs no key ([#2](https://github.com/aymanxdev/judgekappa/pull/2))
- 🐛 **fix:** match each demo explanation to the item it explains ([#2](https://github.com/aymanxdev/judgekappa/pull/2))
- 🐛 **fix:** show the "saved run to" path as you gave it, not the full path ([#2](https://github.com/aymanxdev/judgekappa/pull/2))
- 🐛 **fix:** stop the disagreements section saying the judge and the humans agree on every item when no item could be compared ([#2](https://github.com/aymanxdev/judgekappa/pull/2))

## 0.1.0

### Minor Changes

- ✨ **feat:** statistics: accuracy, Cohen's kappa (unweighted, linear, quadratic), Krippendorff's alpha (nominal, ordinal, interval, any number of raters, missing values), seeded percentile bootstrap intervals and agreement bands
- ✨ **feat:** runner: Anthropic, OpenAI and OpenAI compatible providers over plain `fetch`, N samples with majority vote and self consistency, retries with backoff, a content hash file cache, and regex, JSON and label extraction rules
- ✨ **feat:** input: CSV and JSONL items with one or more human raters and an optional category, and a validated `judges.yaml` with an optional gate section
- ✨ **feat:** report: per judge kappa with intervals, alpha, chance agreement, confusion matrix, per category kappa, judge versus judge agreement, lenient and harsh disagreements, and the human ceiling
- ✨ **feat:** outputs: an 80 column terminal report, a self contained HTML report with filterable disagreements, JSON and CSV
- ✨ **feat:** commands: `run`, `report`, `compare`, `gate`, `init` and `demo`
- ✨ **feat:** safe defaults: API keys come from the environment only and are redacted from output, configs never run code, the HTML report escapes everything, and CSV cells are neutralised against formulas (see `SECURITY.md`)
