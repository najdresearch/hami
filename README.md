# Hami

Detect personal information in Arabic and English, replace it with aliases, and restore matching aliases in a reply. Detection runs locally in Python and Node.js.

[npm package](https://www.npmjs.com/package/@najdresearch/hami) · [Example](examples/round-trip.js) · [Tests](test/)

[Download Hami Model](https://huggingface.co/najdresearch/hami/tree/main) · [Model card](MODEL_CARD.md) · [Developer guides](https://docs.najdresearch.com/hami/) · [PII dataset](https://huggingface.co/datasets/najdresearch/pii) · [Run the evaluation](https://github.com/najdresearch/evals/tree/main/examples/hami-pii)

## Try it

Use Node.js 20.6 or newer. Install the pinned SDK archive and save the example as `demo.mjs`.

```sh
npm install https://huggingface.co/najdresearch/hami/resolve/6c9d7a1c6b50e4e1a7425eae8c378637e5c3a154/distribution/najdresearch-hami-2027.1.1.tgz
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

| Choice | Python | Node.js | Gate |
| --- | --- | --- | --- |
| Balanced (default) | `Hami()` | `await Hami.load()` | `HAMI_MODE=balanced` |
| Maximum Protection | `Hami(mode="maximum_protection")` | `await Hami.load({mode:"maximum_protection"})` | `HAMI_MODE=maximum_protection` |
| Font only | `Hami(model="sans")` | `await Hami.load({model:"sans"})` | `HAMI_DETECTOR=sans` |

Balanced routes Arabic and English by script and combines evidence inside mixed messages. Maximum Protection keeps both detectors’ raw results. It covers more private text overall and can mask more ordinary words. The modes can disagree on individual spans. See the [measurements and limitations](MODEL_CARD.md).

Use Python SDK 1.2.0, Node SDK 2027.1.1 and Gate 1.2.0 for these options. In Node.js, the model loads a local Python runtime through Pyodide. Reuse a loaded instance and close it after use.

## Gate

```sh
docker run --rm -p 127.0.0.1:8769:8769 ghcr.io/najdresearch/hami-gate:1.2.0 --upstream https://api.openai.com/v1
```

Set the client base URL to `http://127.0.0.1:8769/v1`. To enable Maximum Protection, include `-e HAMI_MODE=maximum_protection` before the image name. Gate spoofs outgoing text and restores matching aliases on JSON and streaming replies.

## Python

Install the Hami SDK from PyPI. The distribution is `najd-hami` and the
Python import is `hami`.

```sh
python -m pip install najd-hami
```

```python
from hami import Hami

engine = Hami(model="hami")
draft = engine.prepare("Email ada@example.org", "spoof")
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

See [Hami Model](MODEL_CARD.md) for development coverage, clean controls and character F1 for each mode.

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
| SDKs, Gate, compiler, detector code and Arabic weights | [Apache 2.0](LICENSE) |
| Multilingual classifier weights (`multi.bin`) | [CC BY-SA 3.0](CC-BY-SA-3.0.txt) |
| [Hami Sans](https://huggingface.co/najdresearch/hami-sans) · rule-based OpenType font | [SIL OFL 1.1](https://huggingface.co/najdresearch/hami-sans/blob/v1.0-1231/OFL.txt) |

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
