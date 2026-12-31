# Hami

Detect Arabic and English personal details locally. Use fictional data first. Review results before sharing text.

## Python

Install with `python -m pip install najd-hami`.

```python
from hami import Hami

engine = Hami(model="hami")
print(engine.detect("Email ada@example.org"))
```

## Node.js

Install with `npm install @najdresearch/hami`. Run as a module.

```js
import { Hami } from "@najdresearch/hami";
const engine = await Hami.load({ model: "hami" });
const session = engine.prepare("راسلني على ali@example.org", "spoof");
try {
  console.log(session.text);
  console.log(session.restore(session.text));
} finally {
  session.close();
}
```

Both SDKs select Hami Sans by default. Choose Hami Model explicitly for WebAssembly inference. Aliases can be restored when they survive a reply unchanged. Review the result before acting. Keep the original and session private.

[Documentation](https://docs.najdresearch.com/hami/) · [Model](https://huggingface.co/najdresearch/hami) · [Source](https://github.com/najdresearch/hami)

Hami software and model weights use Apache 2.0. The rule-based Hami Sans OpenType font uses SIL OFL 1.1.
