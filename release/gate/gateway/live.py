"""Server-configured model adapters for the local playground."""

import http.client
import json
import os
import re
import time
from dataclasses import dataclass, field
from urllib.parse import urlsplit

from detector import configured_detector, request_detector
from privacy import TOKEN, Session, SpoofStream, require, spoof
from server import encode, events


@dataclass
class Provider:
    name: str
    url: str
    model: str
    key: str = field(default="", repr=False)

    def __post_init__(self):
        u = urlsplit(self.url)
        require(u.hostname and not (u.username or u.password or u.query or u.fragment))
        require(
            u.scheme == "https" or (u.scheme == "http" and u.hostname == "127.0.0.1")
        )
        if self.name == "ollama":
            require(u.hostname == "127.0.0.1")
        if u.hostname != "127.0.0.1":
            require(self.key)
        require(re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,127}", self.model))

    def stream(self, messages, usage, *, benchmark=False, grammar=None):
        target = urlsplit(self.url)
        native = self.name == "ollama"
        conn = (
            http.client.HTTPSConnection
            if target.scheme == "https"
            else http.client.HTTPConnection
        )(target.hostname, target.port, timeout=120)
        body = {"model": self.model, "messages": messages, "stream": True}
        if grammar is not None:
            require(not native and target.hostname == "127.0.0.1")
            body["grammar"] = grammar
        headers = {"Content-Type": "application/json"}
        if native:
            body.update(options={"temperature": 0, "num_predict": 512})
        else:
            body.update(stream_options={"include_usage": True})
            if self.key:
                headers["Authorization"] = "Bearer " + self.key
        if benchmark:
            if native:
                body["options"].update(num_predict=128, seed=42)
            else:
                body.update(temperature=0, max_tokens=128, seed=42)
        path = target.path.rstrip("/") + (
            "/api/chat" if native else "/chat/completions"
        )
        try:
            conn.request("POST", path, encode(body), headers)
            with conn.getresponse() as response:
                if response.status != 200:
                    raise ProviderFailure(f"Provider returned HTTP {response.status}")
                lines = (
                    iter(lambda: response.readline(1048577), b"")
                    if native
                    else events(response)
                )
                for line in lines:
                    if line == b"[DONE]":
                        return
                    require(len(line) <= 1048576)
                    obj = json.loads(line)
                    require(not obj.get("error"))
                    if native:
                        yield obj.get("message", {}).get("content", "")
                        if obj.get("done"):
                            usage.update(
                                prompt=obj.get("prompt_eval_count"),
                                completion=obj.get("eval_count"),
                            )
                            return
                    else:
                        if obj.get("usage"):
                            usage.update(
                                prompt=obj["usage"].get("prompt_tokens"),
                                completion=obj["usage"].get("completion_tokens"),
                            )
                        for choice in obj.get("choices", []):
                            require(choice.get("index", 0) == 0)
                            yield choice["delta"].get("content") or ""
            raise ProviderFailure("Incomplete provider stream")
        finally:
            conn.close()


class ProviderFailure(Exception):
    pass


def configure(parser):
    parser.add_argument("--ollama-url", default="http://127.0.0.1:11434")
    parser.add_argument("--ollama-model", default="qwen2.5:0.5b")
    parser.add_argument("--compatible-url")
    parser.add_argument("--model")
    parser.add_argument(
        "--tokenizer", help="Local tokenizer.json for content token counts"
    )


def providers(args):
    result = {"ollama": Provider("ollama", args.ollama_url, args.ollama_model)}
    if args.compatible_url:
        require(args.model)
        result["compatible"] = Provider(
            "compatible",
            args.compatible_url,
            args.model,
            os.environ.get("HAMI_PLAYGROUND_KEY", ""),
        )
    return result


def counter(path):
    if not path:
        return lambda s: (len(s.encode()) + 3) // 4
    from tokenizers import Tokenizer

    tokenizer = Tokenizer.from_file(path)
    tokenizer.no_truncation()
    tokenizer.no_padding()
    return lambda s: len(tokenizer.encode(s, add_special_tokens=False).ids)


def run(provider, settings, count, estimated, mode, history, prompt, *, large=None):
    require(
        mode in ("mask", "spoof")
        and type(history) is list
        and len(history) <= 20
        and len(history) % 2 == 0
    )
    require(all(type(t) is str and len(t) <= 16000 for t in history))
    source = [*history, prompt]
    original = [
        {"role": "assistant" if i % 2 else "user", "content": t}
        for i, t in enumerate(source)
    ]
    start = time.monotonic()

    def elapsed():
        return round(1000 * (time.monotonic() - start))

    mapping = None
    session = Session(request_detector(configured_detector()), settings, large)
    try:
        payload = session.prepare(
            {"model": provider.model, "messages": original}, False
        )
        messages = payload["messages"]
        mapping = (
            session.originals
            if mode == "mask"
            else spoof(session, messages, "\n\n".join(source))
        )
        # Fail closed on a repeated known value that lost its detection context.
        visible = "\n".join(TOKEN.sub("", m["content"]) for m in messages)
        require(not any(len(v) >= 4 and v in visible for v in mapping.values()))
        before = sum(map(count, source))
        after = sum(count(m["content"]) for m in messages)
        yield {
            "received": messages[-1]["content"],
            "context": messages,
            "before": before,
            "after": after,
            "estimated": estimated,
            "aliases": len(mapping),
            "gate": elapsed(),
        }
        usage = {}
        decoder = SpoofStream(mapping) if mode == "spoof" else None
        raw = restored = ""
        first = None
        for chunk in provider.stream(messages, usage):
            if not chunk:
                continue
            if first is None:
                first = elapsed()
            raw += chunk
            require(len(raw) <= 32000)
            delta = decoder.feed(chunk) if decoder else session.restore(chunk, 0)
            restored += delta
            yield {"raw": chunk, "restored": delta}
        require(not session.pending and raw)
        if decoder:
            tail = decoder.finish()
            restored += tail
            if tail:
                yield {"raw": "", "restored": tail}
        # Score only literal references, never infer that omitted information was required.
        returned = [alias for alias in mapping if alias in raw]
        correct = sum(
            raw.count(alias) == restored.count(value) and alias not in restored
            for alias, value in mapping.items()
            if alias in raw
        )
        yield {
            "done": True,
            "latency": elapsed(),
            "first": first,
            "usage": usage,
            "returned": len(returned),
            "correct": correct,
        }
    finally:
        if mapping is not None and mode == "spoof":
            mapping.clear()
        session.close()
