---
title: JavaScript SDK
group: SDKs
slug: javascript
---
Use Node.js 20.6 or later. Save examples in files ending in `.mjs`.

## Install

Install the [npm release](https://www.npmjs.com/package/@najdresearch/hami) in your project. The default `Hami.load()` selects Hami Sans. To use the detector featured in the model comparison, pass `{ model: "hami" }`.

```bash
npm install @najdresearch/hami@2026.12.31
```

## Mask a message

```javascript
import { Hami } from "@najdresearch/hami";

const pii = await Hami.load({ model: "hami" });
const text = "تواصل مع خالد العتيبي عبر khalid@example.org";
console.log(pii.mask(text));
```

## Restore a reply

Use fixed aliases only for this reproducible example. Review the transformed text before using a real assistant. Always close the request, even on failure.

```javascript
import { Hami } from "@najdresearch/hami";

const pii = await Hami.load({
  spoofConfig: { pools: {
    PERSON: ["Omar Reed"],
    EMAIL: ["sami.fahad05361@example.com"]
  }}
});
const prompt = "I want to send an email to Khalid Alotaibi. " +
  "Ask him to send the signed contract to hr@company.com by Thursday.";
const request = pii.prepare(prompt, "spoof");
try {
  console.log(request.text);
  const reply = "Dear Omar Reed,\n\nPlease send the signed contract to " +
    "sami.fahad05361@example.com by Thursday.\n\nBest regards,\n[Your Name]";
  console.log(request.restore(reply));
} finally {
  request.close();
}
```

The restored reply addresses Khalid Alotaibi and uses hr@company.com. Use `request.restore(reply, ["PERSON"])` to restore only names.

For optional credential checks and word filters, see [Hami Packs](/hami/packs/).
