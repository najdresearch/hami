---
title: Limitations
group: Reference
slug: limitations
---
Treat the transformed text as a draft to review. An unusual spelling can slip through, and an ordinary word can be mistaken for a name.

## What stays local

The SDK examples process text on your device. Your application controls the network call. An external assistant receives every detail you include in the submitted text, including missed matches and clues from the surrounding context.

## When a reply changes

An assistant might shorten an alias or assign an instruction to the wrong person. Check recipients, addresses and dates after restoration. Never retry a failed transformation by automatically sending the original prompt.

## Before deployment

Test on fictional examples representative of your languages and formats. Include messages that contain no private details. Check both missed information and unnecessary changes. [Evaluate a detector](/hami/evaluation/) explains the metrics.

A font can hide text visually while the original remains available to software and anyone who copies it. Use a text transformation when sharing data.
