---
title: JavaScript SDK
group: SDKs
slug: javascript
---
The SDK includes the detector. No separate model download is needed.

## Install

Use Node.js 20.6 or later and save as `demo.mjs`.

Install [@najdresearch/hami from npm](https://www.npmjs.com/package/@najdresearch/hami) in your project.

```bash
npm install @najdresearch/hami
```

## Mask a message

`detect` finds the details. `mask` replaces them with labels.

```javascript
import { Hami } from "@najdresearch/hami";

const hami = await Hami.load();
const text = "Email Khalid Alotaibi at hr@company.com.";

for (const hit of hami.detect(text)) {
  console.log(hit.type, hit.text);
}
console.log(hami.mask(text));
hami.close();
```

```text
PERSON Khalid Alotaibi
EMAIL hr@company.com
Email [PERSON] at [EMAIL].
```

## Restore a reply

`replace` generates aliases. This example simulates a reply using the changed text, then restores the original details on your device.

```javascript
import { Hami } from "@najdresearch/hami";

const hami = await Hami.load();
const text = "Email Khalid Alotaibi at hr@company.com.";
const request = hami.replace(text);
try {
  console.log(request.text);
  const reply = request.text.replace("Email ", "Please contact ");
  console.log(request.restore(reply));
} finally {
  request.close();
}
hami.close();
```

Sample output. Your aliases may differ.

```text
Email Alice Collins at omar.rashid18533@example.com.
Please contact Khalid Alotaibi at hr@company.com.
```

Keep the request private and review the text before sharing it. Only unchanged aliases can be restored reliably.

[Advanced configuration](/hami/configuration/)
