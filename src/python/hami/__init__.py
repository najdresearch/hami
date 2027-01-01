"""Run Hami Model or Hami Sans locally. Group adjacent personal glyphs for text operations."""

import ipaddress
import json
import re
import unicodedata
from hashlib import sha256
from importlib.resources import files
from io import BytesIO
from pathlib import Path

from fontTools.ttLib import TTFont

from .packs import Packs as Packs
from .session import prepare_session
from .spoof import Spoofer


def font_bytes():
    return files(__package__).joinpath("HamiSans.woff2").read_bytes()


def _key(text):
    return "".join(
        c
        for c in unicodedata.normalize("NFKD", text).lower()
        if c.isalnum() and c != "ـ"
    )


_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")
_ACCOUNT = re.compile(
    r"(?:\baccount(?: number| no\.?)?|\bacct|الحساب|حساب)\s*[:#=-]?\s*$", re.IGNORECASE
)


def _classify(item, text, places, lengths):
    # Only label spans found by the font. Preserve offsets and the original spelling.
    raw = item["text"]
    if _key(raw) in places:
        return "LOCATION"
    if item["type"] == "PERSON":
        return "PERSON"
    value = re.sub(r"[\u200e\u200f\u061c]", "", raw.translate(_DIGITS))
    if re.fullmatch(r"[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+", value):
        return "EMAIL"
    if "." in value or ":" in value:
        try:
            ip = ipaddress.ip_address(value)
        except ValueError:
            pass
        else:
            if ip.version == 4 or not (
                text[: item["start"]].endswith(":")
                or text[item["end"] :].startswith(":")
            ):
                return "IP"
    compact = re.sub(r"[ \t-]", "", value).upper()
    if len(compact) == lengths.get(compact[:2]) and re.fullmatch(
        r"[A-Z]{2}[0-9]{2}[A-Z0-9]+", compact
    ):
        return "IBAN"
    if re.fullmatch(
        r"[0-9]{4}[-/][0-9]{2}[-/][0-9]{2}|[0-9]{2}[-/][0-9]{2}[-/][0-9]{4}", value
    ):
        return "DATE"
    if not re.fullmatch(r"[+0-9() .\t-]+", value):
        return "PII"
    digits = re.sub("[^0-9]", "", value)
    prefix = text[max(0, item["start"] - 64) : item["start"]]
    if 8 <= len(digits) <= 24 and _ACCOUNT.search(prefix):
        return "ACCOUNT"
    if (
        re.fullmatch(r"(?:0|(?:00966|966)0?)[15][0-9]{8}", digits)
        or (value.startswith(("+", "00")) and 8 <= len(digits) <= 15)
        or (
            len(digits) == 10
            and re.fullmatch(
                r"\(?[2-9][0-9]{2}\)?[ .-]?[2-9][0-9]{2}[ .-][0-9]{4}", value
            )
        )
        or (
            7 <= len(digits) <= 15
            and re.search(
                r"(?:\bphone|\btel|\bmobile|جوال|هاتف)\s*:?\s*$", prefix, re.IGNORECASE
            )
        )
    ):
        return "PHONE"
    if len(digits) == 10 and digits[0] in "12":
        return "NATIONALID" if digits[0] == "1" else "IQAMA"
    if len(digits) == 16:
        return "CARD"
    return "PII"


from .protection import Selectable


