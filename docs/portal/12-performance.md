---
title: Detector performance
group: Research
slug: performance
---
[Najd Hami PII](https://huggingface.co/najdresearch/hami-pii) covered every labeled detail in **87.56% of sensitive development messages**. In a separate set of fictional Arabic dialogues, coverage was **64.17%**. Both figures describe the [standalone detector](/hami/model/). The SDK defaults and Sans quickstart use different detectors.

[Benchmark report](https://huggingface.co/najdresearch/hami-pii/blob/f22ef3713e0c8805842553bd8e57af18a2ab9427/benchmarks.md) · [Download results as JSON](https://huggingface.co/najdresearch/hami-pii/resolve/f22ef3713e0c8805842553bd8e57af18a2ab9427/benchmarks.json) · [Score your own messages](/hami/evaluation/)

## What did Hami miss?

A message passes only if Hami finds every labeled non-space character. An alert on a message labeled clean counts as a false alarm. Character precision measures how much of the flagged text carried a sensitive label.

| Sample | Coverage | Fully covered | Alarm rate | Clean flagged | Character precision |
| --- | ---: | ---: | ---: | ---: | ---: |
| Development | 87.56% | 11,297/12,902 | 20.17% | 380/1,884 | 81.17% |
| Arabic | 91.35% | 5,569/6,096 | 21.92% | 376/1,715 | 83.57% |
| English | 84.12% | 5,712/6,790 | 2.52% | 4/159 | 79.96% |
| Mixed | 100.00% | 16/16 | 0.00% | 0/10 | 100.00% |
| Separate dialogues | 64.17% | 77/120 | 8.33% | 10/120 | 88.09% |

Arabic, English and mixed rows make up the 14,786 development messages. Counts include three additional fields from the Sitr annotation review. Scenarios can recur and sources can overlap with training. The separate 240 dialogues were frozen before fitting the Arabic name classifier. They have no independent human review.

Across development, Hami found **97.08% of labeled characters**. A single missed character still causes a message to fail. [See the failure cases](/hami/limitations/) before choosing a detector.

## Six development slices

These 1,152 messages are already in the development total. Every message contains labeled personal information, so the slices cannot measure false alarms.

| Dataset | Fully covered | Character precision |
| --- | ---: | ---: |
| Bisher · Arabic | 160/192 (83.33%) | 94.49% |
| Sitr · Arabic | 173/192 (90.10%) | 81.36% |
| Ai4Privacy · English | 146/192 (76.04%) | 96.11% |
| Gretel · English | 189/192 (98.44%) | 55.63% |
| Gretel (PIIMB) · English | 183/192 (95.31%) | 94.39% |
| Nemotron (PIIMB) · English | 123/192 (64.06%) | 95.55% |
| **All six** | **974/1,152 (84.55%)** | **87.54%** |

Hami fully covered 333/384 Arabic messages (86.72%) and 641/768 English messages (83.46%). [Compare detectors on Najd Arena](https://najdarena.com/benchmarks/pii#hami-pii). The two Gretel slices use different annotation policies. On the first, Hami covered nearly all messages, yet only 55.63% of the characters it flagged were labeled sensitive. Read coverage and precision together.

## Size and speed

The download includes the WebAssembly engine. Python uses Wasmtime to run it. The native rows describe separate C++ research builds. All four paths returned identical ordered labels and offsets for 15,026 messages.

| Runtime | Engine | Median | p95 | Messages/s |
| --- | ---: | ---: | ---: | ---: |
| Python with Wasmtime | 14.56 MiB | 1.80 ms | 7.98 ms | 384 |
| Chrome WASM | 14.56 MiB | 1.50 ms | 7.10 ms | 444 |
| Python native C++ | 15.09 MiB | 0.81 ms | 3.58 ms | 869 |
| Node.js native C++ | 15.14 MiB | 0.76 ms | 3.57 ms | 903 |

On an Apple M4 Pro running macOS, each pass processed the same 192 messages, 32 per slice. Each statistic is the median of three warm passes. Timing excludes initial loading. Engine sizes exclude wrappers and host runtimes.

## Memory

Python with Wasmtime peaked at 302.06 MiB of process memory, including compilation. Chrome added 69.45 MiB to the active renderer’s footprint after three passes over all 1,152 messages. The native Python process peaked at 45.39 MiB and Node.js ended at 78.94 MiB. These measurements use different scopes and cannot be ranked directly.

[Check the model files](https://huggingface.co/najdresearch/hami-pii/blob/f22ef3713e0c8805842553bd8e57af18a2ab9427/SHA256SUMS) before comparing runs. This benchmark measures detection. It leaves alias restoration and reply quality to separate tests.
