---
title: Hami Gate
group: Integrations
slug: gate
---
Gate is a local proxy for OpenAI-compatible text requests. Use it when your application already calls a chat or responses endpoint.

## Run with Docker

The [Hami Gate image](https://github.com/orgs/najdresearch/packages/container/package/hami-gate) uses Hami Model in Balanced mode and supports Linux AMD64 and ARM64. Pull it from GitHub Container Registry.

```bash
docker pull ghcr.io/najdresearch/hami-gate:latest
```

For Maximum Protection add `-e HAMI_MODE=maximum_protection` before the image name. For font detection use `-e HAMI_DETECTOR=sans` and leave `HAMI_MODE` unset.

Set `HAMI_UPSTREAM_URL` to your trusted OpenAI-compatible endpoint, including its `/v1` path. Use an address that the container can reach.

```bash
docker run --rm -p 127.0.0.1:8769:8769 \
  ghcr.io/najdresearch/hami-gate:latest \
  --upstream "${HAMI_UPSTREAM_URL:?Set HAMI_UPSTREAM_URL first}"
```

Set your client's base URL to `http://127.0.0.1:8769/v1`. The upstream receives transformed text, model settings and the forwarded bearer credential.

## Replacement policy

Gate uses realistic aliases by default. Use `--mask` for opaque references. A private policy passed with `--policy private.json` can exclude directory entries from generated aliases. A directory cannot guarantee that an alias matches nobody.

## Check the response

Gate clears the mapping after each request. Streaming can wait until a complete line is validated. A correctly restored name can still appear in the wrong role. Check recipients before taking any action.

## Streaming and follow-ups

Keep a single request open until the stream finishes. Check aliases split across chunks with fictional examples. After an interruption, discard incomplete output and review a fresh request before retrying. For a follow-up turn, prepare the entire outgoing history again. Never send locally restored history directly upstream.
