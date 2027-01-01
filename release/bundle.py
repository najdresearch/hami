"""Package SDKs or Chrome independently from one stable version. No publication."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from email.parser import BytesParser
import argparse, json, os, re, shutil, subprocess, tarfile
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
RELEASE = ROOT / 'release'
OUT = ROOT / 'build/release'
WASM_SHA = 'e711ed7f3ec984d777c581fd737389b688c15d4ca4e8eeee58ceba7da488aa30'


def validate(version):
    if not re.fullmatch(r'[1-9][0-9]{0,4}(?:\.(?:0|[1-9][0-9]{0,4})){2}', version) or max(map(int, version.split('.'))) > 65535:
        raise ValueError('VERSION must be a stable three-part version valid for all four targets')
    return version


def chrome(version, dest, wasm):
    if sha256(wasm).hexdigest() != WASM_SHA:
        raise ValueError('Browser detector SHA-256 mismatch')
    source = RELEASE / 'chrome'
    manifest = json.loads((source/'manifest.json').read_bytes())
    manifest.update(version=version, version_name=version)
    files = {p.relative_to(source).as_posix():p.read_bytes() for p in source.rglob('*') if p.is_file() and not p.name.startswith('.')}
    files.update({'manifest.json':json.dumps(manifest, indent=2).encode(), 'hami.wasm':wasm})
    with ZipFile(dest, 'w') as archive:
        for name, data in sorted(files.items()):
            archive.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED)


def verify(folder, version):
    version = validate(version)
    wheel = folder / f'najd_hami-{version}-py3-none-any.whl'
    npm = folder / f'najdresearch-hami-{version}.tgz'
    with ZipFile(wheel) as py, tarfile.open(npm) as js:
        metadata = BytesParser().parsebytes(py.read(f'najd_hami-{version}.dist-info/METADATA'))
        package = json.load(js.extractfile('package/package.json'))
        if (metadata['Name'] != 'najd-hami' or package['name'] != '@najdresearch/hami'
                or any(v != version for v in [metadata['Version'], package['version']])):
            raise ValueError('Package identity or version mismatch')
    return [wheel, npm]


def main():
    version = validate((ROOT/'VERSION').read_text().strip())
    parser = argparse.ArgumentParser()
    parser.add_argument('--chrome', action='store_true')
    args = parser.parse_args()
    folder = ROOT/'build/chrome' if args.chrome else OUT
    folder.mkdir(parents=True, exist_ok=True)
    if any(folder.iterdir()):
        raise ValueError(f'Use a fresh {folder} directory')
    if args.chrome:
        build_extension(folder, version)
        return
    src = ROOT/'build/candidate'
    shutil.copy2(src/f'najd_hami-{version}-py3-none-any.whl', OUT)
    subprocess.run(['npm','pack','--ignore-scripts','--pack-destination',str(OUT)], cwd=src/'node_modules/@najdresearch/hami', check=True)
    files = verify(OUT, version)
    checksums(OUT, files)
    # Keep optional offline documentation downloads tied to these exact bytes.
    for filename, key, value in [
        ("project.json", "localDownloads", [p.name for p in files]),
        ("examples.json", "artifacts", {p.name:sha256(p.read_bytes()).hexdigest() for p in files}),
    ]:
        path = ROOT/"docs"/filename
        data = json.loads(path.read_bytes())
        data[key] = value
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2)+"\n")
    print(f'Verified Hami {version}')


def checksums(folder, files):
    (folder/'SHA256SUMS').write_text(''.join(f'{sha256(p.read_bytes()).hexdigest()}  {p.name}\n' for p in files))


def build_extension(folder, version):
    local = os.getenv('HAMI_BROWSER_WASM')
    if local:
        wasm = Path(local).read_bytes()
    else:
        url = os.environ['HAMI_BROWSER_WASM_URL']
        if not url:
            raise ValueError('Missing HAMI_BROWSER_WASM_URL for the Chrome build')
        if not url.startswith('https://'):
            raise ValueError('HTTPS required')
        with urlopen(url, timeout=90) as response:
            wasm = response.read(16*1024*1024)
    dest = folder/f'hami-extension-{version}.zip'
    chrome(version, dest, wasm)
    with ZipFile(dest) as archive:
        manifest = json.loads(archive.read('manifest.json'))
        if (manifest['version'] != version or manifest['version_name'] != version
                or sha256(archive.read('hami.wasm')).hexdigest() != WASM_SHA):
            raise ValueError('Extension identity or version mismatch')
    checksums(folder, [dest])

if __name__ == '__main__':
    main()
