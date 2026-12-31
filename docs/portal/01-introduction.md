---
title: Introduction
group: Start here
slug: ""
---
Try [Najd Hami PII in Python](/hami/model/) with or without the Hami SDK. The [Hugging Face model](https://huggingface.co/najdresearch/hami-pii) has its own [benchmarks](/hami/performance/) and [limitations](/hami/limitations/).

Protect personal details before sending a prompt to an AI assistant. Hami detects names and contact details in Arabic and English, replaces them locally and restores matching aliases in the reply.

The quickstart demonstrates Hami Model in Balanced mode. For mode selection, see [Python](/hami/python/) or [Node.js](/hami/javascript/). Choose **Restore** to check the full round trip with a saved reply.

<!-- sdk-example -->

## Install

- [Python SDK](/hami/python/) uses the `najd-hami` distribution.
- [JavaScript SDK](/hami/javascript/) uses the `@najdresearch/hami` npm package.
- [Hami Gate](/hami/gate/) runs as a Docker container.

[See how Hami works](/hami/architecture/), from font compilation to response restoration.

## Before you send

Check the outgoing text for missed details. Verify the recipient and instructions after restoration. [See limitations](/hami/limitations/) or [evaluate a detector](/hami/evaluation/).

To check credentials or filter specific terms in the SDKs, explore [Hami Packs](/hami/packs/).
