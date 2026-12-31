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
