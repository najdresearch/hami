---
license: apache-2.0
language:
- ar
- en
tags:
- pii
- wasm
- privacy
---
# Hami Model

Find personal details in Arabic and English on your own device.

## Detect without an SDK

Download two files once. Node.js runs the model locally without npm or a server.

```sh
curl -fsSLO https://huggingface.co/najdresearch/hami/resolve/main/hami.wasm
curl -fsSLO https://huggingface.co/najdresearch/hami/resolve/main/detect.mjs
node detect.mjs "Email ada@example.org"
```

Or import the same detector from a JavaScript module.

```js
import { detect } from "./detect.mjs";
console.log(detect("راسلني على ali@example.org"));
```

Each match contains the type, original text and UTF-16 offsets. The end is exclusive. Keep the results private.

## Replace and restore with the SDK

The SDK adds masking, synthetic aliases, and a local session that restores matching aliases in replies. Use `python -m pip install najd-hami` or `npm install @najdresearch/hami`.

### Python

```python
from hami import Hami

detector = Hami(model="hami")
with detector.prepare("Email ada@example.org", mode="spoof") as session:
    print(session.text)
    print(session.restore(session.text))
```

### JavaScript

```js
import { Hami } from "@najdresearch/hami";
const detector = await Hami.load({ model: "hami" });
const session = detector.prepare("راسلني على ali@example.org", "spoof");
try {
  console.log(session.text);
  console.log(session.restore(session.text));
} finally {
  session.close();
}
```

The default loader selects [Hami Sans](https://huggingface.co/najdresearch/hami-sans). Its visual substitutions leave the underlying text intact. Select Hami Model explicitly in either SDK. The examples echo the transformed prompt to demonstrate restoration.

## Evaluation

| Study | Fully covered sensitive messages | Clean messages left alone |
| --- | ---: | ---: |
| Published Node SDK · development | 36/36 | 18/18 |
| Archived native detector · Arabic test slices | 355/384 | No controls |
| Archived native detector · English test slices | 571/768 | No controls |
| Archived native detector · Sitr Arabic enterprise controls | — | 123/216 |

A success requires covering every labeled non-space character. In the [public development set](https://huggingface.co/datasets/najdresearch/pii), the model covered 588 labeled characters and two extra characters. The 54 cases share 18 families across languages and were available during development. [Run the comparison](https://github.com/najdresearch/evals/tree/f2278c4/examples/hami-pii).

The separate [native panel](https://najdresearch.com/hami/#detector-comparison) measures a 3,670,480-byte artifact. The published Node release bundles a 3,378,801-byte hami.wasm file with SHA-256 `9de32a3f7235ca108ce4d5c857803af25dce12a6323e1887c29415e2b2cfa5b0`. Neither size measures total installation or resident memory. The native results do not establish WebAssembly parity.

## Data and limitations

[Training attribution](https://github.com/najdresearch/hami/blob/main/NOTICE.md) documents synthetic data, Nemotron-PII and Sitr Arabic PII for the compact classifier. Treat same-source evaluations cautiously. Independent human review of the development set is pending.

Check names, addresses, phone numbers, emails and other spans in context. Misses can expose private data. False positives can change meaning. Never rely on aliases as encryption. Keep mappings private and review recipients after restoration. Detection scores do not measure reply correctness.

## Distribution

This card documents the [released SDK](https://github.com/najdresearch/hami). Apache 2.0 covers Najd-authored Hami software and model weights. Hami Sans encodes rules in OpenType tables and remains under SIL OFL 1.1. Third-party materials retain their own terms. See [NOTICE](https://github.com/najdresearch/hami/blob/main/NOTICE).

## Separate regression preview

[Preview 1](https://github.com/najdresearch/evals/tree/a81dd57/examples/hami-pii/preview-1) failed its regression gate. On Bisher it missed at least one labeled character in 96 of 192 messages. Its WebAssembly fingerprint starts with `59f32d76`, distinct from the npm build above. Treat it as an experiment.
