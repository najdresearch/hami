---
title: Python SDK
group: SDKs
slug: python
---
The SDK includes the detector. No separate model download is needed.

## Install

Python 3.10 or later.

Install [najd-hami from PyPI](https://pypi.org/project/najd-hami/) in your Python environment.

```bash
python -m pip install najd-hami
```

## Mask a message

`detect` finds the details. `mask` replaces them with labels.

```python
from hami import Hami

hami = Hami()
text = "Email Khalid Alotaibi at hr@company.com."

for hit in hami.detect(text):
    print(hit["type"], hit["text"])
print(hami.mask(text))
```

```text
PERSON Khalid Alotaibi
EMAIL hr@company.com
Email [PERSON] at [EMAIL].
```

## Restore a reply

`replace` generates aliases. This example simulates a reply using the changed text, then restores the original details on your device.

```python
from hami import Hami

hami = Hami()
text = "Email Khalid Alotaibi at hr@company.com."
with hami.replace(text) as request:
    print(request.text)
    reply = request.text.replace("Email ", "Please contact ")
    print(request.restore(reply))
```

Sample output. Your aliases may differ.

```text
Email Alice Collins at omar.rashid18533@example.com.
Please contact Khalid Alotaibi at hr@company.com.
```

Keep the request private and review the text before sharing it. Only unchanged aliases can be restored reliably.

[Advanced configuration](/hami/configuration/)
