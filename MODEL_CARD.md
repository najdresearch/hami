# Hami SDK detectors

For the standalone **[Najd Hami PII research preview](https://huggingface.co/najdresearch/hami-pii)**, see the [Python examples](README.md#najd-hami-pii) and [Model B benchmarks](https://huggingface.co/najdresearch/hami-pii/blob/f22ef3713e0c8805842553bd8e57af18a2ab9427/benchmarks.md). The scores and component licenses on this page describe the SDK and Gate builds.

Find and replace private details in Arabic, English and mixed-language messages locally. Start with **Balanced**. Choose **Maximum Protection** when missing a detail costs more than masking ordinary text.

| Mode | Behavior | Sensitive messages fully covered | Clean messages left unchanged | Character F1 |
| --- | --- | ---: | ---: | ---: |
| Balanced | Routes by script and combines fields in mixed text | 11,442 / 12,900 (88.70%) | 1,552 / 1,886 (82.29%) | 88.70% |
| Maximum Protection | Runs both detectors on the whole message and keeps their union | 11,549 / 12,900 (89.53%) | 1,482 / 1,886 (78.58%) | 88.47% |

These are internal **development** measurements on 14,786 message occurrences. A sensitive message passes only when every labeled non-space character is covered. A clean message fails when any non-space character is masked. Character F1 compares covered and labeled non-space characters regardless of label type. Related scenarios can repeat. Some datasets share sources with training. Counts use original annotations, exclude the alternative Sitr annotation pass, and do not establish performance on new populations.

Maximum Protection can mask harmless text. Its union uses raw detector outputs, so the mixed-language name expansion in Balanced can occasionally cover a span that Maximum Protection misses. Neither mode guarantees complete removal.

## Replace and restore with the SDK

The SDK includes its detector. Use `detect` to find personal details, `mask` for permanent labels and `replace` when you need to restore a reply.

### Python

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

### Node.js

Save the example as `demo.mjs` and run it with `node demo.mjs`.

```sh
npm install @najdresearch/hami
```

```javascript
import { Hami } from "@najdresearch/hami";

const hami = await Hami.load();
const text = "Email Khalid Alotaibi at hr@company.com.";

console.log(hami.detect(text).map(hit => hit.type));
console.log(hami.mask(text));

const request = hami.replace(text);
try {
  console.log(request.text);
  const reply = request.text.replace("Email ", "Please contact ");
  console.log(request.restore(reply));
} finally {
  request.close();
  hami.close();
}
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

## Runtime and limits

The SDKs include all model assets. The Arabic detector uses `hami.wasm`. The English detector combines `model/rc1.wasm` with two token classifiers. The classifiers use hashed text features, word shape and 64-token context blocks. `model/network.wasm` runs the two sets of flat float32 weights. The Python rules in `model/runtime.zip` route messages, refine boundaries and merge spans. Node.js uses a local Pyodide dependency. The standalone `detect.mjs` entry point invokes only the Arabic base detector. Use the SDKs for both modes.

Reuse a loaded instance. Both SDKs accept up to 1 MiB of UTF-8 per message. Python offsets count Unicode code points. JavaScript offsets are UTF-16 string indices. Detection can miss sensitive details or change meaning. Inspect outgoing text and restored replies. Spoofing is reversible substitution, provides no encryption, and depends on intact aliases. Keep each original, output span list and mapping private.

## Distribution

The SDK, Gate and inference code are Apache-2.0. The multilingual weights `model/multi.bin` are separately licensed under CC BY-SA 3.0. Hami Sans is OFL-1.1 where bundled. See [attribution and terms](NOTICE.md) and [artifact digests](https://huggingface.co/najdresearch/hami/blob/main/SHA256SUMS).
