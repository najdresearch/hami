"""Load one SDK detector at startup. Never share mutable spoof mappings."""

import os
from copy import copy

from hami import Hami


def configured_detector():
    model = os.environ.get("HAMI_DETECTOR", "hami")
    mode = os.environ.get("HAMI_MODE", "balanced")
    if mode not in {"balanced", "maximum_protection"}:
        raise ValueError("HAMI_MODE must be balanced or maximum_protection")
    if model == "hami":
        return Hami(model="hami", mode=mode)
    if model == "sans":
        if mode != "balanced":
            raise ValueError("maximum_protection requires HAMI_DETECTOR=hami")
        return Hami(model="sans", contextual=True)
    raise ValueError("HAMI_DETECTOR must be hami or sans")


def request_detector(engine):
    # The SDK synchronizes WASM inference. Its alias fallback is stateful, so
    # copy and reset it per request while keeping the compiled detector warm.
    local = copy(engine)
    local._spoofer = copy(engine._spoofer)
    local._spoofer.reset()
    local._spoofer.contextual = True
    return local
