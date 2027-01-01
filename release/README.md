# Hami

Detect personal information in Arabic and English, replace it with aliases, and restore matching aliases in a reply. Detection runs locally in Python and Node.js.

## Use the bundled PII detector

The SDK includes its detector. Use `detect` to find personal details, `mask` for permanent labels and `replace` when you need to restore a reply.

### Python

```sh
python -m pip install najd-hami
```

```python
from hami import Hami

hami = Hami()
text = "Email Khalid Alotaibi at hr@company.com."

print([hit["type"] for hit in hami.detect(text)])
print(hami.mask(text))

with hami.replace(text) as request:
    print(request.text)
    reply = request.text.replace("Email ", "Please contact ")
    print(request.restore(reply))
```

Hami generates the aliases automatically. The example simulates a reply using those same aliases. Only the original request can restore its mapping.

| Step | Example result |
| --- | --- |
| Detect | `PERSON`, `EMAIL` |
| Mask | Email [PERSON] at [EMAIL]. |
| Replace | Email Alice Collins at omar.rashid18533@example.com. |
| Restore | Please contact Khalid Alotaibi at hr@company.com. |

Your aliases may differ. Review `request.text` before sharing it. Keep the mapping private and check the restored reply for missing or edited aliases.

See [Advanced configuration](https://docs.najdresearch.com/hami/configuration/) for extensions, custom models and alias settings.

[Python guide](https://docs.najdresearch.com/hami/python/) · [Source](https://github.com/najdresearch/hami)

Python offsets count Unicode code points. The SDK code is Apache-2.0. The multilingual weights (`multi.bin`) are separately licensed under CC BY-SA 3.0. Hami Sans is OFL-1.1. See the packaged notices for attribution.

## Test the selector locally

From a clean checkout, use Node 24 and Python 3.13. The staging scripts reuse the SHA-256-verified base distributions and apply the SDK source in this repository. Their older version numbers identify immutable build inputs. The docs project revision is independent.

```sh
npm ci --ignore-scripts
python3 release/build.py build
python3 release/stage-python.py
npm test
npm run example
python3 release/bundle.py
bash release/verify.sh
bash release/gate-test.sh
```

## Release Hami

1. Change VERSION once. Use an increasing three-part numeric version with each component below 65536. Review SDK changes. Merge the matching website and docs builder changes before dispatch.
2. A VERSION change on main rehearses automatically. To repeat it, run **Hami release** from main with an empty confirmation. The build checks the distributions, Docker on AMD64 and ARM64, docs and website source. No release writes run in this mode.
3. To publish, dispatch the same workflow with the version as confirmation and approve the protected release environment. The workflow publishes tested archives, checks fresh installs, pushes the two tested images under a shared version and latest, and checks public downloads. After public install checks pass, it deploys docs and invokes the website Pages workflow. The GitHub release records checksums and archives at the original commit.

Hugging Face model releases are managed separately. Hami releases never update model cards, checksums on the Hub or weights, and require no Hub credentials.

### Configure once

Protect main, require review for workflow changes and restrict the release and pypi environments to main. Configure trusted publishing for najdresearch/hami on PyPI (hami-delivery.yml, environment pypi) and npm (hami-delivery.yml, environment npm). Only main may request a PyPI token. Validation branches install and test the wheel without PyPI access. On main, both trusted publishing checks exchange a short-lived identity and discard the response without uploading a package. Allow GitHub Actions to write GHCR packages and GitHub releases. Enable both Linux runners.

From the repository root run `python3 release/check-settings.py` with an authenticated administrator CLI to inspect the environment policies and required secret names. The check does not retrieve secret values. Use the main-only delivery environment for production credentials. Update the npm environment branch rule when VERSION changes. The default core target needs no Chrome credentials or browser binary.

- DOCS_READ_TOKEN needs only Contents read on najdresearch/docs in delivery. Deploy keys are disabled. Validate guides in the private repository against the matching Hami commit on review branches. Public source checks use the runner token.

- RELEASE_REPO_TOKEN needs access only to najdresearch.com to read the main commit and dispatch and inspect the website workflow.
- CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN deploy najdresearch-docs.

### Chrome only

Select **chrome** in Hami release on main to run the separate extension workflow. Leave confirmation blank for a build only. Submission requires the current VERSION as confirmation and separate release approval. The SDKs, images, sites and GitHub release are skipped. For a local extension build, point HAMI_BROWSER_WASM at the approved binary and run `python3 release/bundle.py --chrome`. The ZIP and checksum go to build/chrome. Use `python3 release/check-settings.py --chrome` for extension settings. The manual credential check skips the store unless explicitly selected.

- The build-assets environment holds R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and CLOUDFLARE_ACCOUNT_ID. Restrict reads to najd-hami-ci-assets. The key is the SHA-256 in release/bundle.py followed by .wasm. Rotate the bucket credential and docs deployment token before expiry.
- ITEM_ID and PUBLISHER_ID identify the Chrome Web Store listing and publisher. Set delivery variables CWS_PROVIDER and CWS_SERVICE_ACCOUNT for Google Workload Identity Federation. Restrict trust to this repository, main, the delivery environment and the verification and release workflows. Link the service account in the publisher dashboard. The verification workflow requests a read-only token. Only the approved release requests a short-lived upload and publish token.

### Recovery

Registry writes are independent. Re-run failed jobs on the same run after checking each destination. If a registry accepted an upload before a timeout, compare its checksum against the sdks artifact first. Never overwrite an existing version. If a rebuild is necessary, increment VERSION for all targets. For a regression, revert the site deployment and move the Gate latest tag back to the previous approved manifest. Ship a new version for installed clients. Chrome submission is separate from store approval.
