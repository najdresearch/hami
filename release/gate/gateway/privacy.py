"""One policy and one in-memory mapping per HTTP request."""

import json
import math
import re
import secrets
from collections import Counter
from pathlib import Path

import guard
import hami
import semantic
from hami.contextual import postal
from hami.gate import gate_detect, inspect_fields
from hami.session import _attached
from hami.spoof import TYPES

TOKEN = re.compile(
    r"⟦([A-Z_0-9]+)(?::(?:[a-f0-9]{32}|[1-9][0-9]{0,5}:[A-Za-z0-9_-]{22})|_([1-9][0-9]{0,5}):[A-Za-z0-9_-]{16})⟧"
)
LIMIT = 65536


class Reject(ValueError):
    pass


def require(ok):
    if not ok:
        raise Reject()


def policy(path=None):
    source = json.loads(Path(path).read_text()) if path else {}
    require(
        type(source) is dict
        and set(source)
        <= {"actions", "models", "literals", "deny", "references", "blacklist","packs"}
    )
    actions = {
        "PASSWORD": "block",
        "SECRET": "block",
        "TOKEN": "block",
        "API_KEY": "block",
        "COOKIE": "block",
        "PIN": "block",
    }
    rules = json.loads((Path(hami.__file__).parent / "gate-rules.json").read_text())
    known = (
        TYPES
        | {rule[0] for rule in rules}
        | {"CUSTOM", "PERSON", "ORG", "OCCUPATION", "ADDRESS"}
    )
    references = source.get("references", "compact")
    require(references in ("compact", "legacy", "numbered"))
    changes = source.get("actions", {})
    require(type(changes) is dict)
    for key, action in changes.items():
        require(key in known and action in ("mask", "redact", "block"))
        actions[key] = action
    for key in ("models", "literals", "deny", "blacklist"):
        values = source.get(key, [])
        require(
            type(values) is list and all(type(v) is str and v.strip() for v in values)
        )
    require("models" not in source or source["models"])
    packs=source.get("packs",{})
    require(type(packs) is dict and set(packs)<= {"secrets","custom","confidential","profanity"})
    hami.Packs(**packs)
    return {
        "packs": packs,
        "blacklist": source.get("blacklist", []),
        "actions": actions,
        "references": references,
        "models": source.get("models", []),
        "deny": source.get("deny", []),
        "literals": source.get("literals", []),
    }


def spoof(session, messages, source):
    return semantic.generate(session, messages, source, TOKEN)


class SpoofStream:
    """Emit stable text only. Keep alias prefixes and up to two boundary characters."""

    def __init__(self, mapping):
        self.fold = isinstance(mapping, semantic.SemanticMap)
        self.mapping = mapping.variants if self.fold else mapping
        self.root = {}
        self.left = self.pending = ""
        self.closed = False
        for alias in self.mapping:
            require(bool(alias))
            node = self.root
            for ch in alias:
                node = node.setdefault(ch, {})
            node[None] = alias

    def feed(self, chunk, *, final=False):
        require(not self.closed and isinstance(chunk, str))
        text = self.left + self.pending + chunk
        i = len(self.left)
        n = len(text)
        out = []
        while i < n:
            node, j, alias = self.root, i, None
            while j < n:
                key = text[j].casefold() if self.fold else text[j]
                if key not in node:
                    break
                node = node[key]
                j += 1
                if None in node:
                    alias = node[None]
            # Another chunk could complete a longer alias at this position.
            if not final and j == n and len(node) > int(None in node):
                break
            if alias is None:
                out.append(text[i])
                i += 1
                continue
            end = i + len(alias)
            if not final and (end == n or (end == n - 1 and text[end] in ".-+")):
                break
            attached = _attached(text, i - 1, -1) or _attached(text, end, 1)
            out.append(text[i:end] if attached else self.mapping[alias])
            i = end
        self.left = text[max(0, i - 2) : i]
        self.pending = text[i:]
        self.closed = final
        return "".join(out)

    def finish(self):
        return self.feed("", final=True)


def restored_spoofs(text, mapping):
    if isinstance(mapping, semantic.SemanticMap):
        return SpoofStream(mapping).feed(text, final=True)
    if not mapping:
        return text
    pattern = re.compile(
        "|".join(re.escape(x) for x in sorted(mapping, key=len, reverse=True))
    )

    def replace(m):
        if _attached(text, m.start() - 1, -1) or _attached(text, m.end(), 1):
            return m[0]
        return mapping[m[0]]

    return pattern.sub(replace, text)


