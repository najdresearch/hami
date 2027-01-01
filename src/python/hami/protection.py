"""Compose the SDK's detectors with synchronous, caller-owned text classifiers."""
import math
import re
from .packs import Packs

_BUILTINS = {"pii", "hami", "sans", "large", "secrets", "profanity"}


def _probability(value):
    if type(value) not in (float, int) or not 0 <= value <= 1 or not math.isfinite(value):
        raise ValueError("Expected a finite score between 0 and 1")
    return value


def _extensions(extensions=("privacy",), models=None, **options):
    if not isinstance(extensions, (list, tuple)) or not extensions or not all(
        isinstance(name, str) and name not in {"pii", "sans", "hami", "large"} for name in extensions
    ):
        raise ValueError("Choose extensions such as ['privacy'] or ['privacy', 'secrets']")
    if "model" in options or "classifiers" in options:
        raise ValueError("Use models with extensions")
    models = {} if models is None else models
    if not isinstance(models, dict) or set(models) - set(extensions):
        raise ValueError("Models must belong to selected extensions")
    models = models.copy()
    privacy = models.pop("privacy", "pii")
    if callable(privacy):
        options["_privacy_detector"] = privacy
        privacy = "pii"
    if privacy not in ("pii", "sans"):
        raise ValueError("Expected pii, sans or a local detection function for privacy")
    names = [privacy if name == "privacy" else name for name in extensions]
    if names == [privacy] and not models:
        return dict(options, model=privacy)
    return dict(options, model=names, classifiers=models)


def _checked(detector):
    def detect(text):
        if not isinstance(text, str):
            raise TypeError("Expected text")
        hits = detector(text)
        if not isinstance(hits, (list, tuple)):
            raise TypeError("Expected a list of spans")
        result = []
        last = 0
        for hit in hits:
            if not isinstance(hit, dict):
                raise ValueError("Expected a span")
            a, b, kind = hit.get("start"), hit.get("end"), hit.get("type")
            if (type(a) is not int or type(b) is not int or not last <= a < b <= len(text)
                    or not isinstance(kind, str) or not re.fullmatch("[A-Z][A-Z0-9_]*", kind)
                    or hit.get("text", text[a:b]) != text[a:b]):
                raise ValueError("Invalid privacy span")
            result.append(dict(start=a, end=b, type=kind, text=text[a:b]))
            last = b
        return result
    return detect


class _Factory(type):
    def __call__(cls, **options):
        if "extensions" in options or "models" in options:
            options = _extensions(**options)
        model = options.get("model")
        if model is None or isinstance(model, str) and model in ("pii", "hami", "sans", "large"):
            return super().__call__(**options)
        return Protection(cls, **options)


class Selectable(metaclass=_Factory):
    def _use_detector(self, detector):
        self._large = None
        self.detect = _checked(detector)

    def replace(self, text):
        """Return a reversible request. Keep its mapping local and close after use."""
        return self.prepare(text, mode="spoof")

    def protect(self, text):
        return Packs().protect(text, pii=self)


class Protection:
    """Combined checks return offsets only. Blocked text never has a sendable value."""

    def __init__(self, load, model, *, classifiers=None, thresholds=None, **options):
        names = [model] if isinstance(model, str) else model
        if not isinstance(names, (tuple, list)) or not names or not all(
            isinstance(n, str) and re.fullmatch(r"[a-z][a-z0-9_]*", n) for n in names
        ):
            raise ValueError("Choose a model or a nonempty list of model names")
        selected = set(names)
        if len(selected) != len(names) or selected & {"large", "hami"} or {"pii", "sans"} <= selected:
            raise ValueError("Choose distinct protections and at most one PII detector")
        classifiers = {} if classifiers is None else classifiers
        thresholds = {} if thresholds is None else thresholds
        custom = selected - _BUILTINS
        if not isinstance(classifiers, dict) or set(classifiers) != custom or not all(map(callable, classifiers.values())):
            raise ValueError("Supply one local classifier per custom model, including toxicity")
        if not isinstance(thresholds, dict) or not set(thresholds) <= custom:
            raise ValueError("Thresholds require a selected classifier")
        self._checks = [(n, classifiers[n], _probability(thresholds.get(n, 0.5))) for n in names if n in custom]
        self._packs = Packs(secrets="secrets" in selected, profanity="profanity" in selected)
        pii = selected & {"pii", "sans"}
        if not pii and options:
            raise ValueError("PII options require a selected PII detector")
        self._pii = load(model=pii.pop(), **options) if pii else None

    def protect(self, text):
        result = self._packs.protect(text, pii=self._pii)
        if result["blocked"]:
            return result
        for name, classify, threshold in self._checks:
            score = _probability(classify(text))
            if score >= threshold:
                result["entities"].append(dict(type=name.upper(), start=0, end=len(text),
                                               score=score, action="block"))
                result.update(blocked=True, text=None)
        return result

    def detect(self, text):
        return self.protect(text)["entities"]

    def detect_many(self, texts):
        return [self.detect(text) for text in texts]
