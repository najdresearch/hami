#!/usr/bin/env bash
set -euo pipefail

lake build Hami
lake env lean Audit.lean
"${CXX:-c++}" -std=c++17 -Wall -Wextra -Werror native/boundary_check.cpp -o .lake/boundary-check
lake env lean --run BoundaryCases.lean | .lake/boundary-check
