# judgekappa

[![npm](https://img.shields.io/npm/v/judgekappa)](https://www.npmjs.com/package/judgekappa)
[![CI](https://github.com/aymanxdev/judgekappa/actions/workflows/ci.yml/badge.svg)](https://github.com/aymanxdev/judgekappa/actions/workflows/ci.yml)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-blue)](https://github.com/aymanxdev/judgekappa/blob/main/LICENSE)

```sh
pnpm add -D judgekappa      # or: npm install -D judgekappa
```

**Does your LLM judge agree with your humans?** judgekappa measures it. Feed it
model outputs with human labels and one or more judge configs, and it reports
Cohen's kappa, Krippendorff's alpha, per category agreement, judge versus judge
agreement, bootstrap confidence intervals, and a side by side of every case
where the judge and the human differ.

![judgekappa running four judges over 200 human-labelled responses from NVIDIA's HelpSteer2](https://raw.githubusercontent.com/aymanxdev/judgekappa/main/docs/assets/judgekappa-terminal.gif)

Every eval tool assumes the judge is right. judgekappa sits next to Promptfoo,
DeepEval and your own harness and grades the grader.

## Twenty lines to a kappa

```sh
# 1. labels.csv: id, input, output, human_label (and optionally category, human_label_2)
# 2. judges.yaml: who is judging and how to read their answer
cat > judges.yaml <<'EOF'
labels: [pass, fail]
judges:
  - name: haiku-rubric
    provider: anthropic            # reads ANTHROPIC_API_KEY from the environment
    model: claude-haiku-4-5
    prompt: |
      Question: {{input}}
      Answer: {{output}}
      Grade the answer as one of {{labels}} and finish with "VERDICT: <label>".
    extract: { type: regex, pattern: 'VERDICT:\s*(\w+)' }
gate:
  kappa: 0.6                       # judgekappa gate exits 1 below this
EOF

# 3. run it
export ANTHROPIC_API_KEY=...
judgekappa run --items labels.csv --judges judges.yaml --html out/report.html
```

No key to hand? `judgekappa demo` prints a complete report over synthetic data,
and `judgekappa init` writes a 24 item example you can run as is.
For real human labels, [`examples/helpsteer2`](https://github.com/aymanxdev/judgekappa/tree/main/examples/helpsteer2) runs three
Claude judges over 200 responses scored by NVIDIA's HelpSteer2 annotators.

![The agreement table from that run: every judge scores between 0.27 and 0.35 kappa, against a human ceiling of 0.41](https://raw.githubusercontent.com/aymanxdev/judgekappa/main/docs/assets/judgekappa-terminal.png)

A real run over 200 responses from NVIDIA's HelpSteer2. Every judge lands in
the poor band, but so do the humans: five raters only agree with each other at
0.41, so the best judge (0.35) is close to the realistic best on this data.

## Why kappa and not accuracy

If 80 per cent of your items pass, a judge that always says "pass" is 80 per
cent accurate and tells you nothing. Cohen's kappa subtracts the agreement you
would get by chance from each side's label frequencies:

```
kappa = (observed agreement - expected agreement) / (1 - expected agreement)
```

That constant judge scores kappa 0. Two judges with the same accuracy can land
at 0.13 and 0.26, and only kappa tells them apart. Krippendorff's alpha
generalises this to several raters, missing labels and ordinal scales, which
is also how judgekappa computes the **human ceiling**: how well your annotators
agree with each other, so you know what "as good as a person" means on your
data. Bands: poor below 0.40, weak to 0.60, moderate to 0.80, strong above.

## Does the judge know when to ask a person?

When a judge gives a confidence, the report checks whether it is unsure in the
right places:

- **Where people disagreed.** Take one item your raters disagreed on and one
  they agreed on. How often is the judge less confident on the first? 0.50 is a
  coin flip and 1.00 is perfect. This needs two or more raters.
- **Where it was wrong.** The same question for the items it got wrong.
- **What sending the unsure items to a person does.** For each cutoff, the kappa
  on the items the judge keeps, and the share of its mistakes and of the
  disputed items that went to a person. Sending 20 per cent at random would
  catch about 20 per cent of the mistakes, so only a higher number is a gain.
  Kappa also shifts when the mix of labels does, so read it with its interval.

Only the order of the confidences matters, so they do not need to be calibrated.
They come from `confidenceField`, from a `systemone` judge, or, for a judge that
gives none, from how often its samples agree with `--samples 5`.

## What you get

| Output                | How                                   | Contents                                                            |
| --------------------- | ------------------------------------- | ------------------------------------------------------------------- |
| Terminal report       | always                                | agreement table, judge vs judge, confusion matrix, per category, judge confidence, top disagreements, 80 columns, `NO_COLOR` safe |
| Run file              | `--out out/run.json`                  | every judgment with raw responses, so reports are reproducible offline |
| HTML report           | `--html out/report.html`              | one self contained file, filterable disagreements, no network requests |
| JSON                  | `--json out/agreement.json`           | the full report model                                               |
| CSV                   | `--csv out/`                          | agreement, matrix and disagreements as spreadsheets                 |
| Exit code             | `judgekappa gate` or `run --gate`       | 1 when any floor in `judges.yaml` is breached                       |

![The HTML report from the HelpSteer2 run: the agreement table, each judge's kappa, alpha and accuracy, a confusion matrix and searchable disagreements](https://raw.githubusercontent.com/aymanxdev/judgekappa/main/docs/assets/judgekappa-report.gif)

The HTML report from the same HelpSteer2 run: one file you can open offline,
with every disagreement searchable and filterable by label and category.

## Commands

```
judgekappa run      --items <csv|jsonl> --judges <yaml> [--samples 3] [--html ...]
judgekappa report   <run.json> [--html ...] [--json ...] [--csv <dir>] [--judge <name>]
judgekappa compare  <run-a.json> <run-b.json> ...       judges from several runs, side by side
judgekappa gate     <run.json> [--judges judges.yaml] [--kappa 0.6] [--per-category 0.45]
judgekappa init     [dir]                                a runnable 24 item example
judgekappa demo     [--html ...]                         a full report on synthetic data
```

Run `judgekappa <command> --help` for every flag.

## Input format

CSV or JSONL, one item per row. Required: `id`, `input`, `output`,
`human_label`. Optional: `category`, and `human_label_2` (CSV) or
`human_labels: [...]` (JSONL) for more raters. Labels are validated against
the set in `judges.yaml`; list them from best to worst and add
`labelType: ordinal` to weight near misses and detect lenient or harsh judges.

## Judges

```yaml
labels: [pass, warn, fail]
labelType: ordinal
judges:
  - name: gpt-5-mini · rubric
    provider: openai                # anthropic | openai | openai-compatible
    model: gpt-5-mini
    promptFile: prompts/rubric.md   # {{input}} {{output}} {{labels}} {{id}} {{category}}
    system: You are a careful grader.
    maxTokens: 300
    extract:
      type: json                    # regex | json | label (default: last label mention)
      field: verdict
      confidenceField: confidence
      reasonField: reason
  - name: local llama
    provider: openai-compatible
    baseUrl: http://localhost:11434/v1
    model: llama3.1
    promptFile: prompts/rubric.md
    apiKeyEnv: OLLAMA_API_KEY       # optional; https is required for non local hosts
  - name: local nimble
    provider: systemone             # picks a label and gives each a probability
    baseUrl: http://localhost:11434/v1
    model: nimble
    prompt: "{{output}}"            # the material to judge
    instructions: Is this answer correct and complete?
    criteria:                       # optional; what each label means
      pass: Correct and complete
      warn: Correct, with something missing
      fail: Wrong
gate:
  kappa: 0.6
  alpha: 0.6
  perCategory: 0.45
  maxLenient: 0.05
```

Keys are read from environment variables (`ANTHROPIC_API_KEY`,
`OPENAI_API_KEY`, or whatever `apiKeyEnv` names). `judgekappa run` also reads
the nearest `.env` file, from the current folder up to the repository root
(only the key variables your judges use, and only names ending in `_API_KEY`);
a variable already set in your shell wins. `ANTHROPIC_API_KEY` and
`OPENAI_API_KEY` are only ever sent to Anthropic and OpenAI; any other host,
local ones included, needs its own key named with `apiKeyEnv`, which must end
in `_API_KEY`. Before sending anything, `run` prints which key goes to which
host, and any key for a host other than Anthropic or OpenAI is only sent once
you approve it: answer `y` when asked, or in CI pass
`--allow-key DEEPSEEK_API_KEY@api.deepseek.com` (the approval names the host,
so a changed config cannot redirect the key). A key in the config file is an
error.
Every completion is cached by content hash under `.judgekappa/cache`, so reruns
are free and `--samples 3` only pays for new samples.

## Library

```ts
import { cohensKappa, krippendorffsAlpha, bootstrapCI } from 'judgekappa';

const labels = ['pass', 'fail'];
const { kappa, po, pe } = cohensKappa(human, judge, labels);
const { alpha } = krippendorffsAlpha([raterA, raterB, judge], { labels });
const ci = bootstrapCI(human.length, (idx) =>
  cohensKappa(idx.map((i) => human[i]), idx.map((i) => judge[i]), labels).kappa,
);
```

`runJudges`, `computeReport`, `renderHtml`, `renderTerminal`, `loadItems`,
`loadConfig` and a `fakeProvider` for tests are exported too. See
[the docs](https://judgekappa.netlify.app/docs/#library).

## CI

```yaml
- run: pnpm judgekappa run --items labels.csv --judges judges.yaml --html out/report.html
  env:
    ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
- run: pnpm judgekappa gate out/run.json --judges judges.yaml
- uses: actions/upload-artifact@v4
  with: { path: out/report.html }
```

## Statistics, tested

The stats module is checked against published worked examples: the classic
Cohen's kappa table (0.40), the two tables with equal accuracy and kappas of
0.13 and 0.26, and Krippendorff's three coder example with missing values
(nominal 0.691, interval 0.811). Weighted kappa, ordinal alpha and the
bootstrap are checked by hand computed cases. See `packages/core/test`.

## Project

- [Docs](https://judgekappa.netlify.app/docs/) · [Live report demo](https://judgekappa.netlify.app/docs/#report): search and filter a real report in your browser
- [Changelog](https://github.com/aymanxdev/judgekappa/blob/main/packages/cli/CHANGELOG.md) · [Contributing](https://github.com/aymanxdev/judgekappa/blob/main/CONTRIBUTING.md) · [Security](https://github.com/aymanxdev/judgekappa/blob/main/SECURITY.md) · [Code of conduct](https://github.com/aymanxdev/judgekappa/blob/main/CODE_OF_CONDUCT.md)
- MIT licensed. No telemetry, no accounts, no cookies.
