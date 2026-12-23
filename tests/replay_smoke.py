"""Optional end-to-end check. Builds a disposable one-track library and WAV."""
import json
from pathlib import Path
import socket
import sys
import tempfile
import time

import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from gamesub.config import Config
from gamesub.fingerprint import Library
from gta6_loc.hdmi import HdmiCapture, HEADER
from gta6_loc.replay import PROFILES, read_audio, replay, score


def via_hdmi(data):
    """Round-trip low-level synthetic PCM through the actual UDP capture before replay."""
    blocks = []
    capture = HdmiCapture("127.0.0.1", 0, "192.168.1.1",
                          on_pcm=lambda pcm, *_: blocks.append(np.frombuffer(pcm, "<f4")))
    capture.tv_ip = "127.0.0.1"
    capture.start()
    try:
        capture.wait_open()
        capture.activate()
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("127.0.0.1", capture.port))
            sock.settimeout(2)
            hello = b"HDH1" + (42).to_bytes(8, "big")
            sock.send(hello)
            assert sock.recv(20) == b"HDK1" + hello[4:]
            # Peak near -38 dBFS, with two trailing packets to flush the jitter buffer.
            pcm = np.pad((data * 2048).astype("<i2"), ((0, 480), (0, 0)))
            start = time.monotonic()
            for seq, packet in enumerate(pcm.reshape(-1, 240, 2)):
                time.sleep(max(0, start + seq * .005 - time.monotonic()))
                sock.send(HEADER.pack(b"HDA1", 42, seq) + packet.tobytes())
            deadline = time.monotonic() + 2
            while len(blocks) < len(data) // 960 and time.monotonic() < deadline:
                time.sleep(.01)
            assert len(blocks) * 960 == len(data), capture.stats()
            print("HDMI", capture.stats(), flush=True)
            return np.concatenate(blocks).reshape(-1, 2)
    finally:
        capture.stop()


def run(root, rate=48000, hdmi=False):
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
    if hdmi:
        data = via_hdmi(data)
    labels = [dict(channel="radio", audio_id="fixture", start=0, end=5)]
    for profile in PROFILES:
        result = replay(fmt, data, profile, gamesub_dir=root)
        summary = score(result["events"], labels, 5)
        print(profile, summary, result["channels"], flush=True)
        assert summary["hits"] == 1 and not summary["false_onsets"]
        assert result["dropped_frames"] == 0


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        if sys.argv[1:] == ["--hdmi"]:
            run(Path(directory), hdmi=True)
        else:
            run(Path(directory), int(sys.argv[1]) if len(sys.argv) > 1 else 48000)
