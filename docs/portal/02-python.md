---
title: Python SDK
group: SDKs
slug: python
---
For the [standalone Hugging Face model](/hami/model/), use the downloaded helper. Its `prepare()` method passes detections to the SDK for reversible aliases. The examples below use the SDK’s own detectors.

Use Python 3.10 or later in an activated virtual environment.

## Install

The [PyPI distribution](https://pypi.org/project/najd-hami/) installs as `najd-hami`. With SDK 1.2.0, `Hami()` selects Balanced. Choose `Hami(mode="maximum_protection")` for broader detection or `Hami(model="sans")` for Hami Sans. Import it as `hami`.

```bash
python -m pip install najd-hami
```

## Mask a message

```python
from hami import Hami

pii = Hami(model="hami")
text = "تواصل مع خالد العتيبي عبر khalid@example.org"
print(pii.mask(text))
```

## Restore a reply

Use fixed aliases only for this reproducible example. The saved reply stands in for a model call. Review `request.text` before passing it to a provider.

```python
from hami import Hami

pii = Hami(spoof_config={"pools": {
    "PERSON": ["Omar Reed"],
    "EMAIL": ["sami.fahad05361@example.com"]
}})
prompt = ("I want to send an email to Khalid Alotaibi. "
          "Ask him to send the signed contract to hr@company.com by Thursday.")
with pii.prepare(prompt, mode="spoof") as request:
    print(request.text)
    reply = ("Dear Omar Reed,\n\nPlease send the signed contract to "
             "sami.fahad05361@example.com by Thursday.\n\nBest regards,\n[Your Name]")
    print(request.restore(reply))
```

The restored email addresses Khalid Alotaibi and uses hr@company.com. Use `request.restore(reply, allow=["PERSON"])` to restore only names.

For optional credential checks and word filters, see [Hami Packs](/hami/packs/).
