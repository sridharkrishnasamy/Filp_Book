"""
Purpose: Tests for Faster-Whisper Small STT router, colloquial Tamil-to-Tanglish transliteration, and English translation.
Current Status: Complete and verified with pytest.
Updated: 2026-12-14
"""

from io import BytesIO
import math
import struct
import wave

import app.services.stt as stt_service


def _make_wav_bytes(freq_hz: float = 440.0, duration_s: float = 0.6, amp: int = 8000) -> bytes:
    rate = 16000
    n_samples = int(rate * duration_s)
    buf = BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(rate)
        frames = bytearray()
        for i in range(n_samples):
            val = int(amp * math.sin(2 * math.pi * freq_hz * i / rate)) if amp else 0
            frames += struct.pack("<h", val)
        wf.writeframes(bytes(frames))
    return buf.getvalue()


class _FakeSegment:
    def __init__(self, text: str):
        self.text = text


class _FakeInfo:
    def __init__(self, language: str):
        self.language = language


class _FakeWhisperModel:
    def __init__(self):
        self.calls = []

    def transcribe(self, audio, **kwargs):
        self.calls.append((audio, kwargs))
        if kwargs.get("task") == "translate":
            return [_FakeSegment("Let us go to office now.")], _FakeInfo("ta")
        if kwargs.get("language") == "ta":
            return [_FakeSegment("நான் இன்னைக்கு office போறேன்.")], _FakeInfo("ta")
        return [_FakeSegment("Hello, morning coffee.")], _FakeInfo(kwargs.get("language", "en"))


def test_tamil_to_tanglish_transliteration():
    assert (
        stt_service.tamil_to_tanglish("நான் இன்னைக்கு office போறேன், நன்றி!")
        == "naan innaikku office poren, nandri!"
    )
    assert stt_service.tamil_to_tanglish("வணக்கம்") == "vanakkam"


def test_stt_status_and_transcribe_tanglish(client, monkeypatch):
    st = client.get("/api/stt/status")
    assert st.status_code == 200
    assert st.json()["model"] == "small"
    keys = [item["key"] for item in st.json()["languages"]]
    assert "ta-tanglish" in keys
    assert "tanglish-en" in keys
    assert "en-IN" in keys

    # Empty upload rejected
    empty_res = client.post(
        "/api/stt/transcribe",
        files={"file": ("chunk.wav", b"", "audio/wav")},
    )
    assert empty_res.status_code == 400

    fake = _FakeWhisperModel()
    monkeypatch.setattr(stt_service, "get_whisper_model", lambda: fake)

    wav = _make_wav_bytes()

    # Default Tamil -> Tanglish transliterates Tamil speech into Tanglish while keeping English words
    res_tt = client.post(
        "/api/stt/transcribe",
        files={"file": ("chunk.wav", wav, "audio/wav")},
        data={"language": "ta-tanglish", "auto_punctuate": "true"},
    )
    assert res_tt.status_code == 200
    assert res_tt.json()["text"] == "naan innaikku office poren."
    assert fake.calls[-1][1]["language"] == "ta"
    assert fake.calls[-1][1]["task"] == "transcribe"

    # Tamil / Tanglish -> English translation
    res_te = client.post(
        "/api/stt/transcribe",
        files={"file": ("chunk.wav", wav, "audio/wav")},
        data={"language": "tanglish-en", "auto_punctuate": "true"},
    )
    assert res_te.status_code == 200
    assert res_te.json()["text"] == "Let us go to office now."
    assert fake.calls[-1][1]["language"] == "ta"
    assert fake.calls[-1][1]["task"] == "translate"

    # English (India) transcription
    res_en = client.post(
        "/api/stt/transcribe",
        files={"file": ("chunk.wav", wav, "audio/wav")},
        data={"language": "en-IN", "auto_punctuate": "true"},
    )
    assert res_en.status_code == 200
    assert res_en.json()["text"] == "Hello, morning coffee."

    # Auto-punctuate disabled strips punctuation
    res_nopunct = client.post(
        "/api/stt/transcribe",
        files={"file": ("chunk.wav", wav, "audio/wav")},
        data={"language": "en-IN", "auto_punctuate": "false"},
    )
    assert res_nopunct.status_code == 200
    assert res_nopunct.json()["text"] == "Hello morning coffee"

    # Silence chunk returns empty text without calling model
    silence = _make_wav_bytes(amp=0)
    prev_len = len(fake.calls)
    res_sil = client.post(
        "/api/stt/transcribe",
        files={"file": ("silence.wav", silence, "audio/wav")},
    )
    assert res_sil.status_code == 200
    assert res_sil.json()["text"] == ""
    assert len(fake.calls) == prev_len
