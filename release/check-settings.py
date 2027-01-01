"""Read GitHub Actions metadata with gh. Never retrieve any secret values."""
import argparse
import json
from pathlib import Path
import subprocess
import sys

ROOT = "repos/najdresearch/hami/environments/"
REQUIRED = {
    "delivery": {
        "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN", "HF_TOKEN",
        "DOCS_READ_TOKEN", "RELEASE_REPO_TOKEN",
    },
}
CHROME = {
    "delivery": {"ITEM_ID", "PUBLISHER_ID"},
    "build-assets": {"CLOUDFLARE_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"},
}


def inspect(path):
    return json.loads(subprocess.check_output(["gh", "api", ROOT + path]))


def main():
    errors = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--chrome", action="store_true", help="Check the separate extension release")
    chrome = parser.parse_args().chrome
    required = CHROME if chrome else REQUIRED
    environments = ("delivery", "release", "build-assets") if chrome else ("delivery", "release", "npm", "pypi")
    for name in environments:
        info = inspect(name)
        if not (info.get("deployment_branch_policy") or {}).get("custom_branch_policies"):
            errors.append(f"{name}: missing branch restrictions")
        else:
            policies = inspect(name + "/deployment-branch-policies")["branch_policies"]
            branches = {p["name"] for p in policies if p["type"] == "branch"}
            allowed = {"main"}
            if name in {"build-assets", "npm", "pypi"}:
                allowed.add("validation/hami-" + Path("VERSION").read_text().strip())
            if "main" not in branches or not branches <= allowed or len(policies) != len(branches):
                errors.append(f"{name}: check branch restrictions")
        if name == "release" and not any(
            rule["type"] == "required_reviewers" and rule.get("reviewers")
            for rule in info["protection_rules"]
        ):
            errors.append("release: missing required reviewer")
        if name in required:
            supplied = {s["name"] for s in inspect(name + "/secrets")["secrets"]}
            missing = sorted(required[name] - supplied)
            if missing:
                errors.append(f"{name}: missing {', '.join(missing)}")
    if chrome:
        variables = {v["name"] for v in inspect("delivery/variables")["variables"]}
        for key in ("CWS_PROVIDER", "CWS_SERVICE_ACCOUNT"):
            if key not in variables:
                errors.append(f"delivery: missing variable {key}")
    for error in errors:
        print(error)
    if not errors:
        print("Required secret names and environment policies are present. Run validation to check credentials.")
    return int(bool(errors))


if __name__ == "__main__":
    sys.exit(main())
