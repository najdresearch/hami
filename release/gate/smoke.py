"""Read on stdin inside the Gate image with --network none."""

import http.client, json, threading, sys, subprocess, re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

seen = []


class Echo(BaseHTTPRequestHandler):
    def do_POST(self):
        item = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        seen.append(item)
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(
            json.dumps(
                dict(
                    id="chat_test",
                    object="chat.completion",
                    model="test",
                    choices=[
                        dict(
                            index=0,
                            finish_reason="stop",
                            message=dict(
                                role="assistant", content=item["messages"][0]["content"]
                            ),
                        )
                    ],
                )
            ).encode()
        )


with ThreadingHTTPServer(("127.0.0.1", 0), Echo) as upstream:
    threading.Thread(target=upstream.serve_forever, daemon=True).start()
    with subprocess.Popen(
        [
            sys.executable,
            "-B",
            "gateway",
            "--port",
            "0",
            "--upstream",
            f"http://127.0.0.1:{upstream.server_port}/v1",
        ],
        stdout=subprocess.PIPE,
        text=True,
    ) as gate:
        try:
            port = int(re.search(r"127.0.0.1:(\d+)", gate.stdout.readline())[1])
            c = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
            c.request("GET", "/health")
            res = c.getresponse()
            assert res.status == 200
            res.read()
            email = "sample@example.org"
            c.request(
                "POST",
                "/v1/chat/completions",
                json.dumps(
                    dict(model="test", messages=[dict(role="user", content=email)])
                ),
                {"Authorization": "Bearer dummy", "Content-Type": "application/json"},
            )
            res = c.getresponse()
            assert res.status == 200, res.status
            assert json.load(res)["choices"][0]["message"]["content"] == email
            assert len(seen) == 1 and email not in json.dumps(seen)
            print("Isolated container health, spoof and restore passed")
        finally:
            gate.terminate()
