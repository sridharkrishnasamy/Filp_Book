"""
Purpose: Speech-to-text service using Faster-Whisper Small (int8 CPU) with colloquial Tamil-to-Tanglish transliteration and English translation.
Current Status: Complete with lazy model loading and unit-testable decoding/transliteration.
Updated: 2026-12-14
"""

from io import BytesIO
import os
from pathlib import Path
import re
import tempfile
import threading
from typing import Any
import wave

import numpy as np

STT_LANGUAGES: list[dict[str, str]] = [
    {"key": "ta-tanglish", "label": "Tamil -> Tanglish"},
    {"key": "tanglish-en", "label": "Tamil / Tanglish -> English"},
    {"key": "en-IN", "label": "English (India)"},
    {"key": "en-US", "label": "English (US)"},
    {"key": "ta", "label": "Tamil (தமிழ்)"},
    {"key": "hi", "label": "Hindi"},
]

LANGUAGE_CONFIGS: dict[str, dict[str, Any]] = {
    "ta-tanglish": {
        "language": "ta",
        "task": "transcribe",
        "transliterate": "tanglish",
        "prompt": None,
    },
    "tanglish-en": {
        "language": "ta",
        "task": "translate",
        "transliterate": None,
        "prompt": None,
    },
    # Alias kept for backwards compatibility
    "tanglish": {
        "language": "ta",
        "task": "translate",
        "transliterate": None,
        "prompt": None,
    },
    "en-IN": {
        "language": "en",
        "task": "transcribe",
        "transliterate": None,
        "prompt": None,
    },
    "en-US": {
        "language": "en",
        "task": "transcribe",
        "transliterate": None,
        "prompt": None,
    },
    "ta": {
        "language": "ta",
        "task": "transcribe",
        "transliterate": None,
        "prompt": None,
    },
    "hi": {
        "language": "hi",
        "task": "transcribe",
        "transliterate": None,
        "prompt": None,
    },
}

_TAMIL_VOWELS: dict[str, str] = {
    "\u0b85": "a",
    "\u0b86": "aa",
    "\u0b87": "i",
    "\u0b88": "ee",
    "\u0b89": "u",
    "\u0b8a": "oo",
    "\u0b8e": "e",
    "\u0b8f": "e",
    "\u0b90": "ai",
    "\u0b92": "o",
    "\u0b93": "o",
    "\u0b94": "au",
}

_TAMIL_VOWEL_SIGNS: dict[str, str] = {
    "\u0bbe": "aa",
    "\u0bbf": "i",
    "\u0bc0": "ee",
    "\u0bc1": "u",
    "\u0bc2": "oo",
    "\u0bc6": "e",
    "\u0bc7": "e",
    "\u0bc8": "ai",
    "\u0bca": "o",
    "\u0bcb": "o",
    "\u0bcc": "au",
}

_TAMIL_CONSONANTS_INITIAL: dict[str, str] = {
    "\u0b95": "k",
    "\u0b99": "ng",
    "\u0b9a": "s",
    "\u0b9c": "j",
    "\u0b9e": "nj",
    "\u0b9f": "t",
    "\u0ba3": "n",
    "\u0ba4": "th",
    "\u0ba8": "n",
    "\u0ba9": "n",
    "\u0baa": "p",
    "\u0bae": "m",
    "\u0baf": "y",
    "\u0bb0": "r",
    "\u0bb1": "r",
    "\u0bb2": "l",
    "\u0bb3": "l",
    "\u0bb4": "zh",
    "\u0bb5": "v",
    "\u0bb6": "sh",
    "\u0bb7": "sh",
    "\u0bb8": "s",
    "\u0bb9": "h",
}

_TAMIL_CONSONANTS_MEDIAL: dict[str, str] = {
    **_TAMIL_CONSONANTS_INITIAL,
    "\u0b95": "g",
    "\u0b9a": "s",
    "\u0b9f": "d",
    "\u0ba4": "dh",
    "\u0baa": "b",
}

_TAMIL_PULLI = "\u0bcd"
_TAMIL_AYTHAM = "\u0b83"

