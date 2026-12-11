#!/usr/bin/env python3
"""Pack what a fresh server needs into one tar.gz: the active book indexes, pre-generated study material and audio.

  python backend/scripts/export_seed.py seed.tar.gz

Only the versions that are active now are exported. Chat history is never included.
"""

import argparse
import io
import json
import sys
import tarfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from eduapp.catalog import BOOKS  # noqa: E402
from eduapp.config import DATA  # noqa: E402
from eduapp.retrieval import active  # noqa: E402
from eduapp.storage import store  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    store.init()
    rows = []
    with tarfile.open(args.output, 'w:gz') as tar:
        for book in BOOKS:
            manifest = active(book['id'])
            if not manifest:
                continue
            root = DATA / 'indexes' / book['id']
            tar.add(root / 'active.json', f'indexes/{book["id"]}/active.json')
            for name in ('quality.json',):
                if (root / name).exists():
                    tar.add(root / name, f'indexes/{book["id"]}/{name}')
            tar.add(root / manifest['version'], f'indexes/{book["id"]}/{manifest["version"]}')
            audio = DATA / 'studio_audio' / book['id'] / manifest['version']
            if audio.exists():
                tar.add(audio, f'studio_audio/{book["id"]}/{manifest["version"]}')
            with store.connection() as db:
                for row in db.execute(
                    'SELECT * FROM studio WHERE book_id=? AND version=?', (book['id'], manifest['version'])
                ):
                    rows.append(dict(row))
        data = '\n'.join(json.dumps(r, ensure_ascii=False) for r in rows).encode('utf-8')
        info = tarfile.TarInfo('studio.jsonl')
        info.size = len(data)
        tar.addfile(info, io.BytesIO(data))
    print(f'wrote {args.output} ({args.output.stat().st_size / 1e6:.0f} MB, {len(rows)} study items)')


if __name__ == '__main__':
    main()
