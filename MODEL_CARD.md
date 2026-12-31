# Hami SDK detectors

For the standalone **[Najd Hami PII research preview](https://huggingface.co/najdresearch/hami-pii)**, see the [Python examples](README.md#najd-hami-pii) and [Model B benchmarks](https://huggingface.co/najdresearch/hami-pii/blob/f22ef3713e0c8805842553bd8e57af18a2ab9427/benchmarks.md). The scores and component licenses on this page describe the SDK and Gate builds.

Find and replace private details in Arabic, English and mixed-language messages locally. Start with **Balanced**. Choose **Maximum Protection** when missing a detail costs more than masking ordinary text.

| Mode | Behavior | Sensitive messages fully covered | Clean messages left unchanged | Character F1 |
| --- | --- | ---: | ---: | ---: |
| Balanced | Routes by script and combines fields in mixed text | 11,442 / 12,900 (88.70%) | 1,552 / 1,886 (82.29%) | 88.70% |
| Maximum Protection | Runs both detectors on the whole message and keeps their union | 11,549 / 12,900 (89.53%) | 1,482 / 1,886 (78.58%) | 88.47% |

These are internal **development** measurements on 14,786 message occurrences. A sensitive message passes only when every labeled non-space character is covered. A clean message fails when any non-space character is masked. Character F1 compares covered and labeled non-space characters regardless of label type. Related scenarios can repeat. Some datasets share sources with training. Counts use original annotations, exclude the alternative Sitr annotation pass, and do not establish performance on new populations.

Maximum Protection can mask harmless text. Its union uses raw detector outputs, so the mixed-language name expansion in Balanced can occasionally cover a span that Maximum Protection misses. Neither mode guarantees complete removal.

## Python

Install the [bundled wheel](https://huggingface.co/najdresearch/hami/resolve/main/distribution/najd_hami-1.2.0-py3-none-any.whl) with `python -m pip install ./najd_hami-1.2.0-py3-none-any.whl` or use `python -m pip install najd-hami==1.2.0`.

```python
from hami import Hami

balanced = Hami()
maximum = Hami(mode="maximum_protection")
text = "تواصل مع حمد"
print(balanced.detect(text))
print(maximum.mask(text))
with maximum.prepare("Email ada@example.org", mode="spoof") as request:
    reply = request.text  # Replace with the actual provider response.
    print(request.restore(reply))
```

## Node.js

Use Node.js 20.6 or later. Run `npm install @najdresearch/hami@2027.1.1` or install the [SDK archive](https://huggingface.co/najdresearch/hami/resolve/main/distribution/najdresearch-hami-2027.1.1.tgz) with `npm install ./najdresearch-hami-2027.1.1.tgz`.

```js
import { Hami } from "@najdresearch/hami";
const balanced = await Hami.load();
const maximum = await Hami.load({ mode: "maximum_protection" });
console.log(balanced.mask("Email ada@example.org"));
console.log(maximum.mask("تواصل مع حمد"));
balanced.close();
maximum.close();
```

## Gate

[Hami Gate](https://github.com/najdresearch/hami) accepts OpenAI-compatible text requests. Configure the process with `HAMI_MODE=balanced` or `HAMI_MODE=maximum_protection`. Set the client base URL to `http://127.0.0.1:8769/v1` for a local Gate. The request's model field still selects the upstream LLM. The [Gate source archive](https://huggingface.co/najdresearch/hami/resolve/main/distribution/hami-gate-1.2.0.tar.gz) includes build instructions and offline tests. Place the Python wheel next to its Dockerfile.

## Runtime and limits

The SDKs include all model assets. The Arabic detector uses `hami.wasm`. The English detector combines `model/rc1.wasm` with two token classifiers. The classifiers use hashed text features, word shape and 64-token context blocks. `model/network.wasm` runs the two sets of flat float32 weights. The Python rules in `model/runtime.zip` route messages, refine boundaries and merge spans. Node.js uses a local Pyodide dependency. The standalone `detect.mjs` entry point invokes only the Arabic base detector. Use the SDKs for both modes.

Reuse a loaded instance. Both SDKs accept up to 1 MiB of UTF-8 per message. Python offsets count Unicode code points. JavaScript offsets are UTF-16 string indices. Detection can miss sensitive details or change meaning. Inspect outgoing text and restored replies. Spoofing is reversible substitution, provides no encryption, and depends on intact aliases. Keep each original, output span list and mapping private.

## Distribution

The SDK, Gate and inference code are Apache-2.0. The multilingual weights `model/multi.bin` are separately licensed under CC BY-SA 3.0. Hami Sans is OFL-1.1 where bundled. See [attribution and terms](NOTICE.md) and [artifact digests](https://huggingface.co/najdresearch/hami/blob/main/SHA256SUMS).
