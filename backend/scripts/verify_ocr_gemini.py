"""Cross-check suspicious OCR pages against the page image with Gemini and propose corrections.

The OCR checkpoints are never modified. The script writes `kaggle/ocr_corrections.json`, a review file:

* `word_corrections`: whole-word fixes ("ocr" -> "image") that Gemini says the page image disagrees with.
  Every entry starts as `status: "pending"`. `build_indexes.py` applies only `approved` entries.
* `page_overrides`: full vision transcriptions for pages whose OCR is unusable (sandhi tables, hallucinated
  scripts). Also `pending` until approved.

Typical run (after Notebook 1 / 2, OCR checkpoints unzipped locally):

    export GEMINI_API_KEY=...            # never commit it; in Kaggle use Add-ons > Secrets
    python scripts/verify_ocr_gemini.py scan  --ocr-dir ocr --pdf-dir pdfs --book ssc-2026-bangla-2 --dry-run
    python scripts/verify_ocr_gemini.py scan  --ocr-dir ocr --pdf-dir pdfs
    python scripts/verify_ocr_gemini.py transcribe --ocr-dir ocr --pdf-dir pdfs   # excluded/junk pages only
    python scripts/verify_ocr_gemini.py review                                     # list what is pending
    python scripts/verify_ocr_gemini.py approve --auto                             # approve consistent multi-page fixes
    # then edit kaggle/ocr_corrections.json by hand: set "status": "approved" / "rejected"

Privacy: page images and OCR text are sent to the Gemini API. Keep the PDFs private.
"""

from __future__ import annotations

import argparse
import base64
import collections
import datetime as dt
import json
import os
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'kaggle'))
import build_indexes as bi  # noqa: E402  (reuse retrieval_exclusion, FOREIGN_SCRIPT, quality_flags)

OUT_DEFAULT = ROOT / 'kaggle' / 'ocr_corrections.json'
MODEL_DEFAULT = os.getenv('GEMINI_VERIFY_MODEL', 'gemini-2.5-flash')
BOOK_IDS = list(bi.BOOKS)
BN = 'ঀ-৿'
WORD = re.compile(rf'[{BN}]+')
# Conjunct shapes PaddleOCR-VL tends to confuse. A word is only "suspicious" when it contains one of these
# AND is rare in the corpus, so common correct words (আবিষ্কার, বিশেষ্য) never trigger a request.
RISKY = re.compile(r'ষ্ক|ষ্য|ষ্ঠ|ত্রি|ত্ত|ঙ্গ|ন্ত|ক্ষ|জ্ঞ|শ্ব|হ্ম')


# ---------- pure helpers (unit-tested) ----------
def edit_distance(a: str, b: str) -> int:
    previous = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        current = [i]
        for j, cb in enumerate(b, 1):
            current.append(min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (ca != cb)))
        previous = current
    return previous[-1]


def contains_word(text: str, word: str) -> bool:
    return re.search(rf'(?<![{BN}]){re.escape(word)}(?![{BN}])', text) is not None


def accept_candidate(ocr: str, image: str, page_text: str) -> str | None:
    """Return None if a model-proposed word fix is plausible, else the rejection reason."""
    if ocr == image:
        return 'identical'
    if not (WORD.fullmatch(ocr) and WORD.fullmatch(image)):
        return 'not_a_single_bengali_word'
    if len(ocr) < 2 or len(image) < 2:
        return 'too_short'
    if not contains_word(page_text, ocr):
        return 'ocr_word_not_on_page'
    limit = max(2, round(max(len(ocr), len(image)) * 0.5))
    if edit_distance(ocr, image) > limit:
        return 'edit_distance_too_large'  # a rewrite, not an OCR misread
    return None


def suspicious_words(text: str, vocabulary: collections.Counter) -> list[str]:
    return sorted({w for w in WORD.findall(text) if len(w) >= 3 and vocabulary[w] <= 2 and RISKY.search(w)})


def select_pages(
    pages: list[dict], vocabulary: collections.Counter, min_suspicious: int, everything: bool
) -> list[tuple[dict, str]]:
    chosen = []
    for page in pages:
        text = page['text']
        reason = bi.retrieval_exclusion(text)
        if everything:
            chosen.append((page, reason or 'all'))
        elif reason:
            chosen.append((page, f'excluded:{reason}'))
        elif page.get('quality_flags') and bi.quality_flags(text):
            chosen.append((page, 'flagged:' + ','.join(bi.quality_flags(text))))
        else:
            words = suspicious_words(text, vocabulary)
            if len(words) >= min_suspicious:
                chosen.append((page, f'rare_conjunct_words:{len(words)}'))
    return chosen


