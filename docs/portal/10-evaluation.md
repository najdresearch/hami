---
title: Evaluate a detector
group: Research
slug: evaluation
---
Check two kinds of mistakes. Does a private detail slip through? Does the detector change ordinary text? Include both sensitive and clean messages in the same test.

## Score your own messages

[Download Najd Hami PII](/hami/model/#download-the-model) and open the model directory. The included [Python scorer](https://huggingface.co/najdresearch/hami-pii/blob/main/evaluate.py) uses the standalone detector. It needs Wasmtime and runs offline.

Save these fictional examples as `cases.jsonl`, one JSON object per line.

```json
{"text":"Email ada@example.org","gold":[[6,21,"EMAIL"]]}
{"text":"Please update the draft.","gold":[]}
```

Each label contains a start, an exclusive end and a type. Count Unicode code points from zero. Here the email starts at 6 and ends just before 21. Use an empty list for a clean message.

```sh
python evaluate.py cases.jsonl
```

For this pair, the scorer reports `fullyCovered: 1` and `falseAlarms: 0`. It prints only aggregate results. Use the pair to check your setup, then add unfamiliar names, different scripts, ambiguous words and clean examples with similar wording.

## Read the results

- **Coverage** divides fully covered messages by all sensitive messages. Missing one labeled non-space character fails the whole message.
- **False-alarm rate** divides flagged clean messages by all clean messages. A missing denominator produces `null`.
- **Character precision** measures the share of flagged text carrying a sensitive label. **Recall** measures the share of labeled text found. **F1** is their harmonic mean.

The scorer counts each non-space Unicode position once and ignores entity type. Check label accuracy separately if your application treats a name differently from an address.

## Compare runs

Use the same inputs, annotations and scorer for each detector. Record the model digest and runtime. The [published results](/hami/performance/) include development and separate Arabic dialogue scores. Reproducing those numbers requires the same evaluation rows and labels. The model download contains aggregate results and a scorer.

For other benchmarks, see [Najd Evals metrics](/evals/metrics/#pii-detection) and [dataset selection](/evals/datasets/). For source details, see the [training and evaluation notes](https://huggingface.co/najdresearch/hami-pii/blob/main/ATTRIBUTION.md).

## Separate SDK benchmark

The following exercise uses a smaller dataset and the SDK detectors. It measures a different workload from the Hub preview.

The [Najd PII dataset](https://huggingface.co/datasets/najdresearch/pii) has 18 fictional scenarios in Arabic, English and mixed text. Each sector has six sensitive messages and three clean controls. Keep related variants together.

### Run both detectors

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

### Add a detector

Read the [adapter contract](https://github.com/najdresearch/evals/tree/main/examples/hami-pii). Emit one prediction per ID. For the text `Hi Sam`, mark the name with this half-open Unicode code point range.

```json
{"id":"demo","spans":[{"start":3,"end":6}]}
```

Run `python3 score.py dev.jsonl predictions.jsonl` with the verified dataset. Use empty spans for abstention. Submit the adapter, immutable dependency versions and aggregate metrics for review. Never attach real private messages.

### Scope

The 54 messages are public development cases. They cannot reproduce the separate six-slice comparison of 1,152 sensitive messages. [Inspect the six development slices](https://najdresearch.com/hami/#detector-comparison).
