"""Run after staging the SDKs. No extension inputs are required."""
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import os
import unittest

import bundle


class CoreRelease(unittest.TestCase):
    def test_staged_sdks_without_browser_assets(self):
        with TemporaryDirectory() as d:
            root = Path(d)
            (root/'VERSION').write_bytes((bundle.ROOT/'VERSION').read_bytes())
            (root/'build').mkdir()
            (root/'build/candidate').symlink_to(bundle.ROOT/'build/candidate')
            (root/'docs').mkdir()
            for name in ('examples.json', 'project.json'):
                (root/'docs'/name).write_text('{}')
            out = root/'build/release'
            with patch.multiple(bundle, ROOT=root, OUT=out), patch.dict(os.environ), patch('sys.argv', ['bundle.py']):
                os.environ.pop('HAMI_BROWSER_WASM', None)
                os.environ.pop('HAMI_BROWSER_WASM_URL', None)
                os.environ['npm_config_cache'] = str(root/'cache')
                bundle.main()
            self.assertEqual(sorted(p.suffix for p in out.iterdir()), ['', '.tgz', '.whl'])
            self.assertEqual(len((out/'SHA256SUMS').read_text().splitlines()), 2)


if __name__ == '__main__':
    unittest.main()
