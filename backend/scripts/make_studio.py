#!/usr/bin/env python3
"""Pre-generate study material (quiz, flashcards, slides, report, mind map, audio) for lessons, so students never wait.

Everything lands in the same cache the API reads (data/app.sqlite3 and data/studio_audio/), so run it against the data
directory the app uses. Existing items are skipped; use --force to rebuild.

  python backend/scripts/make_studio.py --book hsc-2026-bangla-1 --lesson L05
  python backend/scripts/make_studio.py --book all --kinds quiz,flashcards --languages bn --limit 5
"""

import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from eduapp.catalog import BOOKS  # noqa: E402
from eduapp.generation import ProviderError  # noqa: E402
from eduapp.retrieval import active  # noqa: E402
from eduapp.storage import store  # noqa: E402
from eduapp.studio import KINDS, lesson_list, make  # noqa: E402

PAUSE_SECONDS = 2  # stay well inside the free-tier request rate


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--book', default='all', help='book id or "all"')
    parser.add_argument('--lesson', help='one lesson id such as L05 (needs a single --book)')
    parser.add_argument('--kinds', default=','.join(KINDS), help='comma separated: ' + ', '.join(KINDS))
    parser.add_argument('--languages', default='bn', help='comma separated: bn, en')
    parser.add_argument('--limit', type=int, help='stop after this many new items')
    parser.add_argument('--force', action='store_true', help='rebuild even when cached')
    args = parser.parse_args()
    kinds = [k for k in args.kinds.split(',') if k]
    unknown = [k for k in kinds if k not in KINDS]
    if unknown:
        parser.error('unknown kind: ' + ', '.join(unknown))
    books = [b['id'] for b in BOOKS] if args.book == 'all' else [args.book]
    store.init()
    made = failed = 0
    for book_id in books:
        if not active(book_id):
            print(f'skip {book_id}: not indexed')
            continue
        for lesson in lesson_list(book_id):
            if args.lesson and lesson['id'] != args.lesson:
                continue
            for language in args.languages.split(','):
                for kind in kinds:
                    if args.limit is not None and made >= args.limit:
                        print(f'done: {made} made, {failed} failed (limit reached)')
                        return
                    label = f'{book_id} {lesson["id"]} {lesson["title"]} {kind}/{language}'
                    if args.force:
                        store.studio_delete(book_id, active(book_id)['version'], lesson['id'], kind, language)
                    try:
                        started = time.monotonic()
                        result = make(book_id, lesson['id'], kind, language)
                    except ProviderError as error:
                        failed += 1
                        print(f'FAIL {label}: {error}')
                        time.sleep(PAUSE_SECONDS * 5 if error.status == 429 else PAUSE_SECONDS)
                        continue
                    if result['cached']:
                        print(f'have {label}')
                        continue
                    made += 1
                    print(f'made {label}: {len(result["material"]["items"])} items, {time.monotonic() - started:.0f}s')
                    time.sleep(PAUSE_SECONDS)
    print(f'done: {made} made, {failed} failed')


if __name__ == '__main__':
    main()
