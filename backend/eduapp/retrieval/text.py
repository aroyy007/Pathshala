"""Unicode-safe text normalisation and tokenisation shared by indexing and search."""

import re
import unicodedata


def normalize(text):
    return re.sub(r'[ \t]+', ' ', unicodedata.normalize('NFC', text)).strip()


def tokens(text):
    """Split into word tokens. Python's \\w drops combining marks, so keep L/M/N categories explicitly."""
    result = []
    word = ''
    for char in normalize(text).casefold():
        if unicodedata.category(char)[0] in 'LMN':
            word += char
        elif word:
            result.append(word)
            word = ''
    if word:
        result.append(word)
    return result
