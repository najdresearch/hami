from hami import Hami

for model in ("sans", "hami"):
    engine = Hami(model=model)
    for text in ("راسلني على ali@example.org", "Email ali@example.org"):
        assert any(x["text"] == "ali@example.org" for x in engine.detect(text))
        with engine.prepare(text, mode="spoof") as request:
            assert "ali@example.org" not in request.text
            assert request.restore(request.text) == text
