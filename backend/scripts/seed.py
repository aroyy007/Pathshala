#!/usr/bin/env python3
"""Load the book indexes and pre-generated study material into the data directory on a fresh server.

Runs before the API starts. Source: the SEED_DIR folder baked into the image, else the tar.gz at SEED_URL
(made by export_seed.py). Safe to run on every start: an index is only copied when its version differs, and
study items already present are kept.
"""

import json
import os
import shutil
import sys
import tarfile
import tempfile
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from eduapp.config import DATA  # noqa: E402
from eduapp.storage import store  # noqa: E402


def active_version(book_dir):
    try:
        return json.loads((book_dir / 'active.json').read_text(encoding='utf-8')).get('version')
    except (OSError, ValueError):
        return None


def apply(seed):
    copied = 0
    for book in sorted((seed / 'indexes').glob('*')):
        wanted = active_version(book)
        target = DATA / 'indexes' / book.name
        if wanted and active_version(target) != wanted:
            (DATA / 'indexes').mkdir(parents=True, exist_ok=True)
            shutil.copytree(book, target, dirs_exist_ok=True)
            copied += 1
    audio = seed / 'studio_audio'
    if audio.exists():
        shutil.copytree(audio, DATA / 'studio_audio', dirs_exist_ok=True)
    store.init()
    added = 0
    rows = seed / 'studio.jsonl'
    if rows.exists():
        with store.connection() as db:
            for line in rows.read_text(encoding='utf-8').splitlines():
                r = json.loads(line)
                cursor = db.execute(
                    'INSERT OR IGNORE INTO studio(book_id,version,lesson_id,kind,language,payload,created) VALUES(?,?,?,?,?,?,?)',
                    (r['book_id'], r['version'], r['lesson_id'], r['kind'], r['language'], r['payload'], r['created']),
                )
                added += cursor.rowcount
    print(f'seed: {copied} book index(es) copied, {added} study item(s) added')


def main():
    folder = Path(os.getenv('SEED_DIR', '/app/seed'))
    url = os.getenv('SEED_URL')
    if folder.is_dir():
        apply(folder)
    elif url:
        with tempfile.TemporaryDirectory() as scratch:
            archive = Path(scratch) / 'seed.tar.gz'
            with urllib.request.urlopen(url, timeout=300) as response, archive.open('wb') as out:
                shutil.copyfileobj(response, out)
            with tarfile.open(archive) as tar:
                if not hasattr(tarfile, 'data_filter'):
                    raise SystemExit('seed: this Python cannot safely extract archives; use Python 3.11.4+')
                tar.extractall(scratch, filter='data')
            archive.unlink()
            apply(Path(scratch))
    else:
        print('seed: nothing to load (no SEED_DIR folder or SEED_URL)')


if __name__ == '__main__':
    main()
