"""Receive TV HDMI on the HUD port (UDP). PCM stays in memory on the trusted LAN."""

from __future__ import annotations

import ipaddress
import math
import socket
import struct
import threading
import time

import numpy as np

from .audio import AudioCapture, AudioDeviceInfo, PcmFormat, qpc_clock_us

TV_DEVICE = AudioDeviceInfo(-2, "电视 HDMI", False, False, 2, 48000)
HEADER = struct.Struct("!4sQI")  # HDA1, session nonce, 5 ms packet number
PACKET_BYTES = 240 * 2 * 2
SILENCE = bytes(PACKET_BYTES)
BLOCK_US = 20_000


def tv_address(value: str) -> str:
    try:
        host, sep, port = value.strip().partition(":")
        if sep and not (port.isdecimal() and 0 < int(port) <= 65535):
            raise ValueError
        addr = ipaddress.IPv4Address(host)
        if any(addr in ipaddress.ip_network(net) for net in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")):
            return str(addr)
    except ValueError:
        pass
    raise ValueError("请先在「显示器悬浮窗」填写电视局域网 IPv4 地址")


class PacketBuffer:
    """Release 20 ms blocks two packets behind the high-water mark, never replay a backlog."""

    def __init__(self):
        self.pending: dict[int, bytes] = {}
        self.next_seq = 0
        self.lost = self.late = self.skipped = 0

    def push(self, seq: int, pcm: bytes):
        if seq < self.next_seq or seq in self.pending:
            self.late += 1
            return
        if seq - self.next_seq >= 24:
            target = seq - seq % 4
            self.skipped += (target - self.next_seq) // 4
            self.next_seq = target
            self.pending.clear()
        self.pending[seq] = pcm
        while seq >= self.next_seq + 5:
            block = []
            for i in range(self.next_seq, self.next_seq + 4):
                part = self.pending.pop(i, None)
                if part is None:
                    self.lost += 1
                    part = SILENCE
                block.append(part)
            self.next_seq += 4
            yield b"".join(block), (seq + 1 - self.next_seq) * 5000


class HdmiCapture(AudioCapture):
    def __init__(self, host: str, port: int, tv_ip: str, **callbacks):
        super().__init__(TV_DEVICE.index, **callbacks)
        self.host, self.port = host, port
        self.tv_ip = tv_address(tv_ip)
        self.device_name = TV_DEVICE.name
        self.pcm_format = PcmFormat(48000, 2, 3)
        self._reset = threading.Event()
        self._last_rx = 0.0
        self._packets = 0
        self._raw_db = -120.0
        self._gain = 1.0
        self._end_us = 0
        self._buffer = PacketBuffer()

    def reconnect(self, tv_ip: str):
        self.tv_ip = tv_address(tv_ip)
        self._reset.set()

    def stats(self):
        age = time.monotonic() - self._last_rx
        return {
            "connected": bool(self._last_rx and age < 1),
            "received": self._packets, "lost": self._buffer.lost, "late": self._buffer.late,
            "raw_dbfs": round(self._raw_db, 1), "gain_db": round(20 * math.log10(self._gain), 1),
            "last_packet_ms": round(age * 1000) if self._last_rx else None,
            "ip": self.tv_ip, "port": self.port,
        }

    def _deliver(self, block: bytes, lag: int):
        samples = np.frombuffer(block, dtype="<i2").astype("<f4") / 32768.0
        rms = float(np.sqrt(np.mean(samples * samples)))
        self._raw_db = 20 * math.log10(max(rms, 1e-6))
        # TV volume also affects captured samples. Limit peaks immediately, recover slowly.
        peak = float(np.max(np.abs(samples)))
        limit = min(16.0, 0.98 / max(peak, 1e-6))
        self._gain = min(limit, self._gain * 1.025)
        samples *= self._gain
        rms *= self._gain
        now = qpc_clock_us()
        end = now - lag
        if 0 < self._end_us and abs(end - self._end_us - BLOCK_US) < 80000:
            end = min(now, self._end_us + BLOCK_US)
        self._end_us = end
        self.queue_ms = (now - end) / 1000
        self.on_pcm(samples.tobytes(), 960, end - BLOCK_US, self.pcm_format, rms,
                    20 * math.log10(max(rms, 1e-6)))

    def _run(self):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as udp:
                udp.bind((self.host, self.port))
                self.port = udp.getsockname()[1]
                udp.settimeout(0.12)
                self._opened.set()
                self._activated.wait()
                self._receive(udp)
        except Exception as exc:
            self.error = f"电视 HDMI 接收失败 · {exc}"
            if self._activated.is_set() and not self._stop_event.is_set() and self.on_error:
                self.on_error(self.error)
        finally:
            self._opened.set()

    def _receive(self, udp):
        peer = session = None
        last_ack = last_idle = 0.0
        while not self._stop_event.is_set():
            now = time.monotonic()
            if self._reset.is_set():
                self._reset.clear()
                peer = session = None
                self._last_rx = 0
            if now - self._last_rx > 0.12 and now - last_idle > 0.1:
                if self.on_idle:
                    self.on_idle()
                last_idle = now
            try:
                data, source = udp.recvfrom(65535)
            except (socket.timeout, ConnectionResetError):
                continue
            if source[0] != self.tv_ip or self._stop_event.is_set():
                continue
            if len(data) == 12 and data[:4] == b"HDH1":
                peer = source
                session = int.from_bytes(data[4:], "big")
                self._buffer = PacketBuffer()
                self._gain = 1.0
                self._end_us = self._packets = 0
                self._last_rx = 0.0
                udp.sendto(b"HDK1" + data[4:], peer)
                last_ack = time.monotonic()
                continue
            if source != peer or len(data) != HEADER.size + PACKET_BYTES:
                continue
            magic, nonce, seq = HEADER.unpack_from(data)
            if magic != b"HDA1" or nonce != session:
                continue
            self._last_rx = time.monotonic()
            self._packets += 1
            if self._last_rx - last_ack >= 0.45:
                udp.sendto(b"HDK1" + data[4:12], peer)
                last_ack = self._last_rx
            old = self._buffer.skipped
            for block, lag in self._buffer.push(seq, data[HEADER.size:]):
                self._deliver(block, lag)
            self.dropped_blocks += self._buffer.skipped - old
