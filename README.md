# Hami

Detect personal information in Arabic and English, replace it with aliases, and restore matching aliases in a reply. Detection runs locally in Node.js.

**v1.0-1231** · [npm package](https://www.npmjs.com/package/@najdresearch/hami) · [Example](examples/round-trip.js) · [Tests](test/)

## Try it

Use Node.js 20.6 or newer. Install the release and save the example as `demo.mjs`.

```sh
npm install @najdresearch/hami@2026.12.31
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

Select Hami Model with `{ model: "hami" }` for local WebAssembly inference. Calling `Hami.load()` without options selects the compatibility font engine.

## Python

Install the Hami Sans SDK from PyPI. The distribution is `najd-hami` and the
Python import is `hami`.

```sh
python -m pip install "najd-hami==1.0.post1231"
```

```python
from hami import Hami

engine = Hami(contextual=True)
draft = engine.prepare("Email ada@example.org", "spoof")
print(draft.text)
print(draft.restore(draft.text))
```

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

[Source](src/) contains the Node.js modules shipped in the pinned package. Tests compare every JavaScript file byte for byte, copy the font together with its license and other runtime assets into ignored paths, and compare both engines against the npm build. The examples use fictional data and make no provider requests.

## License

Hami software is licensed under [Apache 2.0](LICENSE). This covers the Najd-authored SDK source in v1.0-1231. [Hami Sans](https://huggingface.co/najdresearch/hami-sans) remains under [SIL OFL 1.1](https://huggingface.co/najdresearch/hami-sans/blob/v1.0-1231/OFL.txt). See [NOTICE](NOTICE) for the scope of the grant and [attribution](NOTICE.md) for third-party components.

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