def aggregate(candidates: list[dict]) -> list[dict]:
    """Group per-page proposals into review entries; flag the ones consistent enough to auto-approve."""
    grouped: dict[tuple[str, str], set[str]] = collections.defaultdict(set)
    readings: dict[str, set[str]] = collections.defaultdict(set)
    for item in candidates:
        grouped[(item['ocr'], item['image'])].add(item['page_key'])
        readings[item['ocr']].add(item['image'])
    entries = []
    for (ocr, image), keys in sorted(grouped.items(), key=lambda kv: (-len(kv[1]), kv[0])):
        consistent = len(readings[ocr]) == 1
        entries.append(
            {
                'ocr': ocr,
                'image': image,
                'pages': sorted(keys),
                'page_count': len(keys),
                'scope': 'global' if len(keys) >= 2 and consistent else 'page',
                'auto_ok': len(keys) >= 2 and consistent,
                'status': 'pending',
            }
        )
    return entries


# ---------- Gemini ----------
def get_api_key() -> str:
    key = os.getenv('GEMINI_API_KEY')
    if not key:
        try:  # Kaggle: Add-ons > Secrets > GEMINI_API_KEY
            from kaggle_secrets import UserSecretsClient  # type: ignore

            key = UserSecretsClient().get_secret('GEMINI_API_KEY')
        except Exception:
            key = None
    if not key:
        raise SystemExit('Set GEMINI_API_KEY (or add it as a Kaggle secret). Never hard-code it.')
    return key


SCAN_PROMPT = (
    'You are verifying OCR of a Bangladeshi Bangla textbook page. You get the page IMAGE and the OCR TEXT. '
    'List ONLY whole Bengali words in the OCR TEXT that are misread compared with the image (typical errors: '
    'conjunct consonants such as ক্ষ/ষ্ক, ক্র/ত্র, ন্ত/ষ্ট, missing or wrong vowel signs, ্য/র-ফলা). '
    'For each give the exact `ocr` word as it appears in the OCR TEXT and the `image` word as printed on the page. '
    'Do not rewrite sentences, do not fix style or grammar, do not add words, do not report words that already match. '
    'If you are not sure what the image shows, omit the word. Return an empty list when nothing is wrong.'
)
TRANSCRIBE_PROMPT = (
    'Transcribe this Bangla textbook page exactly as printed. Keep Bengali and English text and punctuation (।). '
    "Render tables as Markdown tables or plain 'a + b = c' lines. Do not add commentary, do not translate, "
    'do not invent text you cannot read; write [অস্পষ্ট] for unreadable parts.'
)
SCAN_SCHEMA = {
    'type': 'OBJECT',
    'properties': {
        'corrections': {
            'type': 'ARRAY',
            'items': {
                'type': 'OBJECT',
                'properties': {'ocr': {'type': 'STRING'}, 'image': {'type': 'STRING'}},
                'required': ['ocr', 'image'],
            },
        }
    },
    'required': ['corrections'],
}


def render_page(pdf_path: Path, page_number: int, dpi: int) -> bytes:
    import pymupdf

    with pymupdf.open(pdf_path) as pdf:
        return pdf[page_number - 1].get_pixmap(dpi=dpi, alpha=False).tobytes('png')


def call_gemini(key: str, model: str, prompt: str, image_png: bytes, ocr_text: str | None, schema: dict | None) -> str:
    import httpx

    parts = [{'inline_data': {'mime_type': 'image/png', 'data': base64.b64encode(image_png).decode()}}]
    parts.append({'text': prompt + (f'\n\nOCR TEXT:\n{ocr_text}' if ocr_text is not None else '')})
    config: dict = {'temperature': 0}
    if schema:
        config.update({'responseMimeType': 'application/json', 'responseSchema': schema})
    url = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'
    for attempt in range(6):
        try:
            response = httpx.post(
                url,
                headers={'x-goog-api-key': key},
                json={'contents': [{'role': 'user', 'parts': parts}], 'generationConfig': config},
                timeout=120,
            )
        except httpx.HTTPError:
            time.sleep(2**attempt)
            continue
        if response.status_code in (429, 500, 502, 503, 504):
            time.sleep(min(60, 2**attempt * 2))
            continue
        response.raise_for_status()
        candidates = response.json().get('candidates') or []
        if not candidates:
            return ''
        return ''.join(p.get('text', '') for p in candidates[0].get('content', {}).get('parts', []))
    raise RuntimeError('Gemini request kept failing (rate limit or network)')


# ---------- IO ----------
def load_pages(ocr_dir: Path, book_id: str) -> list[dict]:
    return [json.loads(f.read_text(encoding='utf-8')) for f in sorted((ocr_dir / book_id).glob('*.json'))]


def find_pdf(pdf_dir: Path, book_id: str) -> Path:
    matches = list(pdf_dir.rglob(f'{book_id}.pdf'))
    if len(matches) != 1:
        raise SystemExit(f'Expected exactly one {book_id}.pdf under {pdf_dir}, found {len(matches)}')
    return matches[0]


