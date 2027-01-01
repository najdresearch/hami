---
title: Hami Packs
group: Guides
slug: packs
---
Use optional filters in Python or JavaScript before handing text to a model or a messaging app. Your application decides when to run these checks and whether to send the result.

## Combine protections

See [Advanced configuration](/hami/configuration/) to combine privacy with secrets, profanity or a custom model.

## Choose a filter

- **Secrets** blocks the entire message when a recognized credential pattern matches.
- **Profanity** replaces matching words and phrases with `***`. It checks a word list in Arabic and English and can miss harmful language that depends on context.
- **Confidential** and **custom** replace terms you supply, such as internal project names.

Pack edits are irreversible. Keep the [PII alias workflow](/hami/#how-it-works) for names and addresses you need to restore.

## Python

After [installing the SDK](/hami/python/#install), try a fictional project name.

```python
from hami import Packs

filters = Packs(confidential=["Project Cedar"], secrets=True)
result = filters.protect("Please review Project Cedar.")
if result["blocked"]:
    raise ValueError("Review the message before sending")
print(result["text"])
# Please review [CONFIDENTIAL].
```

## JavaScript

Use the same filters with the [JavaScript SDK](/hami/javascript/#install).

```js
import { Packs } from "@najdresearch/hami";

const filters = new Packs({ confidential: ["Project Cedar"], secrets: true });
const result = filters.protect("Please review Project Cedar.");
if (result.blocked) throw new Error("Review the message before sending");
console.log(result.text);
// Please review [CONFIDENTIAL].
```

## Before sending

These examples run only the selected filters. To also mask PII, pass a Hami instance as `pii` to `protect` in Python or in the options object in JavaScript. If the check blocks a message or fails, stop sending and ask for review. Never fall back to the original text.
