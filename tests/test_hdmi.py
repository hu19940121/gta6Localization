"""HDMI receiver tests use only loopback and synthetic PCM."""
import socket
import threading
import unittest
from unittest.mock import Mock, patch

import numpy as np

from gta6_loc import server
from gta6_loc.config import UserSettings
from gta6_loc.hdmi import HEADER, SILENCE, TV_DEVICE, HdmiCapture, PacketBuffer, tv_address


class HdmiTests(unittest.TestCase):
    def test_tv_address(self):
        self.assertEqual(tv_address("192.168.1.12:5555"), "192.168.1.12")
        for bad in ("", "example.org", "127.0.0.1", "224.0.0.1", "8.8.8.8", "0.0.0.0", "10.0.0.1:abc"):
            with self.assertRaises(ValueError):
                tv_address(bad)

    def test_reorder_missing_duplicate_and_discontinuity(self):
        buf = PacketBuffer()
        packets = [bytes([i]) * 960 for i in range(9)]
        results = []
        for seq in (1, 0, 1, 3, 5, 2):
            results.extend(buf.push(seq, packets[seq]))
        self.assertEqual(results, [(packets[0] + packets[1] + SILENCE + packets[3], 10000)])
        self.assertEqual((buf.lost, buf.late), (1, 2))
        self.assertFalse(list(buf.push(40000, SILENCE)))
        self.assertEqual(buf.skipped, 9999)
        self.assertEqual(len(buf.pending), 1)

    def test_udp_peer_handshake_pcm_and_stop(self):
        done = threading.Event()
        received = []
        def callback(*args):
            received.append(args)
            done.set()

        c = HdmiCapture("127.0.0.1", 0, "192.168.1.7", on_pcm=callback)
        c.start()
        self.addCleanup(c.stop)
        c.wait_open()
        c.activate()
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("127.0.0.1", c.port))
            sock.settimeout(.15)
            hello = b"HDH1" + (12).to_bytes(8, "big")
            sock.send(hello)
            with self.assertRaises(socket.timeout):
                sock.recv(20)
            c.tv_ip = "127.0.0.1"  # scoped test peer
            sock.send(hello)
            sock.settimeout(2)
            self.assertEqual(sock.recv(20), b"HDK1" + hello[4:])
            pcm = np.tile(np.array([400, -800], dtype="<i2"), 240).tobytes()
            for bad in (HEADER.pack(b"HDA1", 42, 8) + pcm, HEADER.pack(b"HDA1", 12, 7) + b"x",
                        HEADER.pack(b"BAD!", 12, 100) + pcm):
                sock.send(bad)
            for seq in (0, 2, 1, 4, 3, 5):
                sock.send(HEADER.pack(b"HDA1", 12, seq) + pcm)
            self.assertTrue(done.wait(2))
            raw, frames, stamp, fmt, rms, db = received[0]
            self.assertEqual((frames, len(raw), fmt.channels, fmt.sample_rate), (960, 7680, 2, 48000))
            self.assertGreater(stamp, 0)
            self.assertGreater(rms, 0)
            self.assertLess(db, 0)
            x = np.frombuffer(raw, "<f4")
            self.assertGreater(x[0], 0)
            self.assertAlmostEqual(x[1], -2 * x[0])
            self.assertEqual(c.stats()["received"], 6)
            self.assertEqual(c.stats()["lost"], 0)
            self.assertTrue(c.stats()["connected"])
        c.stop()
        self.assertFalse(c.error)

    def test_gain_ceiling_and_silence(self):
        c = HdmiCapture("127.0.0.1", 0, "192.168.1.7", on_pcm=Mock())
        for _ in range(140):
            c._deliver(SILENCE * 4, 10000)
        self.assertEqual(c.on_pcm.call_args.args[4], 0)
        self.assertLessEqual(c.stats()["gain_db"], 24.1)
        c._deliver(np.full(1920, -32768, dtype="<i2").tobytes(), 10000)
        self.assertLessEqual(abs(np.frombuffer(c.on_pcm.call_args.args[0], "<f4")).max(), 1)

    def test_busy_udp_port_keeps_error_visible(self):
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as other:
            other.bind(("127.0.0.1", 0))
            c = HdmiCapture("127.0.0.1", other.getsockname()[1], "192.168.1.7", on_pcm=Mock())
            c.start()
            self.addCleanup(c.stop)
            with self.assertRaisesRegex(OSError, "HDMI"):
                c.wait_open()


class HdmiRuntimeTests(unittest.IsolatedAsyncioTestCase):
    async def test_restart_and_switch_with_no_windows_capture(self):
        settings = UserSettings(host="127.0.0.1", port=0, tv_ip="192.168.1.7",
                                device_index=TV_DEVICE.index, device_key=TV_DEVICE.key)
        with patch.object(server, "load_settings", return_value=settings), patch.object(
                server, "list_audio_devices", side_effect=AssertionError("unneeded WASAPI")):
            rt = server.LocalizationRuntime()
            rt.worker = Mock()
            self.addAsyncCleanup(rt.stop)
            self.assertTrue(await rt.reconnect_audio())
            self.assertEqual(rt.snapshot()["hdmi"]["ip"], settings.tv_ip)
            old = rt.capture
            self.assertTrue(await rt.reconnect_audio())
            self.assertIs(rt.capture, old)
            with patch.object(server, "save_settings"):
                rt.apply_settings({"tv_ip": "192.168.1.10"})
                self.assertEqual(rt.capture.tv_ip, "192.168.1.10")
                with self.assertRaises(server.HTTPException):
                    rt.apply_settings({"tv_ip": "bad"})
                self.assertEqual(rt.capture.tv_ip, "192.168.1.10")