_NASAL_SOFTENERS = {
    ("\u0b99", "\u0b95"): ("ng", "g"),
    ("\u0b9e", "\u0b9a"): ("nj", "j"),
    ("\u0ba3", "\u0b9f"): ("n", "d"),
    ("\u0ba8", "\u0ba4"): ("n", "dh"),
    ("\u0bae", "\u0baa"): ("m", "b"),
    ("\u0ba9", "\u0bb1"): ("n", "dr"),
}

_DOUBLE_HARDENERS = {
    "\u0b95": "kk",
    "\u0b9a": "ch",
    "\u0b9f": "tt",
    "\u0ba4": "thth",
    "\u0baa": "pp",
    "\u0bb1": "ttr",
}


def _is_tamil_letter(ch: str) -> bool:
    code = ord(ch)
    return 0x0B80 <= code <= 0x0BFF


def tamil_to_tanglish(text: str) -> str:
    """Convert Unicode Tamil script into readable colloquial Tanglish while keeping English words intact."""
    if not text:
        return ""

    out: list[str] = []
    i = 0
    n = len(text)

    while i < n:
        ch = text[i]

        if ch in _TAMIL_VOWELS:
            out.append(_TAMIL_VOWELS[ch])
            i += 1
            continue

        if ch == _TAMIL_AYTHAM:
            out.append("k")
            i += 1
            continue

        if ch in _TAMIL_CONSONANTS_INITIAL:
            at_word_start = i == 0 or not _is_tamil_letter(text[i - 1])
            nxt = text[i + 1] if i + 1 < n else ""

            # Check nasal+stop or geminate consonant pairs like க்க, ந்த, ன்ற, ம்ப, ங்க, ஞ்ச
            if nxt == _TAMIL_PULLI and i + 2 < n and text[i + 2] in _TAMIL_CONSONANTS_INITIAL:
                c2 = text[i + 2]
                after_c2 = text[i + 3] if i + 3 < n else ""
                if ch == c2 and ch in _DOUBLE_HARDENERS and after_c2 != _TAMIL_PULLI:
                    sound = _DOUBLE_HARDENERS[ch]
                    if after_c2 in _TAMIL_VOWEL_SIGNS:
                        out.append(sound + _TAMIL_VOWEL_SIGNS[after_c2])
                        i += 4
                    else:
                        out.append(sound + "a")
                        i += 3
                    continue
                if (ch, c2) in _NASAL_SOFTENERS and after_c2 != _TAMIL_PULLI:
                    s1, s2 = _NASAL_SOFTENERS[(ch, c2)]
                    if after_c2 in _TAMIL_VOWEL_SIGNS:
                        out.append(s1 + s2 + _TAMIL_VOWEL_SIGNS[after_c2])
                        i += 4
                    else:
                        out.append(s1 + s2 + "a")
                        i += 3
                    continue

            if nxt == _TAMIL_PULLI:
                out.append(_TAMIL_CONSONANTS_INITIAL[ch])
                i += 2
                continue

            base = (
                _TAMIL_CONSONANTS_INITIAL[ch]
                if at_word_start
                else _TAMIL_CONSONANTS_MEDIAL[ch]
            )
            if nxt in _TAMIL_VOWEL_SIGNS:
                out.append(base + _TAMIL_VOWEL_SIGNS[nxt])
                i += 2
            else:
                out.append(base + "a")
                i += 1
            continue

        if ch in _TAMIL_VOWEL_SIGNS or ch == _TAMIL_PULLI:
            out.append(_TAMIL_VOWEL_SIGNS.get(ch, ""))
            i += 1
            continue

        out.append(ch)
        i += 1

    result = "".join(out)
    # Clean colloquial word endings (e.g. ending -aa / -ae / -u reads well already; collapse triple letters)
    result = re.sub(r"([a-z])\1\1+", r"\1\1", result, flags=re.IGNORECASE)
    return re.sub(r"\s+", " ", result).strip()


_model_lock = threading.Lock()
_whisper_model: Any = None


