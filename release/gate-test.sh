#!/usr/bin/env bash
set -euo pipefail
version=$(cat VERSION)
image=hami-gate:$version
cp "build/release/najd_hami-$version-py3-none-any.whl" release/gate/
docker build --label "org.opencontainers.image.source=https://github.com/najdresearch/hami" \
  --label "org.opencontainers.image.version=$version" -t "$image" release/gate
isolated=(--rm -i --network none --read-only --cap-drop ALL --entrypoint python)
docker run "${isolated[@]}" "$image" -B -c "import importlib.metadata as m;assert m.version('najd-hami')=='$version'"
docker run "${isolated[@]}" "$image" -B - < release/gate/test_modes.py
for mode in balanced maximum_protection; do
  docker run "${isolated[@]}" -e "HAMI_MODE=$mode" "$image" -B - < release/gate/smoke.py
done
