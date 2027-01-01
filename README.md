# Hami

Detect personal information in Arabic and English, replace it with aliases, and restore matching aliases in a reply. Detection runs locally in Python and Node.js.

## Use the bundled PII detector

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

## Gate

Use [Hami Gate](https://docs.najdresearch.com/hami/gate/) with an OpenAI-compatible client to process prompts and restore matching aliases in replies.

## How it works

```text
Local draft → detect → replace → reviewed prompt → assistant
Local reply ← restore matching aliases ← assistant response
```

The mapping stays in the session. For a worked example, [follow the contract email](https://najdresearch.com/hami/#chrome).

## Standalone Najd Hami PII research preview

The [Hugging Face model](https://huggingface.co/najdresearch/hami-pii) runs independently of the SDK. Its benchmark scores apply to Model B. The SDK uses a separate bundled detector by default.

[Run Model B in Python](https://docs.najdresearch.com/hami/model/) · [Benchmark results](https://najdarena.com/benchmarks/pii#hami-pii)

## Evaluation

These results describe **Najd Hami PII · Model B** on 14,786 development messages and 240 separate fictional Arabic dialogues. See the [model card](https://huggingface.co/najdresearch/hami-pii/blob/f22ef3713e0c8805842553bd8e57af18a2ab9427/README.md), [methodology](https://huggingface.co/najdresearch/hami-pii/blob/f22ef3713e0c8805842553bd8e57af18a2ab9427/benchmarks.md) and [aggregate results](https://huggingface.co/najdresearch/hami-pii/blob/f22ef3713e0c8805842553bd8e57af18a2ab9427/benchmarks.json).

| Panel | Sensitive messages fully covered | Clean messages flagged |
| --- | ---: | ---: |
| Development | 11,297/12,902 (87.56%) | 380/1,884 (20.17%) |
| ↳ Arabic | 5,569/6,096 (91.35%) | 376/1,715 (21.92%) |
| ↳ English | 5,712/6,790 (84.12%) | 4/159 (2.52%) |
| ↳ Mixed language | 16/16 (100%) | 0/10 (0%) |
| Six development slices | 974/1,152 (84.55%) | No clean examples |
| Separate Arabic dialogues | 77/120 (64.17%) | 10/120 (8.33%) |

The six slices are part of development. They include 333/384 fully covered Arabic messages and 641/768 English messages. Full coverage requires every labeled non-space character and can reward excessive masking. On the development set, character precision was **81.17%** and recall **97.08%**.

On new Arabic dialogues, Model B missed details in 43 of 120 sensitive messages. It covered only 2 of 18 cases involving ambiguous names. It also lost coverage on 18 previously covered development messages, so it remains a research preview. Review output before sharing.

**Python with Wasmtime** took 1.80 ms per message at the median and 7.98 ms at p95. Peak process memory was 302.06 MiB including compilation. We timed three warm passes over 192 messages on an Apple M4 Pro, excluding load time. [Score your own examples](https://huggingface.co/najdresearch/hami-pii/blob/f22ef3713e0c8805842553bd8e57af18a2ab9427/benchmarks.md#score-your-own-messages).

The [bundled SDK detector](MODEL_CARD.md) has separate scores for Balanced and Maximum Protection. The [Najd PII dataset](https://huggingface.co/datasets/najdresearch/pii) and [evaluation kit](https://github.com/najdresearch/evals/tree/main/examples/hami-pii) provide a smaller development exercise. They cannot reproduce the full results above.

Contribute a minimal fictional counterexample using the detection issue template. Include expected spans and a clean control. Never post real private details.

## Privacy limits

Detection can miss sensitive text and can replace harmless text. Review the outgoing text before sharing it. Keep the original, detections and session private. Send only the reviewed text. Aliases are reversible substitutions and provide no encryption. Edited aliases may fail to restore. Check recipients and values before taking action. Visual masking with a font leaves the underlying characters available to copy.

## Verify the release

```sh
git clone https://github.com/najdresearch/hami.git
cd hami
npm ci --ignore-scripts
npm test
npm run example
```

[Source](src/) contains the Node.js modules shipped in the pinned package. Tests compare every JavaScript file byte for byte, copy the font together with its license and other runtime assets into ignored paths, and compare both engines against the pinned Node SDK. The examples use fictional data and make no provider requests.

## License

| Component | License |
| --- | --- |
| [Najd Hami PII](https://huggingface.co/najdresearch/hami-pii) · standalone research preview | [Apache 2.0](https://huggingface.co/najdresearch/hami-pii/blob/main/LICENSE) · [Notices](https://huggingface.co/najdresearch/hami-pii/blob/main/NOTICE) |
| SDKs, Gate, compiler, detector code and Arabic weights | [Apache 2.0](LICENSE) |
| SDK and Gate multilingual classifier weights (`multi.bin`) | [CC BY-SA 3.0](CC-BY-SA-3.0.txt) |
| [Najd Hami PII Sans](https://huggingface.co/najdresearch/hami-sans) · rule-based OpenType font | [SIL OFL 1.1](https://huggingface.co/najdresearch/hami-sans/blob/v1.0-1231/OFL.txt) |

See the [license notice](NOTICE) and [source attribution](NOTICE.md). The SDK and container include the weights and the font with their respective terms.

## Public release checks

One [Hami release workflow](.github/workflows/hami-delivery.yml) uses [VERSION](VERSION)
for PyPI, npm, the Gate container and the Chrome extension. It checks fresh installs
before updating the model card, guides and website. Chrome Web Store review can
delay extension availability. See the [release guide](release/README.md#release-hami)
for configuration and recovery.

The workflow checks Arabic and English detection, spoofing, restoration and clean controls.
Gate runs in an isolated container on Linux AMD64 and ARM64 and uses a local mock upstream for
JSON and streaming responses. The test fixtures use invented names, documentation email
domains and phone numbers reserved for fiction.

## Verification

The [Lean 4 project](lean/) contains specifications and proofs for selected
detector operations. CI checks the Arabic trailing-boundary rules and runs
fictional Unicode cases through the matching C++ helper.
