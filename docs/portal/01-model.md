---
title: Najd Hami PII
group: Start here
slug: model
---
Find names and contact details in Arabic and English on your own device. The [standalone research preview](https://huggingface.co/najdresearch/hami-pii) runs a 14.56 MiB WebAssembly detector on the CPU. You only need the Hami SDK for reversible requests.

## Download the model

In a Python virtual environment, download the files to a new directory. Review [the Python helper](https://huggingface.co/najdresearch/hami-pii/blob/main/hami_pii.py) before importing it.

```sh
python -m pip install huggingface_hub wasmtime
hf download najdresearch/hami-pii --local-dir hami-pii
cd hami-pii
```

Run the examples from this directory. `HamiPII()` checks the digest of `hami-pii.wasm` beside the helper, then loads it locally. Reuse the instance across messages.

## Mask a message

```python
from hami_pii import HamiPII

pii = HamiPII()
print(pii.mask("Email Khalid Alotaibi at hr@company.com."))
print(pii.mask("بريد سارة الحربي هو ada@example.org"))
```

```text
Email [PERSON] at [EMAIL].
بريد [PERSON] هو [EMAIL]
```

These labels are permanent. For a review interface, call `pii.detect("Email ada@example.org")` to get the underlying matches.

```json
[{"start": 6, "end": 21, "type": "EMAIL", "text": "ada@example.org"}]
```

Offsets count Unicode code points from zero and exclude the end. Matches can overlap. Masking merges overlaps and uses `[PII]` for conflicting types. The raw matches contain the original text. Keep them out of logs.

## Restore a reply

Install the optional [Python SDK](/hami/python/#install) in the same environment. Keep using `HamiPII` for detection. The SDK manages the aliases for one request.

```sh
python -m pip install najd-hami
```

```python
from hami_pii import HamiPII

pii = HamiPII()
draft = "Email Khalid Alotaibi at hr@company.com."

with pii.prepare(draft, mode="spoof") as request:
    print(request.text)
    reply = request.text.replace("Email ", "Please contact ")
    print(request.restore(reply))
```

The first line shows a fictional name and address. They vary between runs. The second line restores the details in a simulated reply.

```text
Please contact Khalid Alotaibi at hr@company.com.
```

For opaque references, use `mode="mask"` in `prepare()`. Both modes require the same open request to restore a reply. Review the outgoing text before sending it. An assistant can alter an alias or assign an instruction to the wrong person.

## Load from a file or cache

Use `HamiPII.from_file("hami-pii.wasm")` for a local file. If the helper is already on your Python path, `HamiPII.from_pretrained("najdresearch/hami-pii")` downloads only the model into the Hub cache. Add `local_files_only=True` to require a cached copy. Use the helper and model from the same revision.

Each call accepts up to 1 MiB of UTF-8 text. Wasmtime needs SIMD support. [Check the measured limitations](/hami/limitations/) and [score your own examples](/hami/evaluation/) before using the detector in a workflow.
