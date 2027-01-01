# Hami Gate

Point a text-only OpenAI-compatible client at `http://127.0.0.1:8769/v1` and keep its provider API key in the client. Gate supports Chat Completions and Responses, including streaming. The local detector identifies sensitive text, Gate substitutes aliases before forwarding the request and restores recognized aliases in the reply. Each request has a separate mapping. Detection can miss private information, and a rewritten alias may stay in a reply.

Run **Balanced**, the default mode for Hami Model, on the host loopback interface.

```sh
docker run --rm -p 127.0.0.1:8769:8769 ghcr.io/najdresearch/hami-gate:latest \
  --upstream https://api.openai.com/v1
```

Choose **Maximum Protection** at startup to prioritize coverage. This can mask more ordinary text.

```sh
docker run --rm -p 127.0.0.1:8769:8769 -e HAMI_MODE=maximum_protection \
  ghcr.io/najdresearch/hami-gate:latest --upstream https://api.openai.com/v1
```

For the lightweight Hami Sans detector, use `-e HAMI_DETECTOR=sans` and leave `HAMI_MODE` unset. Maximum Protection requires Hami Model. The body’s `model` field selects the upstream LLM. Neither detector setting can be changed by a client request.

Use only a trusted upstream. Gate forwards the authorization header to that endpoint. Keep Gate on loopback and avoid untrusted callers. To use opaque references in place of synthetic aliases, append `--mask` after the upstream URL.

## Build and test

With the verified release wheel in the same directory as this Dockerfile, run the following. Tests use a local echo provider and require no API key.

```sh
docker build -t hami-gate:test .
docker run --rm -i --network none --entrypoint python hami-gate:test -B - < test_modes.py
for mode in balanced maximum_protection; do
  docker run --rm -i --network none -e HAMI_MODE="$mode" --entrypoint python \
    hami-gate:test -B - < smoke.py
done
```

## Licensing

Gate and SDK code use Apache-2.0. The bundled multilingual weights in `hami/model/multi.bin` use CC-BY-SA-3.0. Hami Sans uses OFL-1.1. The image includes [NOTICE](NOTICE) and the Python package notices and licenses.
