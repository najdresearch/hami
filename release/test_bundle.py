import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from bundle import validate, chrome

class ReleaseTests(unittest.TestCase):
    def test_version(self):
        self.assertEqual(validate("2027.1.2"), "2027.1.2")
        for invalid in ("1.02.3", "v1.0.0", "1.2", "1.2.65536", "1.2.3-beta", "1.2.3.4"):
            with self.assertRaises(ValueError):
                validate(invalid)

    def test_bad_wasm_never_produces_an_archive(self):
        with TemporaryDirectory() as root:
            dest = Path(root)/"extension.zip"
            with self.assertRaises(ValueError):
                chrome("2027.1.2", dest, b"corrupt")
            self.assertFalse(dest.exists())

if __name__ == "__main__":
    unittest.main()