def load_review(path: Path) -> dict:
    if path.is_file():
        return json.loads(path.read_text(encoding='utf-8'))
    return {'version': 1, 'word_corrections': [], 'page_overrides': [], 'rejected_candidates': []}


def save_review(path: Path, data: dict) -> None:
    data['updated'] = dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding='utf-8')


def books_from(args) -> list[str]:
    if args.book == 'all':
        return [b for b in BOOK_IDS if (Path(args.ocr_dir) / b).is_dir()]
    return [args.book]


# ---------- commands ----------
def cmd_scan(args) -> None:
    ocr_dir, out = Path(args.ocr_dir), Path(args.out)
    all_pages = {b: load_pages(ocr_dir, b) for b in books_from(args)}
    vocabulary = collections.Counter(w for pages in all_pages.values() for p in pages for w in WORD.findall(p['text']))
    plan = [
        (b, p, why)
        for b, pages in all_pages.items()
        for p, why in select_pages(pages, vocabulary, args.min_suspicious, args.all)
    ]
    if not args.all:  # worst pages first, so --max-pages spends the budget where it matters
        plan.sort(
            key=lambda item: (
                not item[2].startswith(('excluded', 'flagged')),
                -int(item[2].rsplit(':', 1)[-1]) if item[2].startswith('rare') else 0,
            )
        )
    if args.max_pages:
        plan = plan[: args.max_pages]
    print(f'{len(plan)} pages selected for verification')
    for b, p, why in plan[:40]:
        print(f'  {b}:{p["page"]}  {why}')
    if args.dry_run:
        print('--dry-run: no API calls made.')
        return
    key, cache = get_api_key(), Path(args.cache_dir)
    cache.mkdir(parents=True, exist_ok=True)
    candidates: list[dict] = []
    rejected = collections.Counter()
    for n, (b, p, why) in enumerate(plan, 1):
        page_key = f'{b}:{p["page"]}'
        cached = cache / f'scan-{b}-{p["page"]:04d}.json'
        if cached.is_file():
            proposals = json.loads(cached.read_text(encoding='utf-8'))
        else:
            image = render_page(find_pdf(Path(args.pdf_dir), b), p['page'], args.dpi)
            raw = call_gemini(key, args.model, SCAN_PROMPT, image, p['text'], SCAN_SCHEMA)
            try:
                proposals = json.loads(raw).get('corrections', [])
            except json.JSONDecodeError:
                proposals = []
            cached.write_text(json.dumps(proposals, ensure_ascii=False), encoding='utf-8')
            time.sleep(args.delay)
        for item in proposals:
            reason = accept_candidate(item.get('ocr', ''), item.get('image', ''), p['text'])
            if reason:
                rejected[reason] += 1
                continue
            candidates.append({'ocr': item['ocr'], 'image': item['image'], 'page_key': page_key})
        print(f'[{n}/{len(plan)}] {page_key} ({why}): {len(proposals)} proposed')
    review = load_review(out)
    existing = {(e['ocr'], e['image']): e for e in review['word_corrections']}
    for entry in aggregate(candidates):
        old = existing.get((entry['ocr'], entry['image']))
        if old:  # keep human decisions
            old['pages'] = sorted(set(old.get('pages', [])) | set(entry['pages']))
            old['page_count'] = len(old['pages'])
        else:
            review['word_corrections'].append(entry)
    review['model'] = args.model
    review['filtered_out'] = dict(rejected)
    save_review(out, review)
    print(
        f'Wrote {out}: {len(review["word_corrections"])} word corrections pending review. Rejected by safety checks: {dict(rejected)}'
    )


def cmd_transcribe(args) -> None:
    ocr_dir, out = Path(args.ocr_dir), Path(args.out)
    plan = []
    for b in books_from(args):
        for p in load_pages(ocr_dir, b):
            why = bi.retrieval_exclusion(p['text'])
            if why:
                plan.append((b, p, why))
    names = [f'{b}:{p["page"]}' for b, p, _ in plan]
    print(f'{len(plan)} excluded pages to transcribe: {names}')
    if args.dry_run:
        return
    key = get_api_key()
    review = load_review(out)
    have = {e['page_key'] for e in review['page_overrides']}
    for b, p, why in plan:
        page_key = f'{b}:{p["page"]}'
        if page_key in have:
            continue
        image = render_page(find_pdf(Path(args.pdf_dir), b), p['page'], args.dpi)
        text = call_gemini(key, args.model, TRANSCRIBE_PROMPT, image, None, None).strip()
        junk = bi.retrieval_exclusion(text)
        review['page_overrides'].append(
            {
                'page_key': page_key,
                'reason': why,
                'text': text,
                'status': 'pending' if not junk else 'rejected',
                'note': junk or '',
            }
        )
        print(f'{page_key}: {len(text)} chars' + (f' (rejected: {junk})' if junk else ''))
        time.sleep(args.delay)
    review['model'] = args.model
    save_review(out, review)


