"""Hardware-free regression tests for Web HUD capture, recovery and fan-out."""
import asyncio
import json
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import AsyncMock, Mock, patch

import numpy as np

from gta6_loc import audio, config, server, worker
from gta6_loc.config import UserSettings


class CaptureTests(unittest.TestCase):
    def test_keep_latest_and_sanitize_before_sending(self):
        results = []

        def receive(data, *args):
            results.append(np.frombuffer(data, dtype="<f4"))
            if len(results) == 12:
                capture._stop_event.set()

        capture = audio.MultichannelAudioCapture(1, receive)
        p = Mock()
        p.get_device_info_by_index.return_value = dict(name="mock", defaultSampleRate=48000, maxInputChannels=2)

        def open_fake(**kwargs):
            for n in range(14):
                raw = np.array([n, np.inf, np.nan, 0], dtype="<f4").tobytes()
                kwargs["stream_callback"](raw, 2, None, None)
            return Mock()

        p.open.side_effect = open_fake
        with patch.object(audio.pyaudio, "PyAudio", return_value=p):
            capture.activate()
            capture._run()
        self.assertEqual(capture.error, "")
        self.assertEqual(capture.dropped_blocks, 2)
        self.assertEqual(capture.sanitized_blocks, 12)
        self.assertEqual([row[0] for row in results], list(range(2, 14)))
        self.assertTrue(np.isfinite(results).all())

    def test_credit_timeout_at_exact_limit(self):
        bridge = worker.GameSubWorkerBridge()
        bridge._proc = Mock()
        bridge._proc.poll.return_value = None
        bridge.ready = bridge.native_pcm = True
        fmt = audio.PcmFormat(48000, 2, 3)
        for _ in range(9):
            bridge.send_pcm(bytes(7680), 960, 0, fmt)
        self.assertEqual(bridge.in_flight_bytes, 61440)
        self.assertEqual(bridge.dropped_frames, 960)
        start = time.monotonic() - 8
        bridge.last_credit_ts = start
        bridge.tick_watchdog(start)
        bridge.tick_watchdog(start + 4)
        self.assertFalse(bridge.failure_reason())
        self.assertEqual(bridge.watchdog.wait, 0)
        for i in range(1, 31):
            bridge.tick_watchdog(start + 4 + i / 10)
        self.assertAlmostEqual(bridge.watchdog.wait, 3)
        self.assertIn("3 秒", bridge.failure_reason())
        bridge._handle_worker_event({"event": "credit", "bytes": 61440})
        self.assertFalse(bridge.failure_reason())

    def test_stale_and_expired_captions(self):
        bridge = worker.GameSubWorkerBridge()
        event = dict(event="caption", source="text", offset_ms=0, epoch=bridge.epoch - 1)
        bridge._handle_worker_event(event)
        self.assertIsNone(bridge.active_caption)
        with patch.object(worker, "qpc_clock_us", return_value=10000):
            bridge._handle_worker_event(dict(event, epoch=bridge.epoch, playout_us=5000, valid_until_us=11000))
        self.assertEqual(bridge.last_caption_age_ms, 5)
        self.assertEqual(bridge.prune_expired(), [{"type": "caption", "caption": None}])


class RuntimeTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        with patch.object(server, "load_settings", return_value=UserSettings(offset_ms=100)):
            self.rt = server.LocalizationRuntime()
        self.a = audio.AudioDeviceInfo(1, "A", True, True, 2, 48000)
        self.b = audio.AudioDeviceInfo(2, "B", False, False, 2, 48000)
        self.rt.worker = Mock()
        self.rt.worker.failure_reason.return_value = ""

    async def test_missing_device_rejected_without_save(self):
        with patch.object(server, "runtime", self.rt), patch.object(server, "list_audio_devices", return_value=[]), \
                patch.object(server, "save_settings") as save, self.assertRaises(server.HTTPException) as error:
            await server.api_switch_device(server.DeviceSwitchRequest(device_index=999))
        self.assertEqual(error.exception.status_code, 404)
        save.assert_not_called()

    async def test_failed_open_preserves_old_stream(self):
        old = self.rt.capture = Mock()
        with patch.object(server, "MultichannelAudioCapture") as cls, patch.object(server, "save_settings") as save:
            cls.return_value.wait_open.side_effect = OSError("busy")
            with self.assertRaises(OSError):
                await self.rt.start_capture(self.b, persist=True)
            cls.return_value.stop.assert_called_once()
        old.stop.assert_not_called()
        self.assertIs(self.rt.capture, old)
        save.assert_not_called()

    async def test_device_offsets_and_default_migration(self):
        with patch.object(server, "MultichannelAudioCapture") as cls, patch.object(server, "save_settings"):
            cls.side_effect = [Mock(device_name=d.name, pcm_format=None) for d in (self.a, self.b, self.a)]
            await self.rt.start_capture(self.a)
            self.assertEqual(self.rt.settings.offset_ms, 100)
            self.assertIsNone(self.rt.settings.device_index)
            self.rt.apply_settings({"offset_ms": 350})
            await self.rt.start_capture(self.b, persist=True)
            self.assertEqual(self.rt.settings.offset_ms, 0)
            self.rt.apply_settings({"offset_ms": -50})
            await self.rt.start_capture(self.a, persist=True)
            self.assertEqual(self.rt.settings.offset_ms, 350)
            self.assertEqual(self.rt.settings.device_offsets[self.b.key], -50)

    async def test_offset_survives_restart_and_index_change(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(config, "SETTINGS_PATH", Path(tmp) / "hud.json"), \
                patch.object(server, "MultichannelAudioCapture") as cls:
            cls.side_effect = [Mock(device_name="A", pcm_format=None), Mock(device_name="A", pcm_format=None)]
            await self.rt.start_capture(self.a, persist=True)
            self.rt.apply_settings({"offset_ms": -250})
            rt = server.LocalizationRuntime()
            rt.worker = Mock()
            moved = audio.AudioDeviceInfo(7, "A", True, False, 2, 48000)
            with patch.object(server, "list_audio_devices", return_value=[self.b, moved]):
                self.assertTrue(await rt.reconnect_audio())
            self.assertEqual(rt.active_device_index, 7)
            self.assertEqual(rt.settings.offset_ms, -250)

    async def test_failed_save_keeps_previous_device(self):
        old = self.rt.capture = Mock()
        with patch.object(server, "MultichannelAudioCapture") as cls, \
                patch.object(server, "save_settings", side_effect=OSError("disk full")):
            cls.return_value.device_name = self.b.name
            with self.assertRaises(OSError):
                await self.rt.start_capture(self.b, persist=True)
            cls.return_value.stop.assert_called_once()
        self.assertIs(self.rt.capture, old)
        self.assertIsNone(self.rt.settings.device_index)
        old.stop.assert_not_called()

    async def test_credit_backoff_and_healthy_reset(self):
        rt = self.rt
        rt.worker.failure_reason.return_value = worker.CREDIT_TIMEOUT
        now = time.monotonic()
        for delay in (5, 15, 30):
            self.assertFalse(rt.recovery_due(now))
            self.assertFalse(rt.recovery_due(now + delay - .1))
            now += delay
            with patch.object(server, "time", Mock(monotonic=Mock(return_value=now))):
                await rt.recover()
        self.assertEqual(rt.restarts, 3)
        self.assertFalse(rt.recovery_due(now + 180))
        rt.worker.failure_reason.return_value = ""
        rt.worker.healthy_since = now
        rt.worker.last_credit_ts = now + 60
        self.assertFalse(rt.recovery_due(now + 60))
        self.assertEqual(rt._credit_retries, 0)

    async def test_worker_recovery_limited(self):
        self.rt.worker.failure_reason.return_value = "stuck"
        for _ in range(5):
            self.rt._retry_at = 0
            await self.rt.recover()
        self.assertEqual(self.rt.worker.start.call_count, 3)
        self.assertEqual(self.rt.restarts, 3)

    async def test_slow_client_and_meter_opt_out(self):
        slow, fast, tv = [Mock(query_params={}, close=AsyncMock()) for _ in range(3)]
        tv.query_params = {"meter": "0"}
        queues = self.rt.clients = {ws: asyncio.Queue(3) for ws in (slow, fast, tv)}
        for _ in range(3):
            queues[slow].put_nowait("x")
        self.rt.broadcast({"type": "meter"})
        self.assertTrue(queues[tv].empty())
        self.rt.broadcast({"type": "clear"})
        await asyncio.sleep(0)
        slow.close.assert_awaited_once()
        self.assertNotIn(slow, queues)
        self.assertEqual(json.loads(queues[tv].get_nowait())["type"], "clear")
        self.assertEqual(queues[fast].qsize(), 2)

    async def test_ordered_history(self):
        for n in range(401):
            self.rt._record_history({"original": str(n)})
        self.assertEqual(len(self.rt.history), 150)
        self.assertFalse(self.rt._record_history({"original": "400"}))
        self.assertTrue(self.rt._record_history({"original": "0"}))
