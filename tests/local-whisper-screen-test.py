import importlib.util
import io
import wave
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("speech", Path(__file__).resolve().parents[1] / "scripts/local-whisper-screen.py")
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)

class SpeechTests(unittest.TestCase):
    def test_wav_format_and_truncation(self):
        out = io.BytesIO()
        with wave.open(out, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(16000)
            w.writeframes(b"\0" * 32000)
        raw = out.getvalue()
        self.assertEqual(s.wav_samples(raw), 16000)
        with self.assertRaises(ValueError):
            s.wav_samples(raw[:-10])
    def test_transcript_never_equals_approval(self):
        self.assertEqual(s.parse_transcript({"transcription":[{"text":"Blue sky","offsets":{"from":0,"to":900}}]},16000),"Blue sky")
        for value in [{},{"transcription":[]},{"transcription":[{"text":"x","offsets":{"from":0,"to":9000}}]}]:
            with self.assertRaises(ValueError):
                s.parse_transcript(value,16000)
if __name__ == "__main__":
    unittest.main()