def get_whisper_model() -> Any:
    """Lazily initialize Faster-Whisper Small model quantized to int8 on CPU."""
    global _whisper_model
    if _whisper_model is not None:
        return _whisper_model
    with _model_lock:
        if _whisper_model is None:
            from faster_whisper import WhisperModel

            model_name = os.getenv("WHISPER_MODEL", "small")
            compute_type = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
            _whisper_model = WhisperModel(model_name, device="cpu", compute_type=compute_type)
    return _whisper_model


def is_model_loaded() -> bool:
    return _whisper_model is not None


def _wav_bytes_to_float32_16k(raw_bytes: bytes) -> tuple[np.ndarray, float]:
    """Decode PCM WAV bytes into mono 16 kHz float32 samples and compute RMS level."""
    with wave.open(BytesIO(raw_bytes), "rb") as wf:
        channels = wf.getnchannels()
        sampwidth = wf.getsampwidth()
        framerate = wf.getframerate()
        frames = wf.readframes(wf.getnframes())

    if sampwidth != 2 or not frames:
        return np.zeros(0, dtype=np.float32), 0.0

    pcm = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    if channels > 1:
        pcm = pcm.reshape(-1, channels).mean(axis=1)

    if framerate != 16000 and len(pcm) > 1:
        target_len = max(1, int(round(len(pcm) * 16000.0 / framerate)))
        x_old = np.linspace(0.0, 1.0, num=len(pcm), endpoint=False)
        x_new = np.linspace(0.0, 1.0, num=target_len, endpoint=False)
        pcm = np.interp(x_new, x_old, pcm).astype(np.float32)

    rms = float(np.sqrt(np.mean(np.square(pcm)))) if len(pcm) else 0.0
    return pcm, rms


def _apply_punctuation_option(text: str, auto_punctuate: bool) -> str:
    cleaned = re.sub(r"\s+", " ", text).strip()
    if not cleaned:
        return ""
    if not auto_punctuate:
        cleaned = re.sub(r"[.,!?;:\"'`~()\[\]{}]", "", cleaned)
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def transcribe_audio_bytes(
    raw_bytes: bytes,
    lang_key: str = "ta-tanglish",
    auto_punctuate: bool = True,
    context: str = "",
    filename: str = "chunk.wav",
) -> dict[str, Any]:
    """Transcribe (or translate / Tanglish-transliterate) uploaded audio with Faster-Whisper Small."""
    if not raw_bytes:
        raise ValueError("Audio chunk is empty")

    cfg = LANGUAGE_CONFIGS.get(lang_key, LANGUAGE_CONFIGS["ta-tanglish"])
    model = get_whisper_model()

    is_wav = raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WAVE"
    temp_path: Path | None = None
    audio_input: Any

    if is_wav:
        pcm, rms = _wav_bytes_to_float32_16k(raw_bytes)
        if len(pcm) < 2400 or rms < 0.005:
            return {
                "text": "",
                "language": lang_key,
                "detected_language": cfg["language"],
            }
        audio_input = pcm
    else:
        suffix = Path(filename or "chunk.webm").suffix or ".webm"
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(raw_bytes)
            temp_path = Path(tmp.name)
        audio_input = str(temp_path)

    prompt_parts = [p for p in (cfg.get("prompt"), context.strip()[-100:]) if p]
    initial_prompt = " ".join(prompt_parts).strip() or None

    try:
        segments, info = model.transcribe(
            audio_input,
            language=cfg["language"],
            task=cfg["task"],
            beam_size=5,
            best_of=5,
            temperature=0.0,
            vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 450},
            no_speech_threshold=0.6,
            log_prob_threshold=-1.0,
            compression_ratio_threshold=2.2,
            initial_prompt=initial_prompt,
            condition_on_previous_text=False,
        )
        raw_text = " ".join(getattr(seg, "text", "").strip() for seg in segments).strip()
        if cfg.get("transliterate") == "tanglish":
            raw_text = tamil_to_tanglish(raw_text)
        final_text = _apply_punctuation_option(raw_text, auto_punctuate)
        detected = getattr(info, "language", None) or cfg["language"]
        return {
            "text": final_text,
            "language": lang_key,
            "detected_language": detected,
        }
    finally:
        if temp_path and temp_path.exists():
            try:
                temp_path.unlink()
            except OSError:
                pass
