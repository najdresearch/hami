---
title: Detection and masking
group: Guides
slug: detection
---
Use [the interactive example](/hami/#how-it-works) to compare **Detect** and **Mask** on the same contract request.

## Inspect a match

Call `detect(text)` to locate personal details without changing the message. Each match includes a type, the original text and its range. The end position is exclusive. Python uses Unicode code points and JavaScript uses UTF-16 code units. An emoji before the name can change the offset between runtimes.

Keep the returned text out of logs. When you need counts, record totals by type.

## Choose an operation

- **Mask** replaces detected details with labels like `[PERSON]`. Use it to keep the kind of detail visible.
- **Redact** substitutes a constant marker. Use it when the type itself gives away information.
- **Remove** deletes the detected spans. Check the surrounding words for awkward or misleading sentences.

These operations do not create a mapping for restoration. To restore a reply, use a [reversible request](/hami/replacement/).

## Supported entities

The default detector can classify matches as `PERSON`, `LOCATION`, `EMAIL`, `PHONE`, `IP`, `IBAN`, `ACCOUNT`, `CARD`, `NATIONALID`, `IQAMA` or `DATE`. A match without a more specific classification can appear as `PII`. A type describes a pattern. It cannot establish that an identifier is authentic.
