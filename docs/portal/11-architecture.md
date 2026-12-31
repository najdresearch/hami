---
title: How Hami works
group: Start here
slug: architecture
---
Hami separates **detection** from **replacement**. Hami Sans and Hami Model find
candidate spans. The SDK decides what to do with those spans. Gate and the
browser extension use the SDK to protect text at the point where it is shared.

## How the components fit together

```mermaid
%% Hami Compile builds the rule-based font. Hami Core combines rules and weights. The SDK uses either detector to protect text.
flowchart TD
    D[Dictionaries + rules] --> C[Hami Compile]
    W[Rules + weights] --> K[Hami Core]
    C --> S[Hami Sans]
    K --> M[Hami Model]
    S --> V[Visual masking]
    S --> SDK[Hami SDK]
    M --> SDK
    M --> X[Direct detection]
    SDK --> A[Your app]
    SDK --> G[Hami Gate]
    SDK --> B[Extension]
```

| Component | Responsibility |
| --- | --- |
| **Hami Compile** | Builds custom font variants from staged rules and a dictionary profile. It adds supported terms, tests their OpenType shaping and can build an optional local detector runtime. Dictionary changes update rules. Training weights is a separate step. |
| **Hami Core** | The shared detection implementation. It evaluates rule and field programs, applies context and boundary logic, and runs sequence inference when model data is present. Core is an implementation layer inside the runtime. |
| **Hami Sans** | The lightweight, rule-only detector. It encodes Arabic and English rules as OpenType substitutions. A browser can cover matching text while it shapes the font. An SDK can also shape the font and map covered glyphs back to source text. |
| **Hami Model** | The detector with learned inference. It shares the rule-based foundation with Sans and adds contextual scoring and native span processing. It runs as executable code, including WebAssembly in the JavaScript SDK's model backend. |
| **Hami SDK** | The Python and JavaScript APIs. They return typed spans and can transform the text through masking, removal, redaction or spoofing. A session keeps the mapping for restoring matching placeholders or aliases. |
| **Hami Gate** | An OpenAI-compatible HTTP proxy. It uses the SDK to spoof detected values before forwarding a request, then restores matching aliases in JSON or streamed replies. The image loads Hami Model in Balanced mode by default. |
| **Hami Extension** | A Chrome integration that applies the SDK to supported paste events, inserts the protected draft, and can highlight or copy restored values from supported replies. It uses Hami Sans and keeps mappings in browser memory. |
| **Hami Packs** | Optional sets of additional SDK checks for specific kinds of content, such as credentials and regulated terms. |

Think of Hami Sans as Hami’s detection without the learned model. The two
paths share rules, but their execution and output can differ. The font
returns glyphs through shaping. Hami Model returns typed spans through its
runtime. Visual covering leaves the original characters accessible to
copying and extraction. Use the SDK or Gate to transform the actual text
before it crosses a boundary.

## Model modes

Both SDKs and Gate run the same routing and boundary rules. Balanced routes by script and merges evidence across mixed-language fields. Maximum Protection takes the union of the two underlying detectors. It can produce more false alarms. The English path includes two token classifiers executed with WebAssembly. Python uses Wasmtime, and the Node SDK uses a local Pyodide runtime for the shared rules.

## What happens to a prompt

For a prompt containing `ada@example.org`, the detector can return an
`EMAIL` span. The SDK can then substitute a synthetic email and keep the
original-to-alias mapping in the session. In Gate, the provider receives the
transformed prompt. Gate uses that request’s mapping to restore matching
aliases as the response arrives, even when a supported alias is split across
chunks. In the extension, restoration happens in the browser view or when
copying supported replies.

Detection can miss a value. A provider can omit, edit or misuse an alias.
Review the outgoing text and restored reply. Spoofing is reversible text
replacement and provides no encryption.

## What each language does

- **Python** prepares rules and assets, builds fonts with fontTools, and runs
  training and evaluation. The Python SDK exposes detection and text operations
  to applications, and the Python Gate server handles HTTP and streaming.
- **C and C++** execute the native detection path. This includes rule execution,
  structured fields, boundary handling and learned inference. Native builds can
  target WebAssembly so JavaScript can invoke the detector in process.
- **JavaScript** exposes the Node SDK, adapts WebAssembly output to JavaScript
  string offsets, manages transformations and sessions, and integrates with
  browser editors through the extension.
- **Lean 4** specifies and proves properties of selected operations, including
  rule compilation, automata and span handling. For Arabic trailing boundaries,
  Lean proves that trim removes only permitted characters, preserves Arabic
  commas in non-person spans and keeps the endpoint within the input span.
  CI also compares the C++ helper with Lean on fictional Unicode cases.

Lean checks the stated properties of the formal specification. The C++
comparison checks implementation agreement on the cases it exercises.
Benchmarking measures detection quality, including leakage, overmasking and
generalization. [Lean source and verification](https://github.com/najdresearch/hami/tree/main/lean)

## Licensing

The SDKs, Gate, compiler and inference code use [Apache 2.0](https://github.com/najdresearch/hami/blob/main/LICENSE). The separate [multilingual weights](https://huggingface.co/najdresearch/hami/blob/main/NOTICE.md) use CC BY-SA 3.0.

[Hami Sans](https://huggingface.co/najdresearch/hami-sans) encodes detection rules in OpenType tables. The compiled font uses **SIL Open Font License 1.1**. Keep the font license with the font.
