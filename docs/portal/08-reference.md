---
title: API reference
group: Reference
slug: reference
---
The Python and JavaScript SDKs run locally. The methods below accept a text string.

Use `Hami()` or `await Hami.load()` to start with the bundled detector. See [Advanced configuration](/hami/configuration/) for other detectors.

## Detection

`detect(text)` returns the type, matched text, start and exclusive end. Python counts Unicode code points and JavaScript counts UTF-16 units. Avoid logging matches.

## Irreversible transformations

- `mask(text)` substitutes type labels such as `[EMAIL]`.
- `redact(text)` replaces each match with a constant.
- `remove(text)` deletes matched spans. Review the surrounding sentence.

Hami Sans changes the appearance of text. Copying it can expose the original characters.

## Reversible requests

`prepare(text)` defaults to opaque references in the SDK. Use `request = hami.replace(text)` for realistic aliases. Only share `request.text`. Run `request.restore(reply)` locally and close the request when finished. Altered aliases may remain in the response.

## Alias lifetime

Each request owns its mapping. Keep it private and close it after restoration. See [advanced options](/hami/configuration/#alias-lifetime) for longer-lived aliases.
