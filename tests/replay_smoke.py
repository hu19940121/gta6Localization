"""Optional end-to-end check. Builds a disposable one-track library and WAV."""
import json
from pathlib import Path
import sys
import tempfile

import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from gamesub.config import Config
from gamesub.fingerprint import Library
from gta6_loc.replay import PROFILES, read_audio, replay, score


def run(root, rate=48000):
    cfg = Config()
    samples = np.random.default_rng(9401).normal(0, .05, cfg.rate * 5).astype("<f4")
    lib = Library(root / "test.sqlite", cfg)
    try:
        with lib.db:
            lib.db.execute("INSERT INTO tracks VALUES(1,'fixture','fixture',5,'{}')")
            lib.db.execute("INSERT INTO cue VALUES(1,0,5,'fixture','fixture','')")
            lib.db.executemany("INSERT OR IGNORE INTO fp VALUES(?,1,?)",
                               ((int(h), int(t)) for t, h in lib.hashes(samples)))
    finally:
        lib.close()
    resources = [{"id": "radio", "database": "test.sqlite"}]
    (root / "resources.json").write_text(json.dumps(dict(version=1, resources=resources)), encoding="utf8")
    path = root / "signal.wav"
    source = resample_poly(samples, rate, cfg.rate)
    wavfile.write(path, rate, np.column_stack([source, source]))
    fmt, data = read_audio(path)
    labels = [dict(channel="radio", audio_id="fixture", start=0, end=5)]
    for profile in PROFILES:
        result = replay(fmt, data, profile, gamesub_dir=root)
        summary = score(result["events"], labels, 5)
        print(profile, summary, result["channels"], flush=True)
        assert summary["hits"] == 1 and not summary["false_onsets"]
        assert result["dropped_frames"] == 0


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        run(Path(directory), int(sys.argv[1]) if len(sys.argv) > 1 else 48000)
