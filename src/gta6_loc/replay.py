"""Compare HUD profiles against a local WAV in real time, without opening audio devices."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import time

import numpy as np
from scipy.io import wavfile

from .audio import PcmFormat, default_channel_mask, qpc_clock_us
from .config import GAMESUB_DIR
from .worker import GameSubWorkerBridge

PROFILES = ("precision", "balanced", "fast")


def read_audio(path):
    rate, data = wavfile.read(path)
    if data.ndim == 1:
        data = data[:, None]
    if not (6000 <= rate <= 192000 and len(data) and 1 <= data.shape[1] <= 8):
        raise ValueError("WAV 需为 6–192 kHz、1–8 声道的非空录音")
    if data.dtype.kind == "u":
        data = (data.astype("float32") - 128) / 128
    elif data.dtype.kind == "i":
        data = data.astype("float32") / float(1 << (8 * data.dtype.itemsize - 1))
    data = np.ascontiguousarray(data, dtype="<f4")
    if not np.isfinite(data).all():
        raise ValueError("录音中包含无效采样")
    channels = data.shape[1]
    return PcmFormat(rate, channels, default_channel_mask(channels)), data


def validate_labels(labels, duration):
    if not isinstance(labels, list):
        raise ValueError("标注文件应为 JSON 数组")
    previous = {}
    for row in labels:
        if (not isinstance(row, dict) or not isinstance(row.get("audio_id"), str) or not row["audio_id"]
                or not isinstance(row.get("channel"), str) or not row["channel"]
                or not all(isinstance(row.get(k), (int, float)) for k in ("start", "end"))
                or not 0 <= row["start"] < row["end"] <= duration + .001):
            raise ValueError(f"无效标注或时间超过音频范围 {row}")
        key = row["channel"], row["audio_id"]
        if row["start"] < previous.get(key, 0):
            raise ValueError("同一频道和音频 ID 的片段应按时间排列且不能重叠")
        previous[key] = row["end"]


def score(events, labels, duration):
    validate_labels(labels, duration)
    first, false = {}, 0
    for event in events:
        for i, row in enumerate(labels):
            if (row["channel"] == event["channel"] and row["audio_id"] == event["audio_id"]
                    and row["start"] <= event["t"] < row["end"]):
                first.setdefault(i, event["t"] - row["start"])
                break
        else:
            false += 1
    delays = list(first.values())
    return {
        "targets": len(labels), "hits": len(first), "misses": len(labels) - len(first),
        "false_onsets": false, "false_per_minute": round(false * 60 / duration, 3),
        "median_ms": round(float(np.median(delays)) * 1000) if delays else None,
        "p95_ms": round(float(np.percentile(delays, 95)) * 1000) if delays else None,
        "first_ms": [round(first[i] * 1000) if i in first else None for i in range(len(labels))],
    }


class Onsets:
    """Count an asset once while present, even if lyrics or wording change."""
    def __init__(self):
        self.start_us = None
        self.visible = {"caption": set(), "music": set()}
        self.events = []

    def receive(self, event):
        kind = event["type"]
        if kind == "clear":
            for group in self.visible.values():
                group.clear()
        if kind not in self.visible or self.start_us is None:
            return
        value = event.get(kind) or {}
        items = value.get("channels") or [value]
        current = {(c.get("channel") or c.get("source_kind") or kind, c["audio_id"])
                   for c in items if c.get("audio_id")}
        t = (qpc_clock_us() - self.start_us) / 1e6
        for channel, aid in sorted(current - self.visible[kind]):
            self.events.append(dict(t=t, channel=channel, audio_id=aid))
        self.visible[kind] = current


def replay(fmt, data, profile, *, gamesub_dir=GAMESUB_DIR):
    trace = Onsets()
    worker = GameSubWorkerBridge(gamesub_dir, recognition_profile=profile, on_event=trace.receive)
    worker.start()
    try:
        deadline = time.monotonic() + 90
        while (worker.resource_status["stage"] == "loading" or
               (worker.resource_status["stage"] == "ready" and not worker.metrics)) and time.monotonic() < deadline:
            time.sleep(.05)
        if worker.resource_status["stage"] != "ready" or worker.metrics.get("profile") != profile:
            raise RuntimeError(f"引擎未就绪或策略未生效 {worker.resource_status}")
        cpu = worker.metrics["cpu_seconds"]
        rate = fmt.sample_rate
        block = round(rate * .02)
        trace.start_us = qpc_clock_us()
        late_ms = 0
        for i in range(0, len(data), block):
            part = data[i:i+block]
            end_us = trace.start_us + (i + len(part)) * 1_000_000 // rate
            time.sleep(max(0, (end_us - qpc_clock_us()) / 1e6))
            late_ms = max(late_ms, (qpc_clock_us() - end_us) / 1000)
            worker.send_pcm(part.tobytes(), len(part), trace.start_us + i * 1_000_000 // rate, fmt)
            if reason := worker.failure_reason():
                raise RuntimeError(reason)
        duration = len(data) / rate
        # Let final scheduled scans finish. Late onsets are reported separately.
        time.sleep(1.05)
        if worker.failure_reason() or worker.resource_status["stage"] != "ready":
            raise RuntimeError(f"回放不完整 {worker.resource_status}")
        events = [e for e in trace.events if e["t"] < duration]
        return dict(profile=profile, events=events, late_onsets=len(trace.events)-len(events),
                    dropped_frames=worker.dropped_frames, worst_feed_delay_ms=round(late_ms, 1),
                    worker_cpu_s=round(worker.metrics["cpu_seconds"] - cpu, 3),
                    channels=worker.metrics["channels"])
    finally:
        worker.stop()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("wav", type=Path)
    parser.add_argument("--labels", type=Path)
    parser.add_argument("--profile", choices=(*PROFILES, "all"), default="all")
    parser.add_argument("--output", type=Path, help="New JSON file for timing, IDs and scores")
    args = parser.parse_args()
    if args.output and args.output.exists():
        parser.error("输出文件已存在，请选择新文件")
    fmt, data = read_audio(args.wav)
    duration = len(data) / fmt.sample_rate
    labels = None
    if args.labels:
        labels = json.loads(args.labels.read_text(encoding="utf-8-sig"))
        validate_labels(labels, duration)
    report = dict(duration_s=duration, rate=fmt.sample_rate, channels=fmt.channels, runs=[])
    for profile in PROFILES if args.profile == "all" else (args.profile,):
        result = replay(fmt, data, profile)
        if labels is not None:
            result["score"] = score(result["events"], labels, duration)
        report["runs"].append(result)
        print(json.dumps(result, ensure_ascii=False), flush=True)
    if args.output:
        with args.output.open("x", encoding="utf-8") as f:
            json.dump(report, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
