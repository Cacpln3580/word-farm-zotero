"""Prepare a review copy of the Zotero feed. Never publish or change updates.json."""
from hashlib import sha256
import json
from pathlib import Path
import re
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent
REPO = 'Cacpln3580/word-farm-zotero'
PLUGIN = 'reader@word-farm.local'


def version_tuple(v):
    if not re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+', v):
        raise ValueError('Expected a stable x.y.z version')
    return tuple(int(x) for x in v.split('.'))


def prepare(root):
    manifest = json.loads((root / 'src/manifest.json').read_text('utf8'))
    target = manifest['applications']['zotero']
    version = manifest['version']
    current = version_tuple(version)
    if target['id'] != PLUGIN or target['update_url'] != f'https://raw.githubusercontent.com/{REPO}/main/updates.json':
        raise ValueError('Unexpected plugin ID or feed')
    feed = json.loads((root / 'updates.json').read_text('utf8'))
    updates = feed['addons'][PLUGIN]['updates']
    if any(version_tuple(item['version']) >= current for item in updates):
        raise ValueError('Do not replace or downgrade an existing release')
    path = root / 'dist' / f'word-farm-{version}.xpi'
    with ZipFile(path) as archive:
        if archive.testzip() or json.loads(archive.read('manifest.json')) != manifest:
            raise ValueError('Rebuild the XPI first')
    updates.append({
        'version': version,
        'update_link': f'https://github.com/{REPO}/releases/download/v{version}/{path.name}',
        'update_hash': 'sha256:' + sha256(path.read_bytes()).hexdigest(),
        'applications': {'zotero': {
            k: target[k] for k in ('strict_min_version', 'strict_max_version')
        }}
    })
    output = root / 'dist/updates.preview.json'
    output.write_text(json.dumps(feed, indent=2) + '\n', encoding='utf8')
    return output


if __name__ == '__main__':
    print(prepare(ROOT))
