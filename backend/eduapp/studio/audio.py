"""Audio overview: turn a verified two-host script into one spoken file."""

import io
import shutil
import subprocess
import wave

from ..generation import ProviderError
from ..generation.client import call_tts

VOICES = {'A': 'Kore', 'B': 'Puck'}
TURNS_PER_REQUEST = 8  # short requests keep each call fast and let a failed part be retried on its own


def speak(turns):
    """Return (pcm, sample_rate) for the whole script."""
    pcm, rate = b'', None
    for start in range(0, len(turns), TURNS_PER_REQUEST):
        chunk = [(t['speaker'], t['text']) for t in turns[start : start + TURNS_PER_REQUEST]]
        part, part_rate = call_tts(chunk, VOICES)
        if rate not in (None, part_rate):
            raise ProviderError('The audio could not be produced. Please try again.')
        pcm, rate = pcm + part, part_rate
    return pcm, rate


def encode(pcm, rate, path_without_suffix):
    """Write the audio next to `path_without_suffix`; MP3 when ffmpeg exists (about 10x smaller), else WAV."""
    wav = io.BytesIO()
    with wave.open(wav, 'wb') as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(pcm)
    path_without_suffix.parent.mkdir(parents=True, exist_ok=True)
    ffmpeg = shutil.which('ffmpeg')
    if ffmpeg:
        target = path_without_suffix.with_suffix('.mp3')
        done = subprocess.run(
            [ffmpeg, '-loglevel', 'error', '-y', '-f', 'wav', '-i', 'pipe:0', '-ac', '1', '-b:a', '48k', str(target)],
            input=wav.getvalue(),
            capture_output=True,
            timeout=120,
        )
        if done.returncode == 0:
            return target
    target = path_without_suffix.with_suffix('.wav')
    target.write_bytes(wav.getvalue())
    return target
