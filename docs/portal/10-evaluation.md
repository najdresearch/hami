---
title: Evaluate a detector
group: Research
slug: evaluation
---
The [Najd PII dataset](https://huggingface.co/datasets/najdresearch/pii) has 18 fictional scenarios in Arabic, English and mixed text. Each sector has six sensitive messages and three clean controls. Keep related variants together.

## Run both detectors

Use Node.js 20.6+ and Python 3.10+. The runner downloads a pinned development split, checks its SHA-256 digest and passes only text to each detector.

```sh
git clone https://github.com/najdresearch/evals.git
cd evals/examples/hami-pii
npm ci --ignore-scripts
python3 -m unittest
python3 run.py > report.json
diff -u results.json report.json
```

An empty diff means your counts match the published run. Inspect the language and sector breakdowns separately. [See the scoring rules](/evals/metrics/#pii-detection).

## Add a detector

Read the [adapter contract](https://github.com/najdresearch/evals/tree/main/examples/hami-pii). Emit one prediction per ID. For the text `Hi Sam`, mark the name with this half-open Unicode code point range.

```json
{"id":"demo","spans":[{"start":3,"end":6}]}
```

Run `python3 score.py dev.jsonl predictions.jsonl` with the verified dataset. Use empty spans for abstention. Submit the adapter, immutable dependency versions and aggregate metrics for review. Never attach real private messages.

## Scope

The 54 messages are public development cases. They cannot reproduce the separate six-slice comparison of 1,152 sensitive messages. [Inspect those archived results](https://najdresearch.com/hami/#detector-comparison).
