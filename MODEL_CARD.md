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

A local hybrid detector for Arabic and English personal information. The Node.js SDK combines learned features and rules in a WebAssembly runtime. It returns text spans. The calling application chooses whether to mask or replace them.

## Run the model directly

[Download the detector](https://huggingface.co/najdresearch/hami/resolve/main/hami.wasm) and [Node.js loader](https://huggingface.co/najdresearch/hami/resolve/main/detect.mjs) into one directory. The WebAssembly file contains the detector and its trained weights. Node.js 20.6+ needs no package installation for this example.

```sh
curl -fLO https://huggingface.co/najdresearch/hami/resolve/main/hami.wasm
curl -fLO https://huggingface.co/najdresearch/hami/resolve/main/detect.mjs
node detect.mjs
```

The example uses fictional English and Arabic text. To process your own input, import `detect` from `./detect.mjs` and call `detect(text)`. Results include matched text and UTF-16 offsets with an exclusive end. Keep results local. This is a WebAssembly detector, not a Transformers checkpoint.

## Use the SDK for replacement and restoration

Install with `npm install @najdresearch/hami@2026.12.31` on Node.js 20.6 or later. Save as `demo.mjs` and run `node demo.mjs`.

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

The default loader selects [Hami Sans](https://huggingface.co/najdresearch/hami-sans). Its visual substitutions leave the underlying text intact. The separately distributed Python package uses that font engine.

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
