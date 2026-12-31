"""Validate an immutable SDK archive and decide if an automatic release is due."""
import argparse
import base64
import hashlib
import json
import os
import re
import tarfile
from pathlib import Path
from urllib.request import urlopen

PACKAGE = "@najdresearch/hami"
REPOSITORY = "najdresearch/hami"
REGISTRY = "https://registry.npmjs.org/@najdresearch%2fhami"
RECIPE = Path(__file__).with_name("npm.json")


def stable(version):
    if not isinstance(version, str) or not re.fullmatch(
        r"(?:0|[1-9][0-9]{0,8})(?:\.(?:0|[1-9][0-9]{0,8})){2}", version
    ):
        raise ValueError("Expected a stable, three-part npm version")
    return tuple(map(int, version.split(".")))


def archive_url(recipe):
    version = recipe["version"]
    stable(version)
    if not re.fullmatch("[0-9a-f]{40}", recipe["revision"]):
        raise ValueError("Pin an immutable Hugging Face commit")
    if not re.fullmatch("[0-9a-f]{64}", recipe["sha256"]):
        raise ValueError("Expected SHA-256")
    return (f"https://huggingface.co/{REPOSITORY}/resolve/{recipe['revision']}/"
            f"distribution/najdresearch-hami-{version}.tgz")


def check_archive(path, recipe):
    if hashlib.sha256(path.read_bytes()).hexdigest() != recipe["sha256"]:
        raise ValueError("Release archive digest mismatch")
    with tarfile.open(path, "r:gz") as bundle:
        manifests = [m for m in bundle if m.name == "package/package.json"]
        if len(manifests) != 1 or not manifests[0].isfile() or manifests[0].size > 65536:
            raise ValueError("Expected one regular package manifest")
        package = json.load(bundle.extractfile(manifests[0]))
    if (package["name"] != PACKAGE or package["version"] != recipe["version"]
            or package.get("private") or package.get("publishConfig") != {"access": "public"}
            or package["repository"]["url"] != f"git+https://github.com/{REPOSITORY}.git"):
        raise ValueError("Unexpected package identity, version or publish configuration")
    return "sha512-" + base64.b64encode(hashlib.sha512(path.read_bytes()).digest()).decode()


def should_publish(version, integrity, catalog, env):
    if catalog["name"] != PACKAGE:
        raise ValueError("Wrong registry package")
    versions = catalog["versions"]
    if version in versions:
        if versions[version]["dist"]["integrity"] != integrity:
            raise ValueError("Registry and pinned archive differ for the same version")
        return False
    if stable(version) <= stable(catalog["dist-tags"]["latest"]):
        raise ValueError("Refusing to move latest backwards")
    return (env.get("GITHUB_EVENT_NAME") == "push"
            and env.get("GITHUB_REPOSITORY") == REPOSITORY
            and env.get("GITHUB_REF") == "refs/heads/main")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--check-registry", action="store_true")
    args = parser.parse_args()
    recipe = json.loads(RECIPE.read_text())
    url = archive_url(recipe)
    if not args.archive.exists():
        with urlopen(url, timeout=90) as response:
            data = response.read()
        with args.archive.open("xb") as output:
            output.write(data)
    integrity = check_archive(args.archive, recipe)
    print(f"Verified {PACKAGE}@{recipe['version']} identity and archive digest")
    if args.check_registry:
        with urlopen(REGISTRY, timeout=30) as response:
            catalog = json.load(response)
        allowed = should_publish(recipe["version"], integrity, catalog, os.environ)
        print("New release eligible" if allowed else "Verification only")
        with open(os.environ["GITHUB_OUTPUT"], "a") as output:
            print(f"publish={str(allowed).lower()}", file=output)


if __name__ == "__main__":
    main()
