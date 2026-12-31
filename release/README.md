# Hami

Install with `python -m pip install najd-hami`. Detection runs locally in Python and WebAssembly. Python offsets count Unicode code points.

```python
from hami import Hami

model = Hami()  # Balanced
strict = Hami(mode="maximum_protection")
text = "تواصل مع alex@example.org"
print(model.detect(text))
print(strict.mask(text))
with model.prepare(text, mode="spoof") as request:
    reply = request.text  # replace with a provider response
    print(request.restore(reply))
```

Balanced routes Arabic and English by script and combines evidence within mixed text. Maximum Protection keeps the union of the two detectors. It usually masks more text, can miss context-specific spans from Balanced, and can increase false alarms. Both can miss private information. Check the output before sending sensitive text. Reuse a detector across requests. Keep each reversible mapping private and scoped to one request. Only unchanged aliases can be reliably restored.

Use `Hami(model="sans")` to opt into font detection. Keep the SDK mode separate from the per-request substitution choice. SDK code is Apache-2.0. The multilingual weights (`multi.bin`) are separately licensed under CC BY-SA 3.0. Hami Sans is OFL-1.1. See the packaged notices for attribution.


[Node.js SDK](../docs/portal/03-javascript.md) · [Gate](../docs/portal/04-gate.md) · [Model](https://huggingface.co/najdresearch/hami)

## npm release automation

The [Node SDK workflow](../.github/workflows/hami-npm.yml) uses GitHub OIDC. Keep the trusted publisher on [the scoped package](https://www.npmjs.com/package/@najdresearch/hami/access) set to GitHub Actions, owner `najdresearch`, repository `hami`, filename `hami-npm.yml`, no environment and direct publishing enabled. No saved npm token or separate dist-tag permission is required.

### Verify without a release

Run `gh workflow run hami-npm.yml --ref main` in this checkout. A manual run tests the pinned SDK on Node 20, 22 and 24 and checks the GitHub identity exchange with npm. The isolated authentication job discards the short-lived credential. The publish job must be skipped. A successful exchange alone does not test write permission. [npm requires the first successful publication within two days of configuring a new trusted publisher](https://docs.npmjs.com/trusted-publishers/#trusted-publisher-configuration-expiry).

### Release an SDK

1. Put the approved `najdresearch-hami-<version>.tgz` in the Hami Model repository's `distribution/` directory. Record the exact Hugging Face commit and the archive's SHA-256 digest.
2. Review the stable version, commit and digest in [npm.json](npm.json). Run `python3 -B release/test_npm_release.py` and `python3 -B release/npm_release.py /path/to/the/archive.tgz`.
3. **Merging a change to that manifest on main requests public npm publication.** The workflow checks the package identity, repository, digest and version, then runs the SDK tests. It checks the archive and registry again before publishing with provenance. Repeating an already-published, byte-identical release does nothing. A different digest for the same version stops the job.

If a release job fails, inspect the registry first. For an eligible missing version, rerun the original push workflow after resolving the failure. The manual verification workflow cannot retry a publication.