class Hami(Selectable):
    def __init__(
        self,
        *,
        company_names=(),
        company_dict=None,
        spoof_config=None,
        direct=False,
        model=None,
        _privacy_detector=None,
        runtime=None,
        profile=None,
        contextual=False,
        backend=None,
        mode="balanced",
    ):
        if model == "pii":
            model = "hami"
        if model is None:
            model = "sans" if direct or profile is not None else "hami"
        if not isinstance(mode, str):
            raise TypeError("Expected a mode string")
        self.mode = re.sub(r"[ -]+", "_", mode.strip().lower())
        if self.mode not in ("balanced", "maximum_protection"):
            raise ValueError("Expected balanced or maximum_protection")
        if model != "hami" and self.mode != "balanced":
            raise ValueError("Maximum Protection requires Hami Model")
        self._custom_profile = None
        if model == "hami":
            if direct or any(x is not None for x in (backend, profile, runtime)):
                raise ValueError("The bundled model requires its built-in runtime")
            model, backend = "large", "embedded"
        elif model != "sans":
            raise ValueError("Select hami or sans")
        meta = json.loads(files(__package__).joinpath("cover.json").read_text())
        font = font_bytes()
        if sha256(font).hexdigest() != meta["sha256"]:
            raise ValueError("Unexpected font version")
        self._covered = set(meta["ids"])
        self._person = set(meta["person"])
        self._places = set(map(_key, meta["places"]))
        self._lengths = meta["iban"]
        if not isinstance(contextual,bool):raise TypeError("Expected contextual boolean")
        self._contextual=contextual
        self._spoofer = Spoofer(meta, company_names, company_dict, spoof_config)
        self._spoofer.contextual=contextual
        if _privacy_detector is not None:
            if self.mode != "balanced":
                raise ValueError("Custom privacy detectors configure their own mode")
            self._use_detector(_privacy_detector)
            return
        if not self._covered:
            raise ValueError("Missing Hami Sans coverage glyphs")
        self._embedded = backend == "embedded"
        if backend is not None and (not self._embedded or model!="large" or direct or profile is not None):
            raise ValueError("Embedded backend requires Hami Model and an explicit library")
        self._large = None
        self._typed = None
        if profile is not None:
            if direct or runtime is not None:
                raise ValueError("Choose one profile or runtime")
            folder = Path(profile).resolve()
            if model == "large":
                runtime = folder / "hami"
            elif model == "sans":
                font = (folder / "HamiSansTyped.woff2").read_bytes()
                spec = json.loads((folder / "types.json").read_bytes())
                if sha256(font).hexdigest() != spec["sha256"]:
                    raise ValueError("Mismatched typed font")
                self._typed = {int(k): v for k, v in spec["types"].items()}
                self._continuation = spec["continuation"]
                self._covered = set(self._typed) | {self._continuation}
        if model == "large" and not direct:
            if self._embedded:
                from .embedded import Embedded
                if runtime is None:
                    from .wasm_runtime import Wasm
                    self._large = Wasm(self.mode)
                else:
                    self._large = Embedded(runtime)
                return
            from .large import Large

            self._large = Large(runtime)
            return
        if model != "sans" or runtime is not None:
            raise ValueError("Invalid model or conflicting runtime options")
        self._direct = None
        with TTFont(BytesIO(font)) as tt:
            if direct:
                from .direct import Program

                self._direct = Program(tt)
            else:
                import uharfbuzz as hb

                tt.flavor = None
                data = BytesIO()
                tt.save(data)
                self._font = hb.Font(hb.Face(data.getvalue()))

    def _run(self, text, offset):
        if self._direct:
            clusters = self._direct.clusters(text)
        else:
            import uharfbuzz as hb

            buf = hb.Buffer()
            buf.add_str(text)
            buf.guess_segment_properties()
            hb.shape(self._font, buf)
            clusters = {}
            for g in buf.glyph_infos:
                clusters.setdefault(g.cluster, set()).add(g.codepoint)
        starts = sorted(clusters)
        for a, b in zip(starts, starts[1:] + [len(text)]):
            if self._typed is not None:
                if clusters[a] <= self._covered:
                    label = next(
                        (
                            self._typed[g]
                            for g in clusters[a]
                            if g != self._continuation
                        ),
                        None,
                    )
                    yield offset + a, offset + b, label
                continue
            if set(clusters[a]) <= self._covered:
                yield offset + a, offset + b, set(clusters[a]) <= self._person

    def detect_many(self, texts):
        if self._large:
            items=list(texts)
            return [self._refine(t,h) for t,h in zip(items,self._large.batch(items))]
        return [self.detect(t) for t in texts]

    def _refine(self,text,hits):
        if self._custom_profile is not None:
            from .profile import merge_profile
            return merge_profile(self._custom_profile, text, hits)
        if self._embedded or not self._contextual:return hits
        from .contextual import refine
        hits = refine(text,hits)
        if self._large:
            from .document import refine_document
            from .context80 import contextualize
            from .sequence81 import refine as apply_sequence, predict
            from .arabic82 import refine as refine82
            prior = apply_sequence(text, contextualize(text, refine_document(text, hits)), predict(text))
            return refine82(text, prior)
        return hits

    def detect(self,text):
        return self._refine(text,self._raw_detect(text))

    def _raw_detect(self, text):
        """Return half-open intervals in Python string indices."""
        if self._large:
            return self._large.batch([text])[0]
        spans = []
        for line in re.finditer(r"[^\r\n]+", text):
            start = line.start()
            previous = None
            for m in re.finditer(
                r"[A-Za-z\u0620-\u064a\u066e-\u066f\u0671-\u06d3]", line.group()
            ):
                arabic = ord(m[0]) >= 0x600
                if previous is not None and arabic != previous:
                    end = line.start() + m.start()
                    spans.extend(self._run(text[start:end], start))
                    start = end
                previous = arabic
            spans.extend(self._run(text[start : line.end()], start))
        result = []
        if self._typed is not None:
            for a, b, label in spans:
                if label is None and result and result[-1]["end"] == a:
                    result[-1]["end"] = b
                else:
                    result.append({"start": a, "end": b, "type": label or "PII"})
            for item in result:
                item["text"] = text[item["start"] : item["end"]]
            return result
        for a, b, person in spans:
            label = "PERSON" if person else "PII"
            if result:
                last = result[-1]
                gap = text[last["end"] : a]
                if not gap or (
                    last["type"] == label == "PERSON" and re.fullmatch(r"[ \t]+", gap)
                ):
                    last["end"] = b
                    if not person:
                        last["type"] = "PII"
                    continue
            result.append({"start": a, "end": b, "type": label})
        for item in result:
            item["text"] = text[item["start"] : item["end"]]
            item["type"] = _classify(item, text, self._places, self._lengths)
        return result

    def _replace(self, text, render, trim=False):
        parts = []
        pos = 0
        for item in self.detect(text):
            a, b = item["start"], item["end"]
            if trim:
                # Only repair whitespace touching a removed span.
                while a > pos and text[a - 1] in " \t":
                    a -= 1
                right = b
                while right < len(text) and text[right] in " \t":
                    right += 1
                if (
                    (
                        a == pos
                        and (pos == 0 or text[pos - 1] in "\r\n")
                        or a > 0
                        and text[a - 1] in "\r\n"
                    )
                    or right == len(text)
                    or text[right] in "\r\n,.!?،؛؟:;"
                ):
                    b = right
                elif a < item["start"] and right > b:
                    b = right
                    a += 1
                else:
                    a = item["start"]
            parts.extend((text[pos:a], render(item)))
            pos = b
        return "".join(parts) + text[pos:]

    def redact(self, text, replacement="[-----]"):
        return self._replace(text, lambda _: replacement)

    def remove(self, text):
        return self._replace(text, lambda _: "", True)

    def mask(self, text):
        return self._replace(text, lambda item: "[" + item["type"] + "]")

    def spoof(self, text):
        """Replace detected spans with consistent local aliases."""
        return self._spoofer.replace(text, self.detect(text))

    def prepare(self, text, mode="mask"):
        """Create a local reversible request. Only send the returned .text."""
        return prepare_session(text, self.detect(text), mode, self._spoofer)

    def reset_spoof(self):
        self._spoofer.reset()
