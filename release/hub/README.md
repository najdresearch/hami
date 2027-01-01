---
license: apache-2.0
language:
- ar
- en
tags:
- pii
- privacy
- named-entity-recognition
- token-classification
- redaction
- on-device
- webassembly
- wasm
- arabic
- code-switching
model_name: Najd Hami PII
---

# Najd Hami PII

**Arabic and English · 14.56 MiB · CPU inference · Research preview**

Najd Hami PII finds personal details in text on your device. Use it to review a prompt, mask a document or study where automated redaction fails. The evaluations below measure the standalone detector in this repository. The Hami SDK includes a separate detector for everyday use.

| Input | Masked locally |
|---|---|
| Email Khalid Alotaibi at hr@company.com. | Email [PERSON] at [EMAIL]. |
| بريد سارة الحربي هو ada@example.org | بريد [PERSON] هو [EMAIL] |

[Benchmark report](benchmarks.md) · [Results JSON](benchmarks.json) · [Data and licenses](ATTRIBUTION.md) · [Python helper](hami_pii.py)

## Quickstart with the Hami SDK

Use `Hami()` for local detection, masking and reversible aliases. The package includes its own detector. You can skip the Hub download for this example.

```sh
python -m pip install najd-hami
```

```python
from hami import Hami

hami = Hami()
text = "Email Khalid Alotaibi at hr@company.com."

print([hit["type"] for hit in hami.detect(text)])
print(hami.mask(text))

with hami.replace(text) as request:
    print(request.text)
    reply = request.text.replace("Email ", "Please contact ")
    print(request.restore(reply))
```

Hami generates the aliases automatically. The example simulates a reply using those same aliases. Only the original request can restore its mapping.

| Step | Example result |
| --- | --- |
| Detect | `PERSON`, `EMAIL` |
| Mask | Email [PERSON] at [EMAIL]. |
| Replace | Email Alice Collins at omar.rashid18533@example.com. |
| Restore | Please contact Khalid Alotaibi at hr@company.com. |

Your aliases may differ. Review `request.text` before sharing it. Keep the mapping private and check the restored reply for missing or edited aliases.

