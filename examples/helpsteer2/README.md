# HelpSteer2 example: real human labels

Two hundred real chatbot responses, each scored for helpfulness from 0 to 4
by two to five trained human annotators. Three Claude judges score the same
responses, and judgekappa measures how far each judge agrees with the humans,
and how far the humans agree with each other.

The data is NVIDIA's [HelpSteer2](https://huggingface.co/datasets/nvidia/HelpSteer2),
released under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Nothing from it is stored in this repository: `prepare.mjs` downloads it.

## Run it

```sh
cd examples/helpsteer2
node prepare.mjs                  # writes items.csv (200 items, same every time)
export ANTHROPIC_API_KEY=...      # never put the key in a file
judgekappa run --items items.csv --judges judges.yaml --limit 10    # try 10 first
judgekappa run --items items.csv --judges judges.yaml --html out/report.html
```

From a clone of this repository, before judgekappa is installed, use
`node ../../packages/cli/dist/cli.js` in place of `judgekappa` (run `pnpm build`
at the root first).

The second run reuses the 10 answers already fetched (they are cached in
`.judgekappa/`), so trying 10 first costs nothing extra.

**Cost.** About 600 calls in all. Expect roughly $2 to $13 for the full run,
mostly the two Sonnet judges; the spread depends on how long the models
think. Check the usage page of the Claude Console after the 10 item run and
multiply by 20 for a firmer estimate. Delete a judge from `judges.yaml` to
spend less.

## What the judges are

| Judge | Prompt |
| --- | --- |
| haiku-5.5 · rubric | the annotators' own 0 to 4 scale, word for word |
| sonnet-5.5 · rubric | the same rubric on a larger model |
| sonnet-5.5 · zero-shot | "how helpful is this, 0 to 4?" and nothing else |

The question it answers: does the rubric matter more than the model size?

## Does a judge know when to ask a person?

`judges-nimble.yaml` runs [Nimble](https://github.com/bespokelabsai/nimble), a
small open model that gives every score a probability, on the same responses. It
runs on your own machine through [Ollama](https://ollama.com/library/nimble), so
it needs no key and costs nothing:

```sh
ollama pull nimble                # about 9.5 GB
judgekappa run --items items.csv --judges judges-nimble.yaml \
  --concurrency 1 --timeout 300000 --out out/nimble.json --html out/nimble.html
```

The report then shows whether Nimble is less confident on the responses the
annotators disagreed about, and what sending those to a person would do.

`judgekappa compare out/run.json out/nimble.json` puts it next to the Claude
judges.

## How the data was prepared

- **Sample:** 200 responses from the validation split, chosen with a fixed
  seed (`node prepare.mjs --n 50 --seed 1` for a different sample).
- **Labels:** every individual annotator's helpfulness score, from the
  dataset's `disagreements` file, in `human_label`, `human_label_2` and so on.
  judgekappa takes the most common score as the human answer and leaves out
  items where the annotators split evenly; the report counts them.
- **Human ceiling:** kappa between the first two annotators of each item and
  alpha across all of them. The annotators are different people on different
  items, so read it as "how much two trained annotators usually agree", not
  as one fixed pair.
- **Categories:** `single-turn` or `multi-turn`. Multi-turn conversations are
  rewritten from the dataset's `<extra_id_1>` markers into `User:` and
  `Assistant:` turns; only the final response is scored, as in the original
  guidelines.
- **Pinned:** downloads come from a fixed dataset revision and are checked
  against SHA-256 checksums before use.

## Credit

HelpSteer2 is by NVIDIA, annotated through Scale AI, licensed CC BY 4.0. The
rubric in `prompts/rubric.md` quotes the helpfulness scale from Appendix G of
the paper. If you publish results from this example, cite:

- Wang et al., 2024. *HelpSteer2: Open-source dataset for training
  top-performing reward models.* [arXiv:2406.08673](https://arxiv.org/abs/2406.08673)
- Wang et al., 2024. *HelpSteer2-Preference: Complementing Ratings with
  Preferences.* [arXiv:2410.01257](https://arxiv.org/abs/2410.01257)

Some prompts come from user-shared chats and may contain strong language or
sensitive topics.
