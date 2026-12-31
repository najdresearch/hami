"""Exercise the wheel installed in isolation, including mixed Unicode and recovery."""
from concurrent.futures import ThreadPoolExecutor
from hami import Hami

default, maximum, font = Hami(), Hami(mode="maximum_protection"), Hami(model="sans")
assert default.mode == "balanced" and maximum.mode == "maximum_protection"
assert default.detect("تواصل مع حمد") != maximum.detect("تواصل مع حمد")
for engine in (default, maximum, font):
    for text in ("راسلني على ali@example.org", "Email ali@example.org", "📦 راسل ali@example.org now"):
        assert any(x["text"] == "ali@example.org" for x in engine.detect(text))
        for action in ("spoof", "mask"):
            with engine.prepare(text, mode=action) as request:
                assert "ali@example.org" not in request.text
                assert request.restore("OK " + request.text) == "OK " + text
for opts in ({"mode": ""}, {"mode": "unknown"}, {"model":"sans","mode":"maximum_protection"}):
    try:
        Hami(**opts)
    except ValueError:
        continue
    raise AssertionError("Invalid configuration accepted")
texts = ["", "تواصل مع حمد", "Email ada@example.org", "راسل خالد via email"] * 5
for model in [default, maximum]:
    with ThreadPoolExecutor(4) as pool:
        assert list(pool.map(model.detect, texts)) == model.detect_many(texts)