def cmd_review(args) -> None:
    review = load_review(Path(args.out))
    for e in review['word_corrections']:
        print(
            f'{e["status"]:9} {"auto" if e.get("auto_ok") else "    "} {e["ocr"]} -> {e["image"]}  ({e["page_count"]} pages, scope={e["scope"]})'
        )
    for e in review['page_overrides']:
        print(f'{e["status"]:9} page override {e["page_key"]}  {len(e["text"])} chars  [{e["reason"]}]')


def triage_global(entries: list[dict], page_texts: dict[str, str], min_share: float = 0.6) -> dict[str, int]:
    """Approve consistent multi-page fixes without letting a valid common word be replaced everywhere.

    A global fix is only approved as global when Gemini flagged the OCR word on at least `min_share` of the
    pages that contain it (the word is almost always a misread, e.g. "ডরা" -> "ভরা"). Otherwise the word is
    mostly valid ("জন্য", "কিছু"), so the fix is narrowed to the pages Gemini actually looked at.
    Entries that are not auto_ok stay pending for a human.
    """
    doc_freq: collections.Counter = collections.Counter()
    for text in page_texts.values():
        for word in set(re.findall(r'[\u0980-\u09ff]+', text)):
            doc_freq[word] += 1
    counts = {'approved_global': 0, 'approved_page_scoped': 0}
    for entry in entries:
        if entry['status'] != 'pending' or not entry.get('auto_ok'):
            continue
        share = len(entry['pages']) / max(doc_freq[entry['ocr']], 1)
        if share >= min_share:
            counts['approved_global'] += 1
        else:
            entry['scope'] = 'page'
            counts['approved_page_scoped'] += 1
        entry['status'] = 'approved'
    return counts


def cmd_approve(args) -> None:
    path = Path(args.out)
    review = load_review(path)
    if args.safe:
        pages = {}
        for book in BOOK_IDS:
            for f in sorted((Path(args.ocr_dir) / book).glob('*.json')):
                record = json.loads(f.read_text(encoding='utf-8'))
                pages[f'{book}:{record["page"]}'] = record['text']
        counts = triage_global(review['word_corrections'], pages)
        save_review(path, review)
        print(f'Approved {counts["approved_global"]} global and {counts["approved_page_scoped"]} page-scoped fixes.')
        print(f'Everything else stays pending for manual review in {path}.')
        return
    count = 0
    for e in review['word_corrections']:
        if args.auto and e['status'] == 'pending' and e.get('auto_ok'):
            e['status'] = 'approved'
            count += 1
    save_review(path, review)
    print(f'Approved {count} consistent multi-page corrections. Review the rest by hand in {path}.')


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest='command', required=True)
    for name in ('scan', 'transcribe', 'review', 'approve'):
        s = sub.add_parser(name)
        s.add_argument('--out', default=str(OUT_DEFAULT))
        if name in ('scan', 'transcribe'):
            s.add_argument('--ocr-dir', required=True, help='Folder with {book_id}/NNNN.json OCR checkpoints')
            s.add_argument('--pdf-dir', required=True, help='Folder containing the source PDFs')
            s.add_argument('--book', default='all', choices=[*BOOK_IDS, 'all'])
            s.add_argument('--model', default=MODEL_DEFAULT)
            s.add_argument('--dpi', type=int, default=200)
            s.add_argument('--delay', type=float, default=1.0, help='Seconds between requests (free-tier rate limits)')
            s.add_argument('--dry-run', action='store_true')
        if name == 'approve':
            s.add_argument(
                '--auto', action='store_true', help='Approve every auto_ok fix (global; can hit valid common words)'
            )
            s.add_argument(
                '--safe',
                action='store_true',
                help='Approve auto_ok fixes; narrow risky global ones to their pages (needs --ocr-dir)',
            )
            s.add_argument('--ocr-dir', default='')
        if name == 'scan':
            s.add_argument('--all', action='store_true', help='Verify every page, not just suspicious ones')
            s.add_argument(
                '--min-suspicious',
                type=int,
                default=8,
                help='Rare risky-conjunct words needed to select a page (median page has ~3, so 8 picks the worst ~10%%)',
            )
            s.add_argument('--max-pages', type=int, default=0)
            s.add_argument('--cache-dir', default=str(ROOT / 'data' / 'ocr-verify-cache'))
    args = parser.parse_args()
    {'scan': cmd_scan, 'transcribe': cmd_transcribe, 'review': cmd_review, 'approve': cmd_approve}[args.command](args)


if __name__ == '__main__':
    main()
