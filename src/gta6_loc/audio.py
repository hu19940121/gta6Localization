"""Windows WASAPI Loopback & input audio capture preserving native multichannel float32 PCM."""

from __future__ import annotations

from dataclasses import dataclass
import math
import queue
import threading
import time
from typing import Callable

import numpy as np
import pyaudiowpatch as pyaudio


def qpc_clock_us() -> int:
    """Monotonic microsecond clock matching GameSub veyra_worker._clock_us() on Windows."""
    return time.perf_counter_ns() // 1000


def default_channel_mask(channels: int) -> int:
    """Return a valid WAVEFORMATEXTENSIBLE speaker mask with exactly `channels` set bits."""
    presets = {
        1: 0x4,      # FC
        2: 0x3,      # FL | FR
        3: 0x7,      # FL | FR | FC
        4: 0x33,     # FL | FR | BL | BR
        5: 0x37,     # FL | FR | FC | BL | BR
        6: 0x3F,     # 5.1: FL | FR | FC | LFE | BL | BR
        7: 0x13F,    # 6.1
        8: 0x63F,    # 7.1: FL | FR | FC | LFE | BL | BR | SL | SR
    }
    return presets.get(channels, (1 << channels) - 1)


@dataclass
class AudioDeviceInfo:
    index: int
    name: str
    is_loopback: bool
    is_default: bool
    channels: int
    sample_rate: int

    @property
    def key(self) -> str:
        return ("loopback:" if self.is_loopback else "input:") + self.name


def list_audio_devices() -> list[AudioDeviceInfo]:
    """List Windows WASAPI loopback devices (system/capture playback) and WASAPI inputs."""
    devices: list[AudioDeviceInfo] = []
    p = pyaudio.PyAudio()
    try:
        try:
            wasapi_info = p.get_host_api_info_by_type(pyaudio.paWASAPI)
            wasapi_idx = wasapi_info["index"]
            default_out_idx = wasapi_info.get("defaultOutputDevice", -1)
            default_in_idx = wasapi_info.get("defaultInputDevice", -1)
            default_out_name = (
                str(p.get_device_info_by_index(default_out_idx)["name"])
                if default_out_idx >= 0
                else ""
            )
        except OSError:
            wasapi_idx = -1
            default_out_name = ""
            default_in_idx = -1

        if wasapi_idx >= 0:
            for dev in p.get_loopback_device_info_generator():
                channels = int(dev.get("maxInputChannels", 0))
                if channels <= 0:
                    continue
                name = str(dev["name"])
                is_default = bool(default_out_name and default_out_name in name)
                devices.append(
                    AudioDeviceInfo(
                        index=int(dev["index"]),
                        name=name,
                        is_loopback=True,
                        is_default=is_default,
                        channels=channels,
                        sample_rate=int(dev["defaultSampleRate"]),
                    )
                )

        for i in range(p.get_device_count()):
            dev = p.get_device_info_by_index(i)
            if dev.get("isLoopbackDevice", False):
                continue
            channels = int(dev.get("maxInputChannels", 0))
            if channels <= 0:
                continue
            if wasapi_idx >= 0 and dev.get("hostApi") != wasapi_idx:
                continue
            devices.append(
                AudioDeviceInfo(
                    index=int(dev["index"]),
                    name=str(dev["name"]),
                    is_loopback=False,
                    is_default=(int(dev["index"]) == default_in_idx),
                    channels=channels,
                    sample_rate=int(dev["defaultSampleRate"]),
                )
            )
    finally:
        p.terminate()

    devices.sort(key=lambda d: (not d.is_loopback, not d.is_default, d.index))
    return devices


def get_default_device_index(devices: list[AudioDeviceInfo] | None = None) -> int | None:
    if devices is None:
        devices = list_audio_devices()
    for d in devices:
        if d.is_loopback and d.is_default:
            return d.index
    for d in devices:
        if d.is_loopback:
            return d.index
    return devices[0].index if devices else None


@dataclass(frozen=True)
class PcmFormat:
    sample_rate: int
    channels: int
    channel_mask: int


class AudioCapture:
    """Shared two-phase open/activate lifecycle for local and LAN sources."""

    def __init__(
        self,
        device_index: int,
        on_pcm: Callable[[bytes, int, int, PcmFormat, float, float], None],
        on_idle: Callable[[], None] | None = None,
        on_error: Callable[[str], None] | None = None,
    ) -> None:
        self.device_index = device_index
        self.on_pcm = on_pcm
        self.on_idle = on_idle
        self.on_error = on_error
        self._stop_event = threading.Event()
        self._thread: threading.Thread | None = None
        self._opened = threading.Event()
        self._activated = threading.Event()
        self.error = ""
        self.sanitized_blocks = 0
        self.queue_ms = 0.0
        self.device_name: str = ""
        self.pcm_format: PcmFormat | None = None
        self.dropped_blocks: int = 0

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop_event.clear()
        self._thread = threading.Thread(target=self._run, name="GameSubAudioCapture", daemon=True)
        self._thread.start()

    def wait_open(self, timeout: float = 4.0) -> None:
        if not self._opened.wait(timeout):
            raise TimeoutError("打开音频设备超时")
        if self.error:
            raise OSError(self.error)

    def activate(self) -> None:
        self._activated.set()

    def stop(self) -> None:
        self._stop_event.set()
        self._activated.set()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=2.0)
        self._thread = None

    def _run(self) -> None:
        raise NotImplementedError