class Session:
    def __init__(self, engine, settings, large=None):
        self.large = large
        self.engine = engine
        self.policy = settings
        self.packs=hami.Packs(**settings["packs"]) if settings.get("packs") else None
        self.tokens = {}
        self.counts = Counter()
        self.originals = guard.Vault()
        self.pending = {}
        self.fakes = None
        self.extra_events = 0
        self.remaining = LIMIT

    def close(self):
        self.counts.clear()
        self.tokens.clear()
        self.originals.clear()
        self.pending.clear()
        if self.fakes is not None:
            self.fakes.clear()

    def mask(self, text, private=False):
        require(type(text) is str and "⟦" not in text and "⟧" not in text)
        self.remaining -= len(text)
        require(self.remaining >= 0)
        guard.check([text], {"deny": self.policy.get("deny", [])}, {}, deny_only=True)
        if not text.strip():
            return text
        if self.packs and self.packs.detect(text):
            raise Reject()
        hits = gate_detect(self.engine, text)
        hits.extend(postal(text))
        if self.large:
            hits.extend(self.large.detect(text))
        # Merged PII can hide a more restrictive field label.
        if any(h["type"] == "PII" for h in hits):
            hits.extend(
                {"start": a, "end": b, "type": k}
                for a, b, k in inspect_fields(text)
                if self.policy["actions"].get(k) in ("block", "redact")
            )
        for literal in self.policy["literals"]:
            for m in re.finditer(re.escape(literal), text, re.IGNORECASE):
                hits.append({"start": m.start(), "end": m.end(), "type": "CUSTOM"})
        # Stricter actions win across overlapping dictionary and detector matches.
        spans = []
        for hit in sorted(hits, key=lambda h: h["start"]):
            a, b, kind = hit["start"], hit["end"], hit["type"]
            action = self.policy["actions"].get(kind, "mask")
            require(action != "block" and 0 <= a < b <= len(text))
            redact = private or action == "redact"
            if spans and a < spans[-1][1]:
                a0, b0, prior, hidden = spans.pop()
                a, b, kind, redact = (
                    a0,
                    max(b, b0),
                    prior if prior == kind else "PII",
                    redact or hidden,
                )
            spans.append((a, b, kind, redact))
        parts = []
        check = []
        pos = 0
        for a, b, kind, redact in spans:
            value = text[a:b]
            alias = "[REDACTED]"
            if not redact:
                key = self.originals.index(kind, value)
                if key not in self.tokens:
                    self.counts[kind] += 1
                    style = self.policy.get("references", "compact")
                    number = self.counts[kind]
                    require(number <= 999999)
                    if style == "numbered":
                        # Independent tags prevent a changed index from selecting a sibling.
                        ref = f"{kind}_{number}:{secrets.token_urlsafe(12)}"
                    elif style == "compact":
                        ref = f"{kind}:{number}:{secrets.token_urlsafe(16)}"
                    else:
                        require(style == "legacy")
                        ref = f"{kind}:{secrets.token_hex(16)}"
                    self.tokens[key] = f"⟦{ref}⟧"
                    self.originals.seal(self.tokens[key], value)
                alias = self.tokens[key]
            parts.extend([text[pos:a], alias])
            check.extend([text[pos:a], "[PII]"])
            pos = b
        draft = "".join(check) + text[pos:]
        require(not gate_detect(self.engine, draft))
        if self.large:
            require(not self.large.detect(draft))
        return "".join(parts) + text[pos:]

    def reference_grammar(self):
        """GBNF for free text with only this request's exact reserved references."""
        require(self.fakes is None and len(self.originals) <= 256)
        alternatives = ["[^⟦⟧]"]
        for alias in self.originals:
            require(TOKEN.fullmatch(alias) and len(alias) <= 96)
            alternatives.append(json.dumps(alias, ensure_ascii=False))
        return "root ::= (" + " | ".join(alternatives) + ")*"

    def apply_spoof(self, payload, responses, original):
        field = "input" if responses else "messages"
        items = payload[field]
        messages = (
            [{"role": "user", "content": items}] if isinstance(items, str) else items
        )
        source = original[field]
        texts = [original.get("instructions", "")]
        if isinstance(source, str):
            texts.append(source)
        else:
            for item in source:
                content = item["content"]
                texts.append(
                    content
                    if isinstance(content, str)
                    else "".join(part["text"] for part in content)
                )
        # Reject ambiguous aliases before anything can leave the process.
        expected = [
            TOKEN.sub(lambda m: self.originals[m[0]], msg["content"])
            for msg in messages
        ]
        self.fakes = spoof(self, messages, "\n\n".join(texts))
        for msg, clear in zip(messages, expected, strict=True):
            require(restored_spoofs(msg["content"], self.fakes) == clear)
        if isinstance(items, str):
            payload[field] = messages[0]["content"]

    def restore(self, text, key=None):
        require(type(text) is str)
        if self.fakes is not None:
            if key is None:
                return restored_spoofs(text, self.fakes)
            if key not in self.pending:
                require(len(self.pending) < 128)
                self.pending[key] = SpoofStream(self.fakes)
            return self.pending[key].feed(text)
        if key is not None:
            text = self.pending.pop(key, "") + text
            if text.rfind("⟦") > text.rfind("⟧"):
                start = text.rfind("⟦")
                require(len(text) - start <= 96)
                self.pending[key] = text[start:]
                text = text[:start]
        plain = TOKEN.sub("", text)
        require("⟦" not in plain and "⟧" not in plain)

        def resolve(match):
            require(match[0] in self.originals)
            return self.originals[match[0]]

        return TOKEN.sub(resolve, text)

    def message(self, m, responses):
        require(type(m) is dict and set(m) <= {"role", "content", "type"})
        require("type" not in m or (responses and m["type"] == "message"))
        role = m.get("role")
        require(role in ("user", "assistant", "system", "developer"))
        content = m.get("content")
        if type(content) is list:
            require(
                content
                and all(
                    type(p) is dict
                    and set(p) == {"type", "text"}
                    and p["type"] == ("input_text" if responses else "text")
                    and type(p["text"]) is str
                    for p in content
                )
            )
            content = "".join(p["text"] for p in content)
        return {
            "role": role,
            "content": self.mask(content, role in ("system", "developer")),
        }

    def prepare(self, data, responses):
        require(type(data) is dict)
        model = data.get("model")
        require(
            type(model) is str
            and re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,127}", model)
        )
        require(not self.policy["models"] or model in self.policy["models"])
        stream = data.get("stream", False)
        require(type(stream) is bool and data.get("store", False) is False)
        out = {"model": model, "stream": stream, "store": False}
        numeric = {"temperature", "top_p"} | (
            {"max_output_tokens"}
            if responses
            else {
                "max_tokens",
                "max_completion_tokens",
                "frequency_penalty",
                "presence_penalty",
                "seed",
                "n",
            }
        )
        allowed = (
            {"model", "stream", "store"}
            | numeric
            | (
                {"input", "instructions"}
                if responses
                else {"messages", "stream_options"}
            )
        )
        require(set(data) <= allowed)
        for field in numeric & data.keys():
            v = data[field]
            require(type(v) in (int, float) and math.isfinite(v))
            out[field] = v
        if "stream_options" in data:
            opts = data["stream_options"]
            require(
                stream
                and type(opts) is dict
                and set(opts) == {"include_usage"}
                and type(opts["include_usage"]) is bool
            )
            out["stream_options"] = opts
        if "instructions" in data:
            out["instructions"] = self.mask(data["instructions"], True)
        field = "input" if responses else "messages"
        items = data.get(field)
        if responses and type(items) is str:
            out[field] = self.mask(items)
        else:
            require(type(items) is list and 0 < len(items) <= 128)
            out[field] = [self.message(item, responses) for item in items]
        texts = [out.get("instructions", "")]
        texts.extend(
            [out[field]]
            if isinstance(out[field], str)
            else [m["content"] for m in out[field]]
        )
        guard.check(
            [TOKEN.sub("[MASK]", t) for t in texts], self.policy, self.originals
        )
        return out

    def output(self, item, *, added=False):
        for part in item.get("content", []):
            if part.get("type") == "output_text":
                if added and part["text"] == "":
                    continue
                part["text"] = self.restore(part["text"])

    def stream_reply(self, obj, responses):
        require(type(obj) is dict and not obj.get("error"))
        if responses and self.fakes is not None and "sequence_number" in obj:
            require(type(obj["sequence_number"]) is int)
            obj["sequence_number"] += self.extra_events
        # A Responses client consumes text deltas separately from the final snapshot.
        if (
            self.fakes is not None
            and responses
            and obj.get("type") == "response.output_text.done"
        ):
            key = (obj["output_index"], obj["content_index"])
            decoder = self.pending.pop(key, None)
            if decoder:
                tail = decoder.finish()
                if tail:
                    yield {
                        **{
                            k: obj[k]
                            for k in (
                                "item_id",
                                "output_index",
                                "content_index",
                                "sequence_number",
                            )
                            if k in obj
                        },
                        "type": "response.output_text.delta",
                        "delta": tail,
                    }
                    if "sequence_number" in obj:
                        obj["sequence_number"] += 1
                        self.extra_events += 1
        self.reply(obj, responses, True)
        yield obj

    def reply(self, obj, responses, stream):
        require(type(obj) is dict and not obj.get("error"))
        if not responses:
            for choice in obj["choices"]:
                msg = choice["delta" if stream else "message"]
                idx = choice.get("index", 0)
                if msg.get("content") is not None:
                    msg["content"] = self.restore(
                        msg["content"], idx if stream else None
                    )
                if choice.get("finish_reason") is not None:
                    if self.fakes is not None and stream and idx in self.pending:
                        tail = self.pending.pop(idx).finish()
                        if tail:
                            msg["content"] = (msg.get("content") or "") + tail
                    require(idx not in self.pending)
            return
        if not stream:
            for item in obj["output"]:
                self.output(item)
            return
        kind = obj["type"]
        require(kind not in ("error", "response.failed", "response.incomplete"))
        if kind.startswith("response.output_text."):
            key = (obj["output_index"], obj["content_index"])
            if kind == "response.output_text.delta":
                obj["delta"] = self.restore(obj["delta"], key)
            elif kind == "response.output_text.done":
                require(key not in self.pending)
                obj["text"] = self.restore(obj["text"])
        elif kind in ("response.output_item.done", "response.output_item.added"):
            self.output(obj["item"], added=kind.endswith(".added"))
        elif kind in ("response.content_part.done", "response.content_part.added"):
            self.output({"content": [obj["part"]]}, added=kind.endswith(".added"))
        elif kind == "response.completed":
            require(not self.pending)
            for item in obj["response"]["output"]:
                self.output(item)
