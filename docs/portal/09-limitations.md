---
title: Limitations
group: Reference
slug: limitations
---
Treat the transformed text as a draft to review. An unusual spelling can slip through, and an ordinary word can be mistaken for a name.

## Where detection fails

The [standalone research preview](/hami/model/) fully covered **77 of 120** sensitive fictional Arabic dialogues. Only **2 of 18** messages with ambiguous names passed. The detector also flagged 10 of 120 clean dialogues. These small examples lack independent human review.

Against the preceding dialogue checkpoint, 20 development messages gained full coverage and 18 lost it, including 17 in English. This model failed the check for regressions. See [coverage and false alarms](/hami/performance/) for the full comparison.

A name that switches scripts can remain partly visible. A greeting or an adjacent word can be removed unnecessarily. Test both cases when reviewing output. The standalone helper accepts up to 1 MiB of UTF-8 text per call.

## What stays local

The SDK examples process text on your device. Your application controls the network call. An external assistant receives every detail you include in the submitted text, including missed matches and clues from the surrounding context.

## When a reply changes

An assistant might shorten an alias or assign an instruction to the wrong person. Check recipients, addresses and dates after restoration. Never retry a failed transformation by automatically sending the original prompt.

## Before deployment

Test on fictional examples representative of your languages and formats. Include messages that contain no private details. Check both missed information and unnecessary changes. [Evaluate a detector](/hami/evaluation/) explains the metrics.

A font can hide text visually while the original remains available to software and anyone who copies it. Use a text transformation when sharing data.
