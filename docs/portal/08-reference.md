---
title: API reference
group: Reference
slug: reference
---
The Python and JavaScript SDKs run locally. The methods below accept a text string.

## Detection

`detect(text)` returns the type, matched text, start and exclusive end. Python counts Unicode code points and JavaScript counts UTF-16 units. Avoid logging matches.

## Irreversible transformations

- `mask(text)` substitutes type labels such as `[EMAIL]`.
- `redact(text)` replaces each match with a constant.
- `remove(text)` deletes matched spans. Review the surrounding sentence.

Hami Sans changes the appearance of text. Copying it can expose the original characters.

## Reversible requests

`prepare(text)` defaults to opaque references in the SDK. Choose spoof mode explicitly to create realistic aliases. Use the same request to restore the reply. Altered aliases may remain in the response.

Keep separate instances per tenant. Configure exclusions with `company_dict` in Python or `companyDict` in JavaScript. Keep mappings out of logs and follow-up prompts.

## Alias lifetime

`spoof(text)` reuses assignments on the instance. Clear them with `reset_spoof()` in Python or `resetSpoof()` in JavaScript. For reversible exchanges prefer a request with a defined lifetime.
