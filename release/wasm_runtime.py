# SPDX-License-Identifier: Apache-2.0
"""Offline, per-instance WebAssembly detectors and neural classifiers."""
from hashlib import sha256
from importlib.resources import files
import json
import struct
from threading import Lock
from .large import Large
from .hami_core import make_detector

EXPECTED = {'hami.wasm': '9de32a3f7235ca108ce4d5c857803af25dce12a6323e1887c29415e2b2cfa5b0', 'model/ar.bin': '71e30656fec2f90a9048e69e4c6aa9ebd6b83442e2e9583a2ffca1c1a4907357', 'model/multi.bin': '9a5c08bb600ace2da5580c00586eea39cfd1d328e5c6c34291f82ee7cee79d51', 'model/network.wasm': '76e83f4977ef56797e76bb3f9926a6772bf04cb9d943331fad1672e9bc8afab9', 'model/rc1.wasm': 'c0a5c362c34f8f30f3f52aef51c6d3aa6bd09960ceb9b6e42a3cfaa801f95330'}


def asset(path):
    data = files(__package__).joinpath(*path.split("/")).read_bytes()
    if sha256(data).hexdigest() != EXPECTED[path]:
        raise RuntimeError("Invalid Hami Model digest")
    return data


def reactor(store, module):
    import wasmtime as w
    imports = []
    for item in module.imports:
        if item.module != "wasi_snapshot_preview1" or item.name not in (
            "fd_close", "fd_seek", "fd_write", "random_get"
        ):
            raise ValueError("Unexpected WebAssembly import")
        imports.append(w.Func(store, item.type, lambda *args: 8))
    api = w.Instance(store, module, imports).exports(store)
    api["_initialize"](store)

    def infer(text):
        data = text.encode()
        start = api["hami_input"](store, len(data))
        memory = api["memory"]
        if data:
            memory.write(store, data, start)
        n = api["hami_detect"](store, start, len(data), 0, 0)
        if n < 2:
            raise RuntimeError("Model inference failed")
        pos = api["hami_output"](store)
        if pos + n > memory.data_len(store):
            raise RuntimeError("Invalid detector response")
        return memory.read(store, pos, pos+n).decode()

    return infer


def classifier(store, module, weights, channels):
    import wasmtime as w
    api = w.Instance(store, module, []).exports(store)
    memory = api["memory"]
    memory.write(store, weights, api["weights"](store))
    start, end = api["input"](store), api["output"](store)
    output = struct.Struct("<%df" % (64 * channels))

    def run(raw):
        data = struct.pack("<320I", *json.loads(raw))
        memory.write(store, data, start)
        try:
            if api["run"](store, channels) != 0:
                raise RuntimeError("Model classifier failed")
            return json.dumps(output.unpack(memory.read(store, end, end + output.size)), allow_nan=False)
        finally:
            memory.write(store, bytes(len(data)), start)
            memory.write(store, bytes(output.size), end)

    return run


class Wasm:
    def __init__(self, mode="balanced"):
        import wasmtime as w
        self.lock = Lock()
        self.failed = False
        engine = w.Engine()
        self.store = s = w.Store(engine)
        network = w.Module(engine, asset("model/network.wasm"))
        self.detector = make_detector(
            reactor(s, w.Module(engine, asset("hami.wasm"))),
            reactor(s, w.Module(engine, asset("model/rc1.wasm"))),
            classifier(s, network, asset("model/multi.bin"), 6),
            classifier(s, network, asset("model/ar.bin"), 1),
            mode == "maximum_protection",
        )
        if self.detect("Badge: X-345") != [dict(start=7, end=12, text="X-345", type="EMPLOYEE_ID")]:
            raise RuntimeError("Unexpected Hami Model output")

    def detect(self, text):
        if type(text) is not str:
            raise TypeError("Expected text")
        if len(text.encode()) > 1048576:
            raise ValueError("Message exceeds 1 MiB")
        with self.lock:
            if self.failed:
                raise RuntimeError("Reload Hami Model")
            try:
                return Large._parse(text, json.loads(self.detector.detect_json(text)))
            except Exception:
                self.failed = True
                raise

    def batch(self, texts):
        if len(texts) > 256:
            raise ValueError("Expected at most 256 messages")
        return [self.detect(t) for t in texts]
