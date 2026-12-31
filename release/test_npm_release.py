import hashlib
import io
import json
from pathlib import Path
import tarfile
import tempfile
import unittest

from npm_release import PACKAGE, RECIPE, archive_url, check_archive, should_publish


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        self.recipe = json.loads(RECIPE.read_text())
        self.catalog = {"name": PACKAGE, "dist-tags": {"latest": "1.0.0"},
                        "versions": {"1.0.0": {"dist": {"integrity": "expected"}}}}
        self.env = {"GITHUB_EVENT_NAME": "push", "GITHUB_REPOSITORY": "najdresearch/hami",
                    "GITHUB_REF": "refs/heads/main"}

    def test_only_new_versions_on_main_push(self):
        self.assertTrue(should_publish("1.1.0", "next", self.catalog, self.env))
        for key, value in [("GITHUB_EVENT_NAME", "workflow_dispatch"),
                           ("GITHUB_EVENT_NAME", "pull_request"),
                           ("GITHUB_REF", "refs/tags/v2"),
                           ("GITHUB_REPOSITORY", "fork/hami")]:
            with self.subTest(key=key, value=value):
                self.assertFalse(should_publish("1.1.0", "next", self.catalog,
                                                {**self.env, key: value}))

    def test_same_release_is_a_noop(self):
        self.assertFalse(should_publish("1.0.0", "expected", self.catalog, self.env))
        with self.assertRaises(ValueError):
            should_publish("1.0.0", "different", self.catalog, self.env)
        with self.assertRaises(ValueError):
            should_publish("0.9.0", "older", self.catalog, self.env)

    def test_immutable_url(self):
        self.assertTrue(archive_url(self.recipe).endswith(".tgz"))
        for key, value in [("revision", "main"), ("sha256", "bad"), ("version", "../file")]:
            with self.assertRaises(ValueError):
                archive_url({**self.recipe, key: value})

    def test_wrong_package_or_registry_rejected_even_with_matching_digest(self):
        good = {"name": PACKAGE, "version": self.recipe["version"],
                "repository": {"url": "git+https://github.com/najdresearch/hami.git"},
                "publishConfig": {"access": "public"}}
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "sdk.tgz"
            for update in [{}, {"name": "other"}, {"version": "0.0.0"},
                           {"publishConfig": {"registry": "https://example.org"}}]:
                raw = json.dumps({**good, **update}).encode()
                with tarfile.open(path, "w:gz") as tf:
                    info = tarfile.TarInfo("package/package.json")
                    info.size = len(raw)
                    tf.addfile(info, io.BytesIO(raw))
                recipe = {**self.recipe, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
                if update:
                    with self.assertRaises(ValueError):
                        check_archive(path, recipe)
                else:
                    self.assertTrue(check_archive(path, recipe).startswith("sha512-"))
                with self.assertRaises(ValueError):
                    check_archive(path, {**recipe, "sha256": "0" * 64})


if __name__ == "__main__":
    unittest.main()
