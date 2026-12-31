"""Assemble both SDKs from the verified public Python base and npm runtime."""
import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
out = Path(sys.argv[1]).resolve()
base = out / "najd_hami-1.0.post1231-py3-none-any.whl"
sdk = root / "node_modules/@najdresearch/hami"
wasm = sdk / "hami.wasm"
digest = hashlib.sha256(wasm.read_bytes()).hexdigest()
if digest != "9de32a3f7235ca108ce4d5c857803af25dce12a6323e1887c29415e2b2cfa5b0":
    raise ValueError("Unrecognized model")
if hashlib.sha256(base.read_bytes()).hexdigest() != "b3da89ebe064faebaf4408d0871e4c85bd43b7a1631d52553275f3ec34de21e0":
    raise ValueError("Unrecognized Python base")

subprocess.run([sys.executable, "-m", "wheel", "unpack", str(base), "-d", str(out)],check=True)
folder = out / "najd_hami-1.0.post1231"
py = folder / "hami"
info = folder / "najd_hami-1.1.0.dist-info"
(folder / "najd_hami-1.0.post1231.dist-info").rename(info)
readme = (root / "release/README.md").read_text()
meta = (info/"METADATA").read_text().split("\n\n", 1)[0]
meta = meta.replace("Version: 1.0.post1231","Version: 1.1.0").replace("with Hami Sans","with Hami Model and Hami Sans")
(info/"METADATA").write_text(meta + "\nRequires-Dist: wasmtime>=51,<52\nProject-URL: Documentation, https://docs.najdresearch.com/hami/\nProject-URL: Source, https://github.com/najdresearch/hami\n\n" + readme)
entry = (py/"__init__.py").read_text()
old = '        if model != "sans":\n            raise ValueError("This distribution supports Hami Sans only")'
if entry.count(old) != 1:
    raise ValueError("Unexpected selector")
(py/"__init__.py").write_text(entry.replace(old,'''        if model == "hami":
            if direct or any(x is not None for x in (backend, profile, runtime)):
                raise ValueError("The bundled model requires its built-in runtime")
            model, backend = "large", "embedded"
        elif model != "sans":
            raise ValueError("Select hami or sans")'''))
(py/"wasm_runtime.py").write_text((root/"release/wasm_runtime.py").read_text().replace("WASM_DIGEST",digest))
shutil.copyfile(wasm,py/"hami.wasm")
js = out / "npm"
js.mkdir(exist_ok=True)
pkg = json.loads((sdk/"package.json").read_text())
for name in pkg["files"]:
    shutil.copyfile(sdk/name,js/name)
for name in ["LICENSE","NOTICE"]:
    for location in [info/"licenses",js]:
        shutil.copyfile(root/name,location/name)
for location in [py,js]:
    shutil.copyfile(root/"NOTICE.md",location/"NOTICE.md")
if (py/"OFL.txt").read_bytes() != (js/"OFL.txt").read_bytes():
    raise ValueError("Font notices differ")
pkg.update(version="2026.13.0",license="Apache-2.0",repository={"type":"git","url":"git+https://github.com/najdresearch/hami.git"},homepage="https://docs.najdresearch.com/hami/")
pkg["files"].extend(["LICENSE","NOTICE"])
(js/"package.json").write_text(json.dumps(pkg,indent=2)+"\n")
(js/"README.md").write_text(readme)
dist=out/"dist"
dist.mkdir(exist_ok=True)
subprocess.run([sys.executable,"-m","wheel","pack",str(folder),"-d",str(dist)],check=True)