See [Advanced configuration](https://docs.najdresearch.com/hami/configuration/) for extensions, custom models and alias settings.

## Run the standalone model with Python

To reproduce this card’s results, use `HamiPII()` with the weights in this repository.

Install the Hub client and Wasmtime, then download the release to a new folder. The Python helper loads the model beside it. Review the helper before importing it. Inference runs locally and needs no Hami SDK, GPU, PyTorch or inference API.

```sh
python -m pip install huggingface_hub wasmtime
hf download najdresearch/hami-pii --local-dir hami-pii
cd hami-pii
```

```python
from hami_pii import HamiPII

pii = HamiPII()
print(pii.mask("Email Khalid Alotaibi at hr@company.com."))
print(pii.mask("بريد سارة الحربي هو ada@example.org"))
```

```text
Email [PERSON] at [EMAIL].
بريد [PERSON] هو [EMAIL]
```

For annotation or review, call `pii.detect("Email ada@example.org")`.

```json
[{"start": 6, "end": 21, "type": "EMAIL", "text": "ada@example.org"}]
```

Offsets count Unicode code points, starting at zero and excluding the end. Matches can overlap. Masking merges overlapping spans and uses `[PII]` if the labels conflict. Detection returns the original text of each match. Keep those values out of logs.

### Load just the model from the Hub

If you already have [hami_pii.py](hami_pii.py) on your Python path, the helper can download just the detector to the Hugging Face cache.

```python
from hami_pii import HamiPII

pii = HamiPII.from_pretrained("najdresearch/hami-pii")
print(pii.mask("Email ada@example.org"))  # Email [EMAIL]
```

Use `local_files_only=True` for subsequent offline loads. Use `revision=` to pin a Hub commit and get the helper from the same revision. For a file already on disk, use `HamiPII.from_file("hami-pii.wasm")`. The helper checks the model digest before loading. Reuse the same instance across requests.

### Restore aliases with the standalone detector

If you need this exact detector for reversible aliases, install `najd-hami` and use [the standalone adapter](https://docs.najdresearch.com/hami/model/#restore-a-reply). The helper passes Model B’s detections to the SDK. Ordinary `mask()` labels cannot be reversed.

## Evaluation

**How often did the detector cover every labeled detail?** Each sensitive message passes only if all labeled non-space characters are covered. The clean column reports messages that triggered at least one false alarm. Character precision shows how much of the text flagged by the model carried a sensitive label.

| Panel | Sensitive messages fully covered | Clean messages flagged | Character precision |
|---|---:|---:|---:|
| Development | **11,297/12,902 (87.56%)** | 380/1,884 (20.17%) | 81.17% |
| Arabic | 5,569/6,096 (91.35%) | 376/1,715 (21.92%) | 83.57% |
| English | 5,712/6,790 (84.12%) | 4/159 (2.52%) | 79.96% |
| Mixed | 16/16 | 0/10 | 100% |
| Separate fictional Arabic dialogues | **77/120 (64.17%)** | 10/120 (8.33%) | 88.09% |

The language rows partition development. Six positive-only slices within development scored **974/1,152 (84.55%)**. These slices cannot measure false alarms. Sources can overlap with training and related scenarios can recur. The separate dialogue sample was frozen before fitting the Arabic name classifier. It is small and lacks independent human adjudication.

The Python loader matched the ordered predictions of native Python, native Node.js and browser WebAssembly across 15,026 inputs. On one Apple M4 Pro, warm Python inference using Wasmtime took a median of 1.80 ms per message. See the [method, per-dataset scores and runtime measurements](benchmarks.md). Use [evaluate.py](evaluate.py) to score your own annotated messages locally.

### Where it fails

- **Ambiguous names.** Only 2 of 18 sensitive dialogue examples involving ambiguous names passed. A code-switched name may be partly visible.
- **Excess masking.** The detector can flag greetings, ordinary words and adjacent text. High coverage can hide this cost. Entity type and exact boundary accuracy are separate questions.
- **Regressions.** Against the preceding dialogue checkpoint, 20 development messages gained full coverage and 18 lost it, including 17 in English. The release failed the no-regression check.

This research preview is intended for evaluation and human-reviewed workflows. It can miss sensitive information. Do not use it as the sole control for publishing or sending private data. Detection and replacement do not provide encryption. The benchmark does not score assistant quality, anonymization or successful restoration.

## Model and training

Najd Research developed this hybrid detector for Arabic and English. Build B compiles a C++ inference engine, learned classifiers and structured rules into one WebAssembly SIMD module. It combines contextual predictions with patterns for fields such as emails, phone numbers and identifiers. A separate Arabic classifier helps with multiword names.

We trained the **1.36 million parameter multilingual encoder** from a fresh initialization on 226,866 records from OpenPII, Gretel, Nemotron, IAHLT and Sitr. We used 64-token blocks, three convolutional layers, AdamW and a OneCycle schedule. Epoch three of three had the best masked token micro-F1 on 15,200 validation records. This parameter count covers the multilingual encoder alone. The base detector, Arabic context encoder and existing decision rules were reused.

We trained the Arabic name classifier on 24,000 fictional conversations generated by Najd Research and calibrated it on another 4,800. The multilingual fit excludes the earlier Egyptian Wikipedia supplement. The base uses the retrained dictionary. Bisher was used for evaluation. See [training sources and transformations](ATTRIBUTION.md).

## Files and license

- [hami-pii.wasm](https://huggingface.co/najdresearch/hami-pii/resolve/main/hami-pii.wasm) contains the model and runtime. Inputs are limited to 1 MiB of UTF-8 per call. Use a Wasmtime installation with SIMD support.
- [hami_pii.py](hami_pii.py) runs the detector and optionally connects to the SDK. Tested on macOS arm64 with Python 3.13.2 and Wasmtime 51.0.0.
- [Checksums](SHA256SUMS) identify the released files. The model SHA-256 is `01ba05829e390ce874fb4cc49a7478de38b3e1bbb6ec1637918a942bbafc6667`.

Najd Research releases its original model weights and code under [Apache 2.0](LICENSE). Preserve the [NOTICE](NOTICE) and applicable [third-party notices](THIRD_PARTY_NOTICES.txt). Upstream materials and separately installed software keep their own terms. No datasets or fonts are distributed here.

For issues, use [Community](https://huggingface.co/najdresearch/hami-pii/discussions). Include only fictional examples, the model revision and your runtime.
