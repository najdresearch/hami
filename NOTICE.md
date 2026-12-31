# Hami Model attribution

Najd Research distributes the SDK, Gate, routing rules and inference implementation under Apache-2.0. The two flat numerical weight files are independent assets. The Arabic classifier (`ar.bin`) is Apache-2.0. The multilingual classifier (`multi.bin`) is under [CC BY-SA 3.0 Unported](https://creativecommons.org/licenses/by-sa/3.0/). Keep the license, attribution and change notices with those weights and apply share-alike to adaptations of them. See CC-BY-SA-3.0.txt, LICENSE, MIT-Faker.txt and THIRD_PARTY_NOTICES.txt.

Where present, Hami Sans derives from Noto Sans Arabic, copyright 2022 The Noto Project Authors, under SIL OFL 1.1. Its internal family name is Najd PII. The font license accompanies the font.

## Training sources

The detector incorporates synthetic supervision and statistical features from the following sources. The distribution excludes source documents and benchmark records. The credits describe training inputs. No endorsement is implied.

* [Sitr Arabic PII by mabahboh](https://huggingface.co/datasets/mabahboh/sitr-arabic-pii) and [Gretel PII Masking English v1 by Gretel](https://huggingface.co/datasets/gretelai/gretel-pii-masking-en-v1) use [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0). We filtered previously screened Arabic training records and recovered English offsets by exact literal matching.
* [OpenPII by Ai4Privacy, Ai Suisse SA](https://huggingface.co/datasets/ai4privacy/pii-masking-openpii-1.5m) and [Nemotron PII by NVIDIA](https://huggingface.co/datasets/nvidia/Nemotron-PII) are sourced through [KhalidAlharbi377’s multisource collection](https://huggingface.co/datasets/KhalidAlharbi377/pii-detection-multisource-en-saudi-arabic) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Only original English training examples with train provenance were selected.
* [Faker 37.12.0](https://pypi.org/project/Faker/37.12.0/) © 2012 Daniele Faraglia, MIT. Arabic name constants from ar_AA and ar_SA provide substitutions in selected training examples. See MIT-Faker.txt.
* [IAHLT Arabic NER](https://huggingface.co/datasets/HebArabNlpProject/arabic-iahlt-NER/tree/f3b43f40dcef6ea30c46aee455ede12f8333601a) by the Israeli Association of Human Language Technologies and its annotators, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We filtered training records, mapped person spans to a flat label set, and derived statistical features and support counts.
* Egyptian Arabic Wikipedia contributors via [Wikimedia's 20231101.arz snapshot](https://huggingface.co/datasets/wikimedia/wikipedia/tree/b04c8d1ceb2f5cd4588862100d08de323dccfbaa/20231101.arz), CC BY-SA 3.0. We identified English expressions in 26 selected passages to teach the multilingual classifier when an expression is not a personal name. We encoded features and optimized numerical parameters. This source applies to multi.bin only. Article histories list the contributors.

### Egyptian Arabic Wikipedia article credits

* https://arz.wikipedia.org/wiki/%D8%B3%D8%B1%D8%B7%D8%A7%D9%86%20%D8%A7%D9%84%D8%B1%D8%A6%D9%87
* https://arz.wikipedia.org/wiki/%D9%87%D9%8A%D8%B1%D9%88%D8%AC%D9%84%D9%8A%D9%81%D9%89
* https://arz.wikipedia.org/wiki/%D8%AA%D8%AE%D9%86
* https://arz.wikipedia.org/wiki/%D8%AD%D9%85%D8%B6%20%D9%86%D9%88%D9%88%D9%89
* https://arz.wikipedia.org/wiki/%D8%A8%D8%B7%D9%84%D9%8A%D9%85%D9%88%D8%B3%20%D8%A7%D9%84%D8%AA%D8%A7%D9%86%D9%89
* https://arz.wikipedia.org/wiki/%D9%83%D8%A7%D8%B1%D9%84%20%D9%8A%D9%88%D9%86%D8%AC
* https://arz.wikipedia.org/wiki/%D8%A8%D9%88%D9%84%D9%8A%D9%86%D9%8A%D8%B2%D9%8A%D8%A7
* https://arz.wikipedia.org/wiki/%D9%81%D8%B1%D9%8A%D8%AF%D8%B1%D9%83%20%D8%B3%D8%A7%D9%81%D9%8A%D9%86%D9%89
* https://arz.wikipedia.org/wiki/%D8%AC%D8%AF%D9%88%D9%84%20%D8%AF%D9%88%D8%B1%D9%89
* https://arz.wikipedia.org/wiki/%D9%83%D9%8A%D8%A8%D9%84%D8%B1
* https://arz.wikipedia.org/wiki/%D8%A7%D9%84%D8%B9%D8%A7%D9%84%D9%85%20%D8%A7%D9%84%D8%A7%D9%81%D8%AA%D8%B1%D8%A7%D8%B6%D9%89%20%D8%A7%D9%84%D8%B9%D8%B1%D8%A8%D9%89
* https://arz.wikipedia.org/wiki/%D8%B1%D8%B4%D9%8A%D8%AF%D9%87%20%D8%AC%D9%88%D9%86%D8%B2
* https://arz.wikipedia.org/wiki/%D9%81%D9%86%20%D8%A8%D8%B1%D9%88%D8%A8%D8%A7%D8%AC%D8%A7%D9%86%D8%AF%D9%89
* https://arz.wikipedia.org/wiki/%D8%A7%D9%84%D9%86%D8%B8%D8%A7%D9%85%20%D8%A7%D9%84%D8%AF%D9%88%D9%84%D9%89%20%D9%84%D9%84%D9%88%D8%AD%D8%AF%D8%A7%D8%AA
* https://arz.wikipedia.org/wiki/%D9%85%D9%84%D9%83%D9%8A%D8%A9%20%D8%B9%D8%A7%D9%85%D8%A9
* https://arz.wikipedia.org/wiki/%D9%8A%D9%88%D8%B1%D9%89%20%D9%85%D8%A7%D9%86%D9%8A%D9%86
* https://arz.wikipedia.org/wiki/%D9%85%D8%B1%D9%8A%D9%85%20%D9%85%D9%8A%D8%B1%D8%B2%D8%A7%D8%AE%D8%A7%D9%86%D9%89
* https://arz.wikipedia.org/wiki/%D9%85%D8%A7%D8%B1%D9%89%20%D8%B1%D9%88%D9%89
* https://arz.wikipedia.org/wiki/%D9%85%D8%A7%D8%B1%D9%83%20%D9%83%D9%8A%D8%B1%D9%8A%D9%86
* https://arz.wikipedia.org/wiki/%D9%81%D9%84%D8%A7%D8%AF%D9%8A%D9%85%D9%8A%D8%B1%20%D8%B3%D9%85%D9%8A%D8%B1%D9%86%D9%88%D9%81
* https://arz.wikipedia.org/wiki/%D8%B3%D9%8A%D8%B1%D8%AC%D9%89%20%D9%86%D9%88%D9%81%D9%8A%D9%83%D9%88%D9%81
* https://arz.wikipedia.org/wiki/%D8%A7%D8%A8%D8%B1%D8%A7%D9%87%D8%A7%D9%85%20%D8%B3%D9%85%D9%88%D8%A7%D9%84%D9%88%D9%81%D9%8A%D8%AA%D8%B4%20%D8%A8%D9%8A%D8%B3%D9%8A%D9%83%D9%88%D9%81%D9%8A%D8%AA%D8%B4
* https://arz.wikipedia.org/wiki/%D9%8A%D8%A7%D9%88%D8%B1%D9%89%20%D9%85%D9%8A%D8%AA%D8%B1%D9%88%D9%BE%D9%88%D9%84%D8%B3%D9%83%D9%89
* https://arz.wikipedia.org/wiki/%D8%A7%DA%A4%D8%AC%D9%8A%D9%86%D9%89%20%D9%85%D9%8A%D8%B4%D9%8A%D9%86%D9%83%D9%88
* https://arz.wikipedia.org/wiki/%D8%AF%D9%8A%D9%85%D9%88%D9%82%D8%B1%D8%A7%D8%B7%D9%8A%D9%8A%D9%86%20%D8%A7%D9%84%D8%B3%D9%88%D9%8A%D8%AF
* https://arz.wikipedia.org/wiki/%D8%A7%D9%84%D8%AD%D8%B2%D8%A8%20%D8%A7%D9%84%D9%84%D9%8A%D8%A8%D8%B1%D8%A7%D9%84%D9%89%20%D8%A7%D9%84%D8%AF%D9%8A%D9%85%D9%88%D9%82%D8%B1%D8%A7%D8%B7%D9%89%20%D8%A7%D9%84%D8%B1%D9%88%D8%B3%D9%89
