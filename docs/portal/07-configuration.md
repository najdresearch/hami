---
title: Advanced configuration
group: Guides
slug: configuration
---
Start with the defaults. Change the settings below when you need more checks, a different detector or repeatable test data.

## Combine protections

Pass a list of extensions to run several checks on the same message. Use `protect` for a send decision. Only forward the returned text when the result allows it. Stop on any error.

| Selection | What runs | Result |
| --- | --- | --- |
| `privacy` | Bundled Arabic and English PII detector | Masks personal details |
| `secrets` | Credential patterns | Blocks recognized secrets |
| `profanity` | Arabic and English word lists | Censors matching terms |
| `toxicity` or a custom name | A local scoring function you supply | Blocks at or above its threshold |

```python
from hami import Hami

guard = Hami(extensions=["privacy", "secrets"])
result = guard.protect("Email ada@example.org")
if not result["blocked"]:
    print(result["text"])  # Email [EMAIL]
```

```js
import { Hami } from "@najdresearch/hami";

const guard = await Hami.load({ extensions: ["privacy", "secrets"] });
try {
  const result = guard.protect("Email ada@example.org");
  if (!result.blocked) console.log(result.text); // Email [EMAIL]
} finally {
  guard.close();
}
```

## Use your own privacy model

Load your model once and pass a synchronous function as `models={"privacy": predict}` in Python or `models: { privacy: predict }` in JavaScript. Hami calls `predict(text)` locally. Return sorted, non-overlapping spans such as `[{"type": "PERSON", "start": 0, "end": 3}]` for “Ada writes”. The end is exclusive. Count Unicode code points in Python and UTF-16 units in JavaScript. An empty list means no matches. Use trusted functions since they receive the original text.

## Connect a local classifier

No toxicity weights are bundled. Load a model once in your application and pass its synchronous scoring function. The examples accept a function named `score` that takes a string and returns a number between 0 and 1. Adapt the output of your model to that scale. Choose a threshold using representative examples. The default is 0.5.

```python
def make_guard(score):
    return Hami(
        extensions=["privacy", "secrets", "toxicity"],
        models={"toxicity": score},
        thresholds={"toxicity": 0.8},
    )
```

```js
function makeGuard(score) {
  return Hami.load({
    extensions: ["privacy", "secrets", "toxicity"],
    models: { toxicity: score },
    thresholds: { toxicity: 0.8 },
  });
}
```

A blocked result has no sendable text. A credential block stops the custom checks. Otherwise each callback sees the original message, including any personal details. Use trusted local functions. A missing classifier or invalid score raises an error. Hami never downloads a model based on a name.

Use `protect()` for combined checks. For reversible aliases use `replace()` on a privacy-only instance. To select the font rules, set `models={"privacy": "sans"}` in Python or `models: { privacy: "sans" }` in Node.js.

## Choose a detector

| Detector | Python | Node.js |
| --- | --- | --- |
| Najd Hami PII | `Hami(extensions=["privacy"])` | `await Hami.load({ extensions: ["privacy"] })` |
| Najd Hami PII Sans | `Hami(models={"privacy": "sans"})` | `await Hami.load({ models: { privacy: "sans" } })` |

Privacy is the default. Use `Hami()` or `await Hami.load()` for the bundled PII detector. The [standalone model](/hami/model/) loads separate weights through `HamiPII()`.

## Alias lifetime

`replace()` generates aliases automatically and keeps the mapping on the request. Use separate SDK instances for different tenants. Keep mappings out of logs and prompts.

For a repeatable test, supply fixed aliases. Use fictional data and reserve these small pools for tests.

```python
from hami import Hami

hami = Hami(spoof_config={"pools": {"PERSON": ["Omar Reed"]}})
```

```javascript
import { Hami } from "@najdresearch/hami";

const hami = await Hami.load({ spoofConfig: { pools: { PERSON: ["Omar Reed"] } } });
```

For instance-wide assignments, `spoof(text)` reuses aliases until you call `reset_spoof()` in Python or `resetSpoof()` in JavaScript. Use a request for reversible conversations.
