"""Stage a release wheel locally using the verified public wheel's unchanged runtime and weights."""
import base64
import csv
import io
from hashlib import sha256
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

from build import WHEEL, DIGESTS

root = Path(__file__).resolve().parents[1]
base = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "build/dist" / WHEEL
if sha256(base.read_bytes()).hexdigest() != DIGESTS[WHEEL]:
    raise ValueError("Expected the verified Python SDK wheel")
dest = root / "build/candidate"
dest.mkdir(exist_ok=True, parents=True)
version = (root / "VERSION").read_text().strip()
filename = dest / WHEEL.replace("1.2.0", version)
info = f"najd_hami-{version}.dist-info/"
records = io.StringIO()
writer = csv.writer(records)
with ZipFile(base) as original, ZipFile(filename, "w", ZIP_DEFLATED) as candidate:
    def add(name, data):
        # Stable timestamps keep release checksums reproducible across runners.
        info = ZipInfo(name)
        info.compress_type = ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        candidate.writestr(info, data)

    for old in original.namelist():
        name = old.replace("najd_hami-1.2.0.dist-info/", info)
        if name == info + "RECORD":
            continue
        data = original.read(old)
        if name == "hami/__init__.py":
            data = (root / "src/python" / name).read_bytes()
        elif name == info + "METADATA":
            headers = data.decode().split("\n\n", 1)[0]
            headers = headers.replace("Version: 1.2.0", "Version: " + version)
            description = (root / "release/README.md").read_text().split("## Test the selector locally")[0]
            data = (headers + "\n\n" + description.rstrip() + "\n").encode()
        digest = base64.urlsafe_b64encode(sha256(data).digest()).decode().rstrip("=")
        writer.writerow([name, "sha256=" + digest, len(data)])
        add(name, data)
    name = "hami/protection.py"
    data = (root / "src/python" / name).read_bytes()
    digest = base64.urlsafe_b64encode(sha256(data).digest()).decode().rstrip("=")
    writer.writerow([name, "sha256=" + digest, len(data)])
    add(name, data)
    writer.writerow([info + "RECORD", "", ""])
    add(info + "RECORD", records.getvalue())
print(filename)
