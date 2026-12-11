"""Shared Gemini transport: send one structured-output request and return the parsed JSON the model produced."""

import base64
import io
import json
import os
import re
import time
import wave

import httpx

from ..config import GEMINI_MODEL, GEMINI_TTS_MODEL
from .errors import ProviderError

UNAVAILABLE_RETRIES = 2


def call_json(system_prompt, user_payload, schema, max_tokens=4096, timeout=25, model=None):
    key = os.getenv('GEMINI_API_KEY')
    if not key:
        raise ProviderError('Gemini is not configured. Add the backend API key.', 503)
    body = {
        'systemInstruction': {'parts': [{'text': system_prompt}]},
        'contents': [{'role': 'user', 'parts': [{'text': json.dumps(user_payload, ensure_ascii=False)}]}],
        'generationConfig': {
            'responseMimeType': 'application/json',
            'responseSchema': schema,
            'maxOutputTokens': max_tokens,
        },
    }
    try:
        for attempt in range(UNAVAILABLE_RETRIES + 1):
            response = httpx.post(
                f'https://generativelanguage.googleapis.com/v1beta/models/{model or GEMINI_MODEL}:generateContent',
                headers={'x-goog-api-key': key},
                json=body,
                timeout=httpx.Timeout(timeout, connect=8),
            )
            if response.status_code != 503 or attempt == UNAVAILABLE_RETRIES:
                break
            time.sleep(4 * (attempt + 1))  # Gemini's brief "high demand" spikes usually clear within seconds
    except httpx.TimeoutException:
        raise ProviderError('The answer service took too long. Please try again.', 504) from None
    except httpx.HTTPError:
        raise ProviderError('The answer service could not be reached.') from None
    if response.status_code != 200:
        if response.status_code == 429:
            raise ProviderError('Gemini quota or rate limit reached. Check your API plan or try later.', 429)
        if response.status_code in (401, 403):
            raise ProviderError('Gemini rejected the backend credential. Update it in the environment file.', 503)
        raise ProviderError('The answer service returned an error. Please try again.')
    try:
        parts = response.json()['candidates'][0]['content']['parts']
        return json.loads(''.join(p.get('text', '') for p in parts if not p.get('thought')))
    except (KeyError, IndexError, TypeError, ValueError):
        raise ProviderError('The answer could not be verified. Please rephrase and try again.') from None


def call_tts(turns, voices, timeout=120):
    """Speak a short multi-speaker script. `turns` is [(speaker, text)], `voices` maps speaker -> prebuilt voice.
    Returns (pcm_bytes, sample_rate): 16-bit mono PCM."""
    key = os.getenv('GEMINI_API_KEY')
    if not key:
        raise ProviderError('Gemini is not configured. Add the backend API key.', 503)
    body = {
        'contents': [{'parts': [{'text': text, 'speech_metadata': {'speaker': speaker}} for speaker, text in turns]}],
        'generationConfig': {
            'responseModalities': ['AUDIO'],
            'speechConfig': {
                'multiSpeakerVoiceConfig': {
                    'speakerVoiceConfigs': [
                        {'speaker': s, 'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': v}}}
                        for s, v in voices.items()
                    ]
                }
            },
        },
    }
    try:
        response = httpx.post(
            f'https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_TTS_MODEL}:generateContent',
            headers={'x-goog-api-key': key},
            json=body,
            timeout=httpx.Timeout(timeout, connect=8),
        )
    except httpx.TimeoutException:
        raise ProviderError('The audio service took too long. Please try again.', 504) from None
    except httpx.HTTPError:
        raise ProviderError('The audio service could not be reached.') from None
    if response.status_code == 429:
        raise ProviderError('Gemini quota or rate limit reached. Check your API plan or try later.', 429)
    if response.status_code != 200:
        raise ProviderError('The audio service returned an error. Please try again.')
    try:
        inline = response.json()['candidates'][0]['content']['parts'][0]['inlineData']
        return pcm_from(inline.get('mimeType', ''), base64.b64decode(inline['data']))
    except (KeyError, IndexError, TypeError, ValueError, wave.Error, EOFError):
        raise ProviderError('The audio could not be produced. Please try again.') from None


def pcm_from(mime, data):
    """Normalise the model's audio (a WAV file, or raw `audio/L16;rate=N` PCM) to (pcm, sample_rate)."""
    if data[:4] == b'RIFF':
        with wave.open(io.BytesIO(data)) as source:
            if source.getsampwidth() != 2 or source.getnchannels() != 1:
                raise ValueError('Unexpected audio format')
            return source.readframes(source.getnframes()), source.getframerate()
    match = re.search(r'rate=(\d+)', mime)
    if 'L16' not in mime or not match:
        raise ValueError('Unexpected audio format')
    return data, int(match.group(1))
