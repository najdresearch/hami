"""Run with the installed wheel via python -B test_modes.py, or pipe into Docker."""

import io
import json
import os
import sys
import unittest
from email.message import Message
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, "gateway")
import detector
import live
import server
from hami import Hami
from privacy import policy


def output(text):
    return {"output": [{"content": [{"type": "output_text", "text": text}]}]}


def streamed(text, responses):
    if responses:
        position = {"output_index": 0, "content_index": 0}
        for char in text:
            yield dict(type="response.output_text.delta", delta=char, **position)
        yield dict(type="response.output_text.done", text=text, **position)
        yield dict(type="response.completed", response=output(text))
    else:
        for char in text:
            yield {"choices": [{"index": 0, "delta": {"content": char}}]}
        yield {"choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}]}


class Echo:
    """Simulate the provider at the HTTP connection boundary without sockets."""

    def request(self, method, path, body, headers):
        self.path = path
        self.payload = json.loads(body)
        responses = path.endswith("/responses")
        text = (
            self.payload["input"]
            if responses
            else self.payload["messages"][0]["content"]
        )
        if self.payload["stream"]:
            raw = b"".join(
                b"data: " + server.encode(event) + b"\n\n"
                for event in streamed(text, responses)
            )
            if not responses:
                raw += b"data: [DONE]\n\n"
            kind = "text/event-stream"
        else:
            obj = (
                output(text)
                if responses
                else {"choices": [{"message": {"content": text}}]}
            )
            raw, kind = server.encode(obj), "application/json"
        self.response = io.BytesIO(raw)
        self.response.status = 200
        self.response.headers = Message()
        self.response.headers["Content-Type"] = kind

    def getresponse(self):
        return self.response

    def close(self):
        pass


def start(**options):
    with (
        patch.dict(os.environ, options, clear=True),
        patch.object(server, "Gateway", return_value=SimpleNamespace(server_port=8769)),
    ):
        return server.gateway(8769, "https://provider.invalid/v1", policy())


class GateModes(unittest.TestCase):
    def check_echo(self, gate, text, private, responses, stream):
        field = (
            {"input": text}
            if responses
            else {"messages": [{"role": "user", "content": text}]}
        )
        raw = server.encode({"model": "provider-model", "stream": stream, **field})
        handler = object.__new__(server.Handler)
        handler.server = gate
        handler.path = "/v1/responses" if responses else "/v1/chat/completions"
        handler.headers = Message()
        handler.headers["Host"] = "127.0.0.1:8769"
        handler.headers["Content-Length"] = str(len(raw))
        handler.headers["Content-Type"] = "application/json"
        handler.headers["Authorization"] = "Bearer dummy"
        handler.rfile, handler.wfile = io.BytesIO(raw), io.BytesIO()
        upstream = Echo()
        with (
            patch.object(server.http.client, "HTTPSConnection", return_value=upstream),
            patch.object(handler, "begin") as begin,
        ):
            handler.do_POST()
        self.assertEqual(begin.call_args.args[0], 200)
        self.assertEqual(upstream.path, handler.path)
        self.assertEqual(upstream.payload["model"], "provider-model")
        self.assertIs(upstream.payload["store"], False)
        sent = json.dumps(upstream.payload, ensure_ascii=False)
        for value in private:
            self.assertNotIn(value, sent)
        self.assertNotIn("⟦", sent)
        handler.wfile.seek(0)
        if stream:
            frames = list(server.events(handler.wfile))
            if responses:
                events = [json.loads(frame) for frame in frames]
                result = "".join(
                    e["delta"]
                    for e in events
                    if e["type"] == "response.output_text.delta"
                )
                self.assertEqual(events[-2]["text"], text)
                self.assertEqual(events[-1]["response"], output(text))
            else:
                self.assertEqual(frames.pop(), b"[DONE]")
                result = "".join(
                    json.loads(f)["choices"][0]["delta"].get("content", "")
                    for f in frames
                )
        else:
            reply = json.load(handler.wfile)
            result = (
                reply["output"][0]["content"][0]["text"]
                if responses
                else reply["choices"][0]["message"]["content"]
            )
        self.assertEqual(result, text)

    def test_sdk_modes(self):
        for mode in ("balanced", "maximum_protection"):
            with (
                self.subTest(mode=mode),
                patch.object(detector, "Hami", wraps=Hami) as init,
            ):
                options = {} if mode == "balanced" else {"HAMI_MODE": mode}
                gate = start(**options)
                init.assert_called_once_with(model="hami", mode=mode)
                self.assertEqual(gate.engine.mode, mode)
                first = detector.request_detector(gate.engine)
                self.assertEqual(first.mode, mode)
                if mode == "maximum_protection":
                    self.check_echo(gate, "تواصل مع حمد", ["حمد"], False, True)
                second = detector.request_detector(gate.engine)
                self.assertIsNot(first._spoofer.mapping, second._spoofer.mapping)
                self.assertNotEqual(first._spoofer.secret, second._spoofer.secret)
                with patch.object(
                    gate.engine, "detect", wraps=gate.engine.detect
                ) as calls:
                    for text, private in [
                        ("Badge: X-345", ["X-345"]),
                        (
                            "تواصل مع مازن العتيبي على sample@example.org",
                            ["مازن", "العتيبي", "sample@example.org"],
                        ),
                        (
                            "My name is Alex Cooper. Contact me: sample@example.org",
                            ["Alex", "Cooper", "sample@example.org"],
                        ),
                    ]:
                        for responses in (False, True):
                            for stream in (False, True):
                                with self.subTest(
                                    text=text, responses=responses, stream=stream
                                ):
                                    calls.reset_mock()
                                    self.check_echo(
                                        gate, text, private, responses, stream
                                    )
                                    calls.assert_any_call(text)
                self.assertFalse(gate.engine._spoofer.mapping)
                init.assert_called_once_with(model="hami", mode=mode)

    def test_live_adapter_respects_detector_mode(self):
        # The playground mode selects spoofing, independently of the detector mode.
        text = "Badge: X-345"
        provider = SimpleNamespace(
            model="test", stream=lambda msgs, usage: iter(msgs[-1]["content"])
        )
        with (
            patch.dict(os.environ, {"HAMI_MODE": "maximum_protection"}, clear=True),
            patch.object(detector, "Hami", wraps=Hami) as init,
        ):
            parts = list(live.run(provider, policy(), len, True, "spoof", [], text))
            init.assert_called_once_with(model="hami", mode="maximum_protection")
            self.assertNotIn("X-345", parts[0]["received"])
            self.assertEqual("".join(x.get("restored", "") for x in parts), text)

    def test_explicit_sans(self):
        with patch.object(detector, "Hami", wraps=Hami) as init:
            gate = start(HAMI_DETECTOR="sans")
            init.assert_called_once_with(model="sans", contextual=True)
            self.check_echo(
                gate, "sample@example.org", ["sample@example.org"], False, True
            )

    def test_reject_unsupported_configuration_before_listening(self):
        for settings in [
            {"HAMI_MODE": "off"},
            {"HAMI_DETECTOR": "missing"},
            {"HAMI_MODE": "maximum_protection", "HAMI_DETECTOR": "sans"},
        ]:
            with self.subTest(settings=settings), self.assertRaises(ValueError):
                start(**settings)


if __name__ == "__main__":
    unittest.main(verbosity=2)
