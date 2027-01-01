#!/usr/bin/env bash
set -euo pipefail
version=$(cat VERSION)
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
case "${1:-local}" in
  local)
    (cd build/release && sha256sum -c SHA256SUMS)
    wheel="$PWD/build/release/najd_hami-$version-py3-none-any.whl"
    node="$PWD/build/release/najdresearch-hami-$version.tgz";;
  registry)
    wheel="najd-hami==$version"
    node="@najdresearch/hami@$version";;
  *) exit 2;;
esac
python3 -m venv "$scratch/env"
py="$scratch/env/bin/python"
"$py" -m pip --isolated install --no-cache-dir --only-binary=:all: "$wheel"
"$py" -m pip check
"$py" -I test/public/python_sdk.py "$version"
"$py" -I release/smoke-selector.py
cp release/roundtrip.mjs "$scratch/"
cp test/public/{fixtures.json,node_sdk.mjs} "$scratch/"
cd "$scratch"
echo '{"private":true}' > package.json
npm install --cache "$scratch/cache" --ignore-scripts --no-audit --no-fund "$node"
node -e 'require("assert").strictEqual(require("./node_modules/@najdresearch/hami/package.json").version,process.argv[1])' "$version"
node node_sdk.mjs
node roundtrip.mjs