class MultichannelAudioCapture(AudioCapture):
    """Captures native multichannel float32 PCM for GameSub VASR protocol 2."""

    def _run(self) -> None:
        self._queue: queue.Queue[tuple[bytes, int, int]] = queue.Queue(maxsize=12)
        p = stream = None
        try:
            p = pyaudio.PyAudio()
            dev = p.get_device_info_by_index(self.device_index)
            self.device_name = str(dev["name"])
            src_rate = int(dev["defaultSampleRate"])
            src_channels = max(1, int(dev["maxInputChannels"]))
            out_channels = min(8, src_channels)
            fmt = PcmFormat(
                sample_rate=src_rate,
                channels=out_channels,
                channel_mask=default_channel_mask(out_channels),
            )
            self.pcm_format = fmt

            # ~20ms callback block; always sliced downstream into <= 16384-byte VASR frames.
            frames_per_buffer = max(256, int(round(src_rate * 0.02)))

            def callback(in_data, frame_count, time_info, status):
                if in_data and frame_count > 0:
                    stamp_us = qpc_clock_us()
                    try:
                        self._queue.put_nowait((in_data, int(frame_count), stamp_us))
                    except queue.Full:
                        # One callback producer. Keep the newest audio under backpressure.
                        try:
                            self._queue.get_nowait()
                            self.dropped_blocks += 1
                        except queue.Empty:
                            pass
                        self._queue.put_nowait((in_data, int(frame_count), stamp_us))
                return (None, pyaudio.paContinue)

            stream = p.open(
                format=pyaudio.paFloat32,
                channels=src_channels,
                rate=src_rate,
                input=True,
                input_device_index=self.device_index,
                frames_per_buffer=frames_per_buffer,
                stream_callback=callback,
                start=False,
            )
            stream.start_stream()
            self._opened.set()
            # The old device can continue until the new stream opens successfully.
            self._activated.wait()

            last_end_us: int | None = None

            while not self._stop_event.is_set():
                try:
                    raw, frame_count, captured_end_us = self._queue.get(timeout=0.12)
                except queue.Empty:
                    if not stream.is_active():
                        raise OSError("音频流已停止，正在重新连接")
                    if self.on_idle:
                        self.on_idle()
                    continue

                self.queue_ms = max(0, qpc_clock_us() - captured_end_us) / 1000
                if self.queue_ms > 240:
                    self.dropped_blocks += 1
                    continue
                samples = np.frombuffer(raw, dtype="<f4")
                expected_len = frame_count * src_channels
                if samples.size < expected_len:
                    continue
                if samples.size > expected_len:
                    samples = samples[:expected_len]

                clean = np.isfinite(samples).all()
                if not clean:
                    self.sanitized_blocks += 1
                    samples = np.nan_to_num(samples, nan=0.0, posinf=0.0, neginf=0.0).astype("<f4", copy=False)

                if src_channels > out_channels:
                    samples = samples.reshape(frame_count, src_channels)[:, :out_channels].reshape(-1)
                    payload = np.ascontiguousarray(samples, dtype="<f4").tobytes()
                else:
                    payload = raw if clean and samples.size * 4 == len(raw) else samples.tobytes()

                rms = float(np.sqrt(np.mean(samples * samples))) if samples.size else 0.0
                dbfs = 20.0 * math.log10(max(rms, 1e-6))

                dur_us = frame_count * 1_000_000 // src_rate
                measured_start_us = captured_end_us - dur_us
                if last_end_us is not None and abs(measured_start_us - last_end_us) <= 80_000:
                    playout_us = last_end_us
                else:
                    playout_us = measured_start_us
                # Never emit a block whose end is in the future relative to worker QPC clock.
                now_us = qpc_clock_us()
                if playout_us + dur_us > now_us:
                    playout_us = now_us - dur_us
                if last_end_us is not None and playout_us + dur_us <= last_end_us:
                    playout_us = last_end_us
                last_end_us = playout_us + dur_us

                self.on_pcm(payload, frame_count, playout_us, fmt, rms, dbfs)

        except Exception as exc:
            self.error = f"音频采集出错: {exc}"
            if self._activated.is_set() and not self._stop_event.is_set() and self.on_error:
                self.on_error(self.error)
        finally:
            self._opened.set()
            if stream is not None:
                try:
                    stream.stop_stream()
                    stream.close()
                except Exception:
                    pass
            if p is not None:
                p.terminate()
