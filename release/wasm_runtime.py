"""Execute the bundled Hami Model offline, without filesystem or network imports."""
from hashlib import sha256
from importlib.resources import files
import json
from threading import Lock
from .large import Large

EXPECTED = "WASM_DIGEST"

class Wasm:
    def __init__(self):
        import wasmtime as w
        data=files(__package__).joinpath("hami.wasm").read_bytes()
        if sha256(data).hexdigest()!=EXPECTED:
            raise RuntimeError("Invalid Hami Model digest")
        self.lock=Lock()
        engine=w.Engine()
        module=w.Module(engine,data)
        self.store=w.Store(engine)
        imports=[]
        for item in module.imports:
            if item.module!="wasi_snapshot_preview1" or item.name not in ("fd_close","fd_seek","fd_write","random_get"):
                raise ValueError("Unexpected WebAssembly import")
            imports.append(w.Func(self.store,item.type,lambda *args:8))
        self.api=w.Instance(self.store,module,imports).exports(self.store)
        self.api["_initialize"](self.store)
        self.failed=False
        if self.detect("Badge: X-345")!=[dict(start=7,end=12,text="X-345",type="EMPLOYEE_ID")]:
            raise RuntimeError("Unexpected Hami Model output")

    def detect(self,text):
        if type(text) is not str: raise TypeError("Expected text")
        data=text.encode()
        if len(data)>1048576: raise ValueError("Message exceeds 1 MiB")
        with self.lock:
            if self.failed: raise RuntimeError("Reload Hami Model")
            s=self.store
            try:
                start=self.api["hami_input"](s,len(data))
                if data:self.api["memory"].write(s,data,start)
                n=self.api["hami_detect"](s,start,len(data),0,0)
                if n<2:raise RuntimeError("Model inference failed")
                pos=self.api["hami_output"](s)
                return Large._parse(text,json.loads(self.api["memory"].read(s,pos,pos+n)))
            except Exception:
                self.failed=True
                raise

    def batch(self,texts):
        if len(texts)>256:raise ValueError("Expected at most 256 messages")
        return [self.detect(t) for t in texts]
