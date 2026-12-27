"""Validate a release preview with a temporary copy of the update channel."""
import json
import shutil
import unittest
import sys
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from prepare_update import PLUGIN, prepare


class PreviewTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        (self.root / 'src').mkdir()
        (self.root / 'dist').mkdir()
        self.manifest = self.root / 'src/manifest.json'
        shutil.copyfile(ROOT / 'src/manifest.json', self.manifest)
        self.version = json.loads(self.manifest.read_text('utf8'))['version']
        self.package = self.root / 'dist' / f'word-farm-{self.version}.xpi'
        shutil.copyfile(ROOT / 'dist' / self.package.name, self.package)
        self.feed = self.root / 'updates.json'
        self.feed.write_text(json.dumps({'addons': {PLUGIN: {'updates': []}}}))

    def test_preview(self):
        old = self.feed.read_bytes()
        path = prepare(self.root)
        self.assertEqual(old, self.feed.read_bytes())
        row = json.loads(path.read_text())['addons'][PLUGIN]['updates'][0]
        self.assertEqual(row['update_hash'], 'sha256:' + sha256(self.package.read_bytes()).hexdigest())
        self.assertEqual(row['version'], self.version)
        self.assertTrue(row['update_link'].endswith(f'/v{self.version}/{self.package.name}'))
        self.assertTrue(row['update_link'].startswith('https://github.com/Cacpln3580/word-farm-zotero/releases/download/'))
        self.assertEqual(row['applications']['zotero']['strict_max_version'], '11.*')
        self.feed.write_bytes(path.read_bytes())
        with self.assertRaises(ValueError):
            prepare(self.root)

    def test_stale_build(self):
        manifest = json.loads(self.manifest.read_text('utf8'))
        manifest['name'] += ' modified'
        self.manifest.write_text(json.dumps(manifest), encoding='utf8')
        with self.assertRaises(ValueError):
            prepare(self.root)

    def test_downgrade(self):
        self.feed.write_text(json.dumps({'addons': {PLUGIN: {'updates': [{'version': '999.0.0'}]}}}))
        with self.assertRaises(ValueError):
            prepare(self.root)


if __name__ == '__main__':
    unittest.main()
