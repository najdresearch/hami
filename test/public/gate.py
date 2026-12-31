"""Run inside the pulled image with only loopback networking."""
import http.client
import json
import re
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

fixtures = json.loads(Path("/tests/fixtures.json").read_text(encoding="utf-8"))
seen = []


class Echo(BaseHTTPRequestHandler):
    def do_POST(self):
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        text = data["messages"][0]["content"]
        seen.append(text)
        self.send_response(200)
        if data["stream"]:
            self.send_header("Content-Type", "text/event-stream")
            self.end_headers()
            for start in range(0, len(text), 7):
                delta = {"content": text[start:start + 7]}
                event = {"id": "chat_test", "object": "chat.completion.chunk",
                         "model": "test", "choices": [{"index": 0, "delta": delta,
                                                      "finish_reason": None}]}
                self.wfile.write(("data: " + json.dumps(event) + "\n\n").encode())
            end = {"id": "chat_test", "object": "chat.completion.chunk", "model": "test",
                   "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}]}
            self.wfile.write(("data: " + json.dumps(end) + "\n\ndata: [DONE]\n\n").encode())
        else:
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            data = {"id": "chat_test", "object": "chat.completion", "model": "test",
                    "choices": [{"index": 0, "finish_reason": "stop",
                                 "message": {"role": "assistant", "content": text}}]}
            self.wfile.write(json.dumps(data).encode())


with ThreadingHTTPServer(("127.0.0.1", 0), Echo) as upstream:
    threading.Thread(target=upstream.serve_forever, daemon=True).start()
    with subprocess.Popen(
        [sys.executable, "-B", "gateway", "--port", "0", "--upstream",
         f"http://127.0.0.1:{upstream.server_port}/v1"],
        stdout=subprocess.PIPE, text=True,
    ) as gate:
        try:
            port = int(re.search(r"127.0.0.1:(\d+)", gate.stdout.readline())[1])
            connection = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
            connection.request("GET", "/health")
            response = connection.getresponse()
            assert response.status == 200
            response.read()
            for item in fixtures:
                text, expected = item["text"], item["expected"]
                for streaming in (False, True):
                    seen.clear()
                    connection.request("POST", "/v1/chat/completions", json.dumps({
                        "model": "test", "messages": [{"role": "user", "content": text}],
                        "stream": streaming,
                    }), {"Authorization": "Bearer test", "Content-Type": "application/json"})
                    response = connection.getresponse()
                    assert response.status == 200, (item["id"], streaming, response.status)
                    if streaming:
                        events = [line[6:] for line in response.read().decode().splitlines()
                                  if line.startswith("data: ")]
                        assert events[-1] == "[DONE]"
                        restored = "".join(
                            choice["delta"].get("content", "")
                            for event in events[:-1]
                            for choice in json.loads(event)["choices"]
                        )
                    else:
                        restored = json.load(response)["choices"][0]["message"]["content"]
                    assert len(seen) == 1
                    if expected:
                        assert all(value not in seen[0] for value in expected.values()), item["id"]
                        assert "[EMAIL" not in seen[0]
                    else:
                        assert seen[0] == text, item["id"]
                    assert restored == text, (item["id"], streaming, restored)
                print(item["id"], "Gate forwarding and restoration passed, JSON and SSE")
        finally:
            gate.terminate()
