"""Refresh only the model card and its checksum at the same Hub revision."""
import hashlib
from pathlib import Path
import re
from huggingface_hub import HfApi, hf_hub_download, CommitOperationAdd

repo = "najdresearch/hami-pii"
api = HfApi()
revision = api.model_info(repo).sha
sums = Path(hf_hub_download(repo, "SHA256SUMS", revision=revision)).read_text()
card = Path("release/hub/README.md").read_bytes()
digest = hashlib.sha256(card).hexdigest()
updated, count = re.subn(r"(?m)^[0-9a-f]{64}  README\.md$", digest+"  README.md", sums)
if count != 1:
    raise ValueError("Unexpected Hub checksums")
if updated != sums:
    api.create_commit(repo_id=repo, parent_commit=revision,
        commit_message="Update Hami SDK examples for "+Path("VERSION").read_text().strip(),
        operations=[CommitOperationAdd(path_in_repo=name, path_or_fileobj=data)
                    for name, data in [("README.md", card), ("SHA256SUMS", updated.encode())]])
