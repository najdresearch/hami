# Hami

Detect personal information in Arabic and English, replace it with aliases, and restore matching aliases in a reply. Detection runs locally in Python and Node.js.

## Najd Hami PII

[Download on Hugging Face](https://huggingface.co/najdresearch/hami-pii) · [Python guide](https://docs.najdresearch.com/hami/model/) · [Benchmark results](#evaluation) · [Najd Arena](https://najdarena.com/benchmarks/pii#hami-pii)

The Apache 2.0 research preview runs locally on a CPU. The 14.56 MiB WebAssembly detector finds personal details. **Use it alone** to mask text, or **add the SDK** to replace details with aliases and restore them in a reply. Both examples run the same detector.

In a Python virtual environment, download the release to a new folder. Review [the helper](https://huggingface.co/najdresearch/hami-pii/blob/main/hami_pii.py) before importing it. Run the examples from that folder.

```sh
python -m pip install huggingface_hub wasmtime
hf download najdresearch/hami-pii --local-dir hami-pii
cd hami-pii
```

### Without the SDK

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

Reuse the detector across messages. Call `pii.detect(text)` for labeled spans. Plain labels like `[EMAIL]` cannot be reversed.

### With the Hami SDK

From the same folder, install the optional [Python package](https://pypi.org/project/najd-hami/).

```sh
python -m pip install najd-hami
```

```python
from hami_pii import HamiPII

pii = HamiPII()
draft = "Email Khalid Alotaibi at hr@company.com."
with pii.prepare(draft, mode="spoof") as request:
    # Simulate an assistant replying with the same aliases.
    reply = request.text.replace("Email ", "Please contact ")
    print(request.restore(reply))
```

```text
Please contact Khalid Alotaibi at hr@company.com.
```

Review `request.text` before sending it anywhere. Only matching aliases can be restored within the open request. The SDK's built-in detector can return different matches from the Hub preview.

## Try it

[Node SDK](https://www.npmjs.com/package/@najdresearch/hami) · [Example](examples/round-trip.js) · [Tests](test/) · [Developer guides](https://docs.najdresearch.com/hami/)

Use Node.js 20.6 or newer. Install the SDK from npm and save the example as `demo.mjs`.

```sh
npm install @najdresearch/hami
```

```js
import { Hami } from "@najdresearch/hami";

const engine = await Hami.load({ model: "hami" });
const message = "راسلني على ali@example.org";
const session = engine.prepare(message, "spoof");

// This fictional example simulates an unchanged reply locally.
console.log(session.text);
console.log(session.restore(session.text));
```

Run `node demo.mjs`. The first line contains a generated email alias. The second line restores the original message.

## Choose an operation

| Call | Result |
| --- | --- |
| `engine.detect(text)` | Detected spans for review |
| `engine.detectMany(messages)` | One set of detections per input |
| `engine.prepare(text, "mask")` | A session with placeholders in `session.text` |
| `engine.prepare(text, "spoof")` | A session with synthetic replacements in `session.text` |
| `session.restore(reply)` | Restores matching references using that session |

## Choose a mode

These choices apply to the SDK’s bundled detectors and Gate. The standalone [Hugging Face preview](#najd-hami-pii) uses its own detector.

| Choice | Python | Node.js | Gate |
| --- | --- | --- | --- |
| Balanced (default) | `Hami()` | `await Hami.load()` | `HAMI_MODE=balanced` |
| Maximum Protection | `Hami(mode="maximum_protection")` | `await Hami.load({mode:"maximum_protection"})` | `HAMI_MODE=maximum_protection` |
| Font only | `Hami(model="sans")` | `await Hami.load({model:"sans"})` | `HAMI_DETECTOR=sans` |

Balanced routes Arabic and English by script and combines evidence inside mixed messages. Maximum Protection keeps both detectors’ raw results. It covers more private text overall and can mask more ordinary words. The modes can disagree on individual spans. See the [measurements and limitations](MODEL_CARD.md).

In Node.js, the model loads a local Python runtime through Pyodide. Reuse a loaded instance and close it after use.

## Gate

```sh
docker run --rm -p 127.0.0.1:8769:8769 ghcr.io/najdresearch/hami-gate:1.2.0 --upstream https://api.openai.com/v1
```

Set the client base URL to `http://127.0.0.1:8769/v1`. To enable Maximum Protection, include `-e HAMI_MODE=maximum_protection` before the image name. Gate spoofs outgoing text and restores matching aliases on JSON and streaming replies.

## Python

To use the bundled SDK detector directly, install Hami from PyPI. The distribution is `najd-hami` and the
Python import is `hami`.

```sh
python -m pip install najd-hami
```

```python
from hami import Hami

engine = Hami()
with engine.prepare("Email ada@example.org", mode="spoof") as draft:
    print(draft.text)
    print(draft.restore(draft.text))
```

## How it works

```text
Local draft → detect → replace → reviewed prompt → assistant
Local reply ← restore matching aliases ← assistant response
```

The mapping stays in the session. For a worked example, [follow the contract email](https://najdresearch.com/hami/#chrome).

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

Publishing a GitHub release runs the [public install workflow](.github/workflows/public-installs.yml).
Publish the matching PyPI version, npm tag and GHCR image before running the checks. If a registry
is still processing the release, dispatch the workflow again with its tag.

The workflow checks Arabic and English detection, spoofing, restoration and clean controls.
Gate runs in an isolated container on Linux AMD64 and ARM64 and uses a local mock upstream for
JSON and streaming responses. The test fixtures use invented names, documentation email
domains and phone numbers reserved for fiction.

## Verification

The [Lean 4 project](lean/) contains specifications and proofs for selected
detector operations. CI checks the Arabic trailing-boundary rules and runs
fictional Unicode cases through the matching C++ helper.
