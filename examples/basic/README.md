# Basic example

Twenty four consumer advice answers, half of them deliberately wrong, rude,
unsourced, unsafe or malformed, labelled `pass` or `fail` by a person. Two
judges read the same rubric.

```sh
export ANTHROPIC_API_KEY=...      # and / or OPENAI_API_KEY; delete the judge you cannot run
judgekappa run --items items.csv --judges judges.yaml --html out/report.html
judgekappa gate out/run.json --judges judges.yaml
```

Without any keys you can still see the shape of the output:

```sh
judgekappa demo --html out/demo.html
```

`judgekappa init <dir>` writes this same example anywhere.
