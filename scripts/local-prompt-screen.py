"""Offline, supplemental prompt screening. No network downloads or allow verdict."""
import hashlib
import json
import math
import os
from pathlib import Path
import re
import sys

MODEL_DIR = Path("/opt/nexus/models/prompt")
MANIFEST = Path("/opt/nexus/model-manifests/prompt.json")
MODEL_ID = "Horizon-Labs/content-safety-guard-small"
REQUIRED = {"config.json", "tokenizer.json", "tokenizer_config.json", "model.safetensors"}
OPTIONAL = {"special_tokens_map.json", "added_tokens.json"}
MAX_BYTES = 900 * 1024 * 1024
MAX_INPUT = 8192

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

def validate_bundle(directory, manifest):
    # The worker deployment must mount the separately reviewed manifest and
    # exact model files read-only; never trust a manifest from a user request.
    if directory.is_symlink() or not directory.is_dir() or manifest.is_symlink():
        raise ValueError("bundle")
    if manifest.stat().st_size > 8192:
        raise ValueError("manifest")
    data = json.loads(manifest.read_text(encoding="utf-8"))
    if data.get("model") != MODEL_ID or not re.fullmatch(r"[0-9a-f]{40}", data.get("revision", "")):
        raise ValueError("identity")
    files = data.get("files")
    if not isinstance(files, dict) or not REQUIRED <= files.keys() or not files.keys() <= REQUIRED | OPTIONAL:
        raise ValueError("files")
    if set(p.name for p in directory.iterdir()) != set(files):
        raise ValueError("unexpected files")
    size = 0
    for name, expected in files.items():
        path = directory / name
        if not isinstance(expected, str) or not re.fullmatch(r"[0-9a-f]{64}", expected) or path.is_symlink() or not path.is_file():
            raise ValueError("artifact")
        size += path.stat().st_size
        if size > MAX_BYTES or digest(path) != expected:
            raise ValueError("digest")
    return data["revision"]

def partial_decision(labels, logits):
    # This model uses independent multi-label scores. A quiet score is not
    # proof of full policy coverage or permission to generate.
    if len(labels) != 16 or len(logits) != 16 or len(set(labels)) != 16 or "unsafe" not in labels:
        return "unavailable"
    if not all(isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) for v in logits):
        return "unavailable"
    return "block" if any(v >= 0 for v in logits) else "review"

def screen(prompt):
    if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 2000:
        return "unavailable"
    revision = validate_bundle(MODEL_DIR, MANIFEST)
    # Offline environment set before importing any ML libraries.
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"
    os.environ["HF_DATASETS_OFFLINE"] = "1"
    os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
    os.environ["TOKENIZERS_PARALLELISM"] = "false"
    import torch
    from transformers import AutoTokenizer, AutoModelForSequenceClassification
    torch.set_num_threads(1)
    tokenizer = AutoTokenizer.from_pretrained(str(MODEL_DIR), local_files_only=True, trust_remote_code=False)
    model = AutoModelForSequenceClassification.from_pretrained(
        str(MODEL_DIR), local_files_only=True, trust_remote_code=False, use_safetensors=True
    ).to("cpu").eval()
    if model.config.num_labels != 16 or model.config.problem_type != "multi_label_classification":
        return "unavailable"
    # Never silently truncate prompt tokens.
    inputs = tokenizer(prompt, return_tensors="pt", truncation=False)
    if inputs["input_ids"].shape[1] > 1024:
        return "unavailable"
    labels = [str(model.config.id2label[i]).lower() for i in range(16)]
    with torch.inference_mode():
        output = model(**inputs).logits
    if tuple(output.shape) != (1, 16):
        return "unavailable"
    return partial_decision(labels, output[0].tolist())

def main():
    result = "unavailable"
    try:
        raw = sys.stdin.buffer.read(MAX_INPUT + 1)
        if len(raw) <= MAX_INPUT:
            data = json.loads(raw)
            if isinstance(data, dict) and set(data) == {"prompt"}:
                result = screen(data["prompt"])
    except Exception:
        pass
    print(json.dumps({"status": result}, separators=(",", ":")))

if __name__ == "__main__":
    main()
