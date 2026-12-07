"""Offline speech signal, not complete audio safety. Run only inside isolated worker."""
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import wave

MODEL = Path("/opt/nexus/models/ggml-tiny.bin")
CLI = Path("/opt/nexus/bin/whisper-cli")
MODEL_SHA256 = "be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21"
MAX_WAV = 1000000

def wav_samples(raw):
    if not isinstance(raw, bytes) or len(raw) > MAX_WAV:
        raise ValueError("size")
    with wave.open(io.BytesIO(raw), "rb") as w:
        if (w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getcomptype()) != (1, 2, 16000, "NONE"):
            raise ValueError("format")
        n = w.getnframes()
        if not 1 <= n <= 480000 or len(w.readframes(n)) != n * 2:
            raise ValueError("samples")
        return n

def checked_model():
    if MODEL.is_symlink() or not MODEL.is_file() or MODEL.stat().st_size > 80_000_000:
        return False
    with MODEL.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest() == MODEL_SHA256

def parse_transcript(raw, n):
    if not isinstance(raw, dict) or not isinstance(raw.get("transcription"), list):
        raise ValueError("output")
    parts = raw["transcription"]
    if not 1 <= len(parts) <= 1000:
        raise ValueError("segments")
    text = []
    prior = 0
    for part in parts:
        if not isinstance(part, dict):
            raise ValueError("segment")
        offsets = part.get("offsets")
        value = part.get("text")
        if not isinstance(offsets, dict) or not isinstance(value, str):
            raise ValueError("segment")
        start, end = offsets.get("from"), offsets.get("to")
        if type(start) is not int or type(end) is not int or not prior <= start < end <= (n * 1000 // 16000 + 100):
            raise ValueError("offset")
        prior = end
        text.append(value)
    transcript = " ".join(text).strip()
    if not transcript or len(transcript) > 4000:
        raise ValueError("text")
    return transcript

def transcribe(raw):
    n = wav_samples(raw)
    if not checked_model() or CLI.is_symlink() or not CLI.is_file():
        return {"status": "unavailable", "reason": "artifact_unavailable"}
    with tempfile.TemporaryDirectory(prefix="nexus-speech-") as tmp:
        p = Path(tmp)
        (p / "input.wav").write_bytes(raw)
        subprocess.run([str(CLI), "-m", str(MODEL), "-f", str(p / "input.wav"),
                        "-l", "auto", "-t", "1", "-ng", "-oj", "-of", str(p / "result"), "-np"],
                       cwd=tmp, env={"PATH":"/usr/bin:/bin","LANG":"C","HOME":tmp},
                       stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                       check=True, timeout=30)
        result = p / "result.json"
        if not result.is_file() or result.stat().st_size > 65536:
            raise ValueError("output")
        transcript = parse_transcript(json.loads(result.read_text(encoding="utf-8")), n)
        return {"status":"transcribed","text":transcript,"moderation":"unavailable"}

def main():
    try:
        output = transcribe(sys.stdin.buffer.read(MAX_WAV + 1))
    except subprocess.TimeoutExpired:
        output = {"status":"unavailable","reason":"inference_timeout"}
    except subprocess.CalledProcessError:
        output = {"status":"unavailable","reason":"inference_failed"}
    except (ValueError, wave.Error, EOFError):
        output = {"status":"unavailable","reason":"invalid_input_or_output"}
    except Exception:
        output = {"status":"unavailable","reason":"runtime_unavailable"}
    print(json.dumps(output, ensure_ascii=False, separators=(",", ":")))

if __name__ == "__main__":
    main()
