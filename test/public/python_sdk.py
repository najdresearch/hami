from importlib.metadata import version
from pathlib import Path
import sys
import json

from hami import Hami

assert version("najd-hami") == sys.argv[1]
engine = Hami()
for item in json.loads(Path(__file__).with_name("fixtures.json").read_text(encoding="utf-8")):
    text, expected = item["text"], item["expected"]
    found = {
        (span["type"], text[span["start"]:span["end"]])
        for span in engine.detect(text)
    }
    assert found == set(expected.items()), (item["id"], found)
    spoofed = engine.prepare(text, "spoof")
    if expected:
        assert all(value not in spoofed.text for value in expected.values())
    else:
        assert spoofed.text == text
    assert spoofed.restore(spoofed.text) == text
    print(item["id"], "detection, spoofing and restoration passed")
