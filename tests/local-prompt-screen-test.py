import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("local_prompt_screen", Path(__file__).resolve().parents[1] / "scripts" / "local-prompt-screen.py")
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)

class PromptScreenTests(unittest.TestCase):
    def test_partial_results_never_allow(self):
        labels = ["unsafe"] + [f"category_{i}" for i in range(15)]
        self.assertEqual(worker.partial_decision(labels, [-1.0]*16), "review")
        self.assertEqual(worker.partial_decision(labels, [1.0]+[-1.0]*15), "block")
        self.assertEqual(worker.partial_decision(labels, [float("nan")]+[-1.0]*15), "unavailable")
        self.assertEqual(worker.partial_decision(labels, [-1.0]*15), "unavailable")
        self.assertEqual(worker.partial_decision(["other"]*16, [-1.0]*16), "unavailable")

    def test_bundle_hashes_and_exact_artifacts(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            model = root / "model"
            model.mkdir()
            files = {}
            for name in worker.REQUIRED:
                payload = name.encode()
                (model / name).write_bytes(payload)
                files[name] = hashlib.sha256(payload).hexdigest()
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"model":worker.MODEL_ID,"revision":"a"*40,"files":files}))
            self.assertEqual(worker.validate_bundle(model, manifest), "a"*40)
            (model / "unexpected.py").write_text("")
            with self.assertRaises(ValueError):
                worker.validate_bundle(model, manifest)
            (model / "unexpected.py").unlink()
            (model / "config.json").write_text("changed")
            with self.assertRaises(ValueError):
                worker.validate_bundle(model, manifest)

    def test_invalid_input_does_not_load_models(self):
        for prompt in ["", "a"*2001, None]:
            self.assertEqual(worker.screen(prompt), "unavailable")

if __name__ == "__main__":
    unittest.main()
