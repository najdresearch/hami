"""Local text-only OpenAI API gateway. No request logging, redirects or retries."""

import argparse
import http.client
import json
import re
import secrets
import threading
import time
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

from dashboard import Stats
from guard import GuardBlock
from detector import configured_detector, request_detector
from privacy import Session, policy, require

MAX = 8 * 1024 * 1024
ROUTES = {"/v1/chat/completions": False, "/v1/responses": True}


def encode(obj):
    return json.dumps(
        obj, ensure_ascii=False, allow_nan=False, separators=(",", ":")
    ).encode()


def events(upstream):
    parts = []
    size = 0
    while True:
        line = upstream.readline(MAX + 1)
        if not line:
            break
        size += len(line)
        require(size <= MAX)
        line = line.rstrip(b"\r\n")
        if not line:
            if parts:
                yield b"\n".join(parts)
            parts = []
            size = 0
        elif line.startswith(b"data:"):
            parts.append(line[5:].lstrip(b" "))
    if parts:
        yield b"\n".join(parts)


class Handler(BaseHTTPRequestHandler):
    started = False

    def log_message(self, *args):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(60)

    def begin(self, status, kind):
        self.started = True
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True

    def fail(self, status):
        error = {
            "error": {
                "message": "Hami Gate rejected the request."
                if status < 500
                else "Hami Gate could not complete the provider response.",
                "type": "hami_gate_error",
                "code": "gateway_error",
            }
        }
        if self.started:
            self.wfile.write(b"event: error\ndata: " + encode(error) + b"\n\n")
        else:
            self.begin(status, "application/json")
            self.wfile.write(encode(error))

    def local(self):
        return (
            self.headers.get("Host")
            in {
                f"{host}:{self.server.server_port}"
                for host in ("127.0.0.1", "localhost")
            }
            and "Origin" not in self.headers
        )

    def do_GET(self):
        if self.local() and self.path == "/dashboard":
            self.begin(200, "text/html; charset=utf-8")
            self.wfile.write(self.server.stats.html())
        elif self.local() and self.path == "/health":
            self.begin(200, "application/json")
            self.wfile.write(b'{"status":"ok"}')
        else:
            self.fail(404)

    def stream(self, res, session, responses):
        require(res.headers.get_content_type() == "text/event-stream")
        for data in events(res):
            if data == b"[DONE]":
                require(not responses and not session.pending)
                wire = b"data: [DONE]\n\n"
                done = True
            else:
                obj = json.loads(data)
                wire = bytearray()
                for event in session.stream_reply(obj, responses):
                    if responses:
                        require(re.fullmatch(r"response\.[a-z_.]+", event["type"]))
                        wire.extend(b"event: " + event["type"].encode() + b"\n")
                    wire.extend(b"data: " + encode(event) + b"\n\n")
                done = responses and obj["type"] == "response.completed"
            if not self.started:
                self.begin(200, "text/event-stream; charset=utf-8")
            self.wfile.write(wire)
            self.wfile.flush()
            if done:
                return
        raise ValueError("Incomplete stream")

    def do_POST(self):
        if not self.local() or self.path not in ROUTES:
            return self.fail(404)
        if not self.server.slots.acquire(False):
            return self.fail(429)
        start = time.monotonic()
        outcome = "Rejected"
        conn = None
        session = None
        status = 400
        try:
            require(self.headers.get_content_type() == "application/json")
            require(
                not self.headers.get("Transfer-Encoding")
                and not self.headers.get("Content-Encoding")
            )
            require(len(self.headers.get_all("Content-Length", [])) == 1)
            length = int(self.headers["Content-Length"])
            require(0 < length <= 1024 * 1024)
            auth = self.headers.get("Authorization", "")
            require(re.fullmatch(r"Bearer [!-~]+", auth))
            raw = self.rfile.read(length)
            require(len(raw) == length)
            data = json.loads(raw.decode("utf-8"))
            responses = ROUTES[self.path]
            session = Session(request_detector(self.server.engine), self.server.settings)
            payload = session.prepare(data, responses)
            if self.server.grammar_model:
                require(not responses and payload["model"] == self.server.grammar_model)
                payload["grammar"] = session.reference_grammar()
                status = 502
                self.server.check_grammar(auth)
            if self.server.spoof:
                session.apply_spoof(payload, responses, data)
            body = encode(payload)
            outcome = "Failed"
            status = 502
            target = self.server.target
            client = (
                http.client.HTTPSConnection
                if target.scheme == "https"
                else http.client.HTTPConnection
            )
            conn = client(target.hostname, target.port, timeout=self.server.deadline)
            headers = {
                "Authorization": auth,
                "Content-Type": "application/json",
                "Accept": "text/event-stream"
                if payload["stream"]
                else "application/json",
            }
            conn.request("POST", target.path.rstrip("/") + self.path[3:], body, headers)
            with conn.getresponse() as res:
                if res.status != 200:
                    return self.fail(res.status if 400 <= res.status <= 599 else 502)
                if payload["stream"]:
                    self.stream(res, session, responses)
                    outcome = "Completed"
                    return
                raw = res.read(MAX + 1)
                require(len(raw) <= MAX)
                obj = json.loads(raw)
                session.reply(obj, responses, False)
                body = encode(obj)
                self.begin(200, "application/json")
                self.wfile.write(body)
                outcome = "Completed"
        except GuardBlock:
            outcome = "Guard blocks"
            self.fail(status)
        except (BrokenPipeError, ConnectionResetError):
            if not self.started:
                self.fail(502)
        except Exception:  # noqa: BLE001 - never forward detector or provider details
            self.fail(status)
        finally:
            self.server.stats.record(
                start,
                outcome,
                "Spoof" if self.server.spoof else "Mask",
                len(session.originals) if session else 0,
            )
            if session:
                session.close()
            if conn:
                conn.close()
            self.server.slots.release()


