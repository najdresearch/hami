---
title: Introduction
group: Start here
slug: ""
---
Hami finds personal details in Arabic and English. The SDK includes the detector and generates aliases on your device.

<!-- sdk-example -->

## Which detector runs?

The SDK examples use the bundled privacy detector. To keep the standalone detector for both masking and reversible requests, use [`HamiPII.prepare()`](/hami/model/#restore-a-reply).

[Follow a message through Hami](/hami/architecture/) to see where the mapping stays.

## Before you send

Check the outgoing text for missed details. Verify the recipient and instructions after restoration. [See limitations](/hami/limitations/) or [evaluate a detector](/hami/evaluation/).

To check credentials or filter specific terms in the SDKs, explore [Hami Packs](/hami/packs/).
