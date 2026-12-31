# Lean verification

This Lake project contains Hami's Lean 4 specifications and proofs for rule
compilation, span decisions, field automata, and selected inference operations.

[ArabicBoundary.lean](Hami/ArabicBoundary.lean) proves that trailing trim removes
only permitted characters, preserves the Arabic comma in non-person spans, and
returns an endpoint within the input span. CI checks those proofs and compares
the C++ boundary helper with Lean on Unicode cases generated from fictional
examples and individual characters. These guarantees apply to trailing trim
after detection. Recall and false positives are measured separately in evaluation.

Install [Elan](https://github.com/leanprover/elan) and a C++17 compiler. From the
repository root, run:

```sh
cd lean
bash check.sh
```

The Lean version is pinned in [lean-toolchain](lean-toolchain). The check runs
without detector weights or benchmark datasets. The Lean and C++ sources are
licensed under [Apache-2.0](../LICENSE).