class Gateway(ThreadingHTTPServer):
    def check_grammar(self, auth):
        # Test the pinned local engine before sending the first protected prompt.
        with self.grammar_lock:
            if self.grammar_checked:
                return
            marker = secrets.token_hex(8)
            probe = {
                "model": self.grammar_model,
                "messages": [{"role": "user", "content": "Reply only with hello."}],
                "grammar": 'root ::= "' + marker + '"',
                "max_tokens": 32,
                "stream": False,
            }
            with closing(
                http.client.HTTPConnection(
                    self.target.hostname, self.target.port, timeout=self.deadline
                )
            ) as conn:
                conn.request(
                    "POST",
                    self.target.path.rstrip("/") + "/chat/completions",
                    encode(probe),
                    {"Authorization": auth, "Content-Type": "application/json"},
                )
                with conn.getresponse() as res:
                    require(res.status == 200)
                    obj = json.loads(res.read(65536))
                    require(obj["choices"][0]["message"]["content"] == marker)
            self.grammar_checked = True

    def handle_error(self, *args):
        pass


def gateway(
    port,
    upstream,
    settings,
    timeout=60,
    *,
    container=False,
    spoof=None,
    grammar_model=None,
):
    target = urlsplit(upstream)
    require(
        target.hostname
        and not (target.username or target.password or target.query or target.fragment)
    )
    require(
        target.scheme == "https"
        or (target.scheme == "http" and target.hostname == "127.0.0.1")
    )
    if grammar_model is not None:
        require(
            not spoof and target.scheme == "http" and target.hostname == "127.0.0.1"
        )
        require(re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,127}", grammar_model))
        require(not settings["models"] or grammar_model in settings["models"])
        settings = {**settings, "references": "numbered"}
    require(timeout > 0)
    engine = configured_detector()
    server = Gateway(("0.0.0.0" if container else "127.0.0.1", port), Handler)
    server.grammar_model = grammar_model
    server.grammar_lock = threading.Lock()
    server.grammar_checked = False
    server.spoof = grammar_model is None if spoof is None else spoof
    server.engine = engine
    server.stats = Stats()
    server.settings = settings
    server.target = target
    server.deadline = timeout
    server.slots = threading.BoundedSemaphore(8)
    return server


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8769)
    parser.add_argument("--upstream", required=True)
    parser.add_argument("--policy")
    parser.add_argument("--timeout", type=int, default=60)
    parser.add_argument(
        "--container",
        action="store_true",
        help="Container network only. Publish on host loopback.",
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--mask",
        action="store_false",
        dest="spoof",
        help="Use opaque references instead of default semantic spoofing",
    )
    mode.add_argument(
        "--spoof",
        action="store_true",
        help="Use reversible synthetic values for masked fields",
    )
    parser.add_argument(
        "--llama-grammar",
        metavar="MODEL",
        help="Constrain numbered references on a pinned loopback llama.cpp Chat Completions model",
    )
    parser.set_defaults(spoof=None)
    args = parser.parse_args()
    with gateway(
        args.port,
        args.upstream,
        policy(args.policy),
        args.timeout,
        container=args.container,
        spoof=args.spoof,
        grammar_model=args.llama_grammar,
    ) as server:
        print(
            f"Hami Gate listening on http://127.0.0.1:{server.server_port}/v1",
            flush=True,
        )
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
