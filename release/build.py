"""Stage the pinned, tested distributions and compare their model payloads.

Run python release/build.py build from this repository. No package is executed.
"""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import sys
from tarfile import open as open_tar
from urllib.request import urlopen
from zipfile import ZipFile

REVISION = "6c9d7a1c6b50e4e1a7425eae8c378637e5c3a154"
BASE = f"https://huggingface.co/najdresearch/hami/resolve/{REVISION}/distribution/"
WHEEL = "najd_hami-1.2.0-py3-none-any.whl"
NODE = "najdresearch-hami-2027.1.1.tgz"
GATE = "hami-gate-1.2.0.tar.gz"
DIGESTS = {
    WHEEL: "8f1af60b770a9d3228d609d29a47f93c7e1b8667b8b56d30a1a49f82c83c7867",
    NODE: "d233324593e8ffa7fb6753cf01ff7eb62b0aa79bae58acc8760bc695636f3c40",
    GATE: "1676e27a677079ed0c845852aee48201c04a6bed2ea79a9eafeb63c077c3a46c",
}


def stage(root):
    dist = root / "dist"
    dist.mkdir(parents=True, exist_ok=True)
    for name, expected in DIGESTS.items():
        dest = dist / name
        if dest.exists():
            data = dest.read_bytes()
        else:
            with urlopen(BASE + name, timeout=120) as response:
                data = response.read()
        if sha256(data).hexdigest() != expected:
            raise ValueError(f"Unexpected distribution digest for {name}")
        if not dest.exists():
            with dest.open("xb") as out:
                out.write(data)
    with ZipFile(dist / WHEEL) as wheel, open_tar(dist / NODE) as node:
        for item in ["hami.wasm", "model/rc1.wasm", "model/network.wasm",
                     "model/ar.bin", "model/multi.bin", "HamiSans.woff2", "OFL.txt"]:
            if wheel.read("hami/" + item) != node.extractfile("package/" + item).read():
                raise ValueError(f"SDKs disagree on {item}")
        archive = node.extractfile("package/model/runtime.zip").read()
        with ZipFile(BytesIO(archive)) as runtime:
            for item in runtime.namelist():
                if wheel.read("hami/" + item) != runtime.read(item):
                    raise ValueError(f"SDKs disagree on {item}")
        if wheel.read("hami/wasm_runtime.py") != Path(__file__).with_name("wasm_runtime.py").read_bytes():
            raise ValueError("Python runtime source differs from release")
    print("Verified release digests and matching SDK assets")


if __name__ == "__main__":
    stage(Path(sys.argv[1] if len(sys.argv) > 1 else "build"))
