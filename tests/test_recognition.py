import json
from dataclasses import replace
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from gamesub.config import Config
from gamesub.fingerprint import Match, Evidence
from gamesub.multi import AudioWindow
from gamesub.tracker import Timeline
from gta6_loc import recognition as rec, replay, server
from gta6_loc.config import UserSettings
from gta6_loc.worker import GameSubWorkerBridge


class RecognitionTests(unittest.TestCase):
    def setUp(self):
        self.cfg = Config()
        self.match = Match("recording", 5., 10., .96, 36, 3, .05)
        self.ev = Evidence(self.match)

    def test_strong_admission_checks(self):
        def qualifies(ev, fast=True):
            return rec.strong(ev, self.cfg, 10., fast=fast)
        self.assertTrue(qualifies(self.ev))
        self.assertFalse(qualifies(replace(self.ev, ambiguous=True)))
        self.assertFalse(qualifies(replace(self.ev, can_lock=False)))
        self.assertFalse(qualifies(replace(self.ev, query_view=None)))
        for changes in [dict(evidence_age=.4), dict(capture_timestamp=9), dict(runner_up=16),
                        dict(media_stereo_difference_db=12), dict(matched_hash_count=15)]:
            self.assertFalse(qualifies(Evidence(replace(self.match, **changes))))
        moderate = Evidence(replace(self.match, matched_hash_count=20))
        self.assertTrue(qualifies(moderate))
        self.assertFalse(qualifies(moderate, False))

    def test_halves_need_independent_positions(self):
        samples = np.arange(16000, dtype="float32")
        first = replace(self.match, capture_timestamp=10 - 8000/11025, offset_seconds=5 - 8000/11025)
        lib = Mock(cfg=self.cfg)
        lib.evidence.side_effect = [Evidence(first), self.ev]
        self.assertTrue(rec.verify_halves(lib, samples, 10, self.match))
        a, b = lib.evidence.call_args_list
        self.assertFalse(np.shares_memory(a.args[0], b.args[0]))
        for invalid in (replace(first, audio_id="other"), replace(first, offset_seconds=2)):
            lib.evidence.side_effect = [Evidence(invalid)]
            self.assertFalse(rec.verify_halves(lib, samples, 10, self.match))

    def channel(self, profile="balanced", name="radio"):
        resource = SimpleNamespace(config=self.cfg, id=name)
        with patch("threading.Thread.start"):
            channel = rec.AdaptiveChannel(resource, "precision", profile)
        channel.ready.set()
        return channel

    def window(self, end, quiet=False):
        samples = np.zeros(24000, dtype="float32")
        if not quiet:
            samples[::2] = .05
        return AudioWindow(samples, 11025, end, 4)

    def test_optional_work_does_not_advance_primary_schedule(self):
        ch = self.channel()
        ch.submit(self.window(10))
        ch.pending = None
        ch.processed_windows += 1
        ch.submit(self.window(10.125))
        self.assertIsNone(ch.pending)
        ch.submit(self.window(10.25))
        self.assertTrue(ch.pending[1].hud_extra_radio)
        self.assertEqual(ch.last_submitted, 10)
        ch.submit(self.window(10.5))
        self.assertEqual(ch.pending[1].end, 10.5)
        self.assertFalse(hasattr(ch.pending[1], "hud_extra_radio"))
        self.assertEqual(ch.last_submitted, 10.5)

    def test_fast_scan_suppression(self):
        ch = self.channel("fast")
        ch.last_submitted = ch.last_scan = 10
        ch.submit(self.window(10.125, quiet=True))
        self.assertIsNone(ch.pending)
        ch.published.work_ms = 100
        ch.submit(self.window(10.125))
        self.assertEqual(ch.stats["throttled"], 1)
        ch.published.work_ms = 0
        ch.published.line = Timeline("LOCKED", expires=11)
        ch.submit(self.window(10.125))
        self.assertIsNone(ch.pending)
        ch.published.line = Timeline()
        ch.submit(self.window(10.125))
        self.assertIsNotNone(ch.pending)

    def test_npc_requires_recent_real_anchor(self):
        ch = self.channel(name="npc")
        ch.last_submitted = ch.last_scan = 10
        ch.submit(self.window(10.25))
        self.assertIsNone(ch.pending)
        ch.published.conversation = dict(mode="matched", anchor_audio_id="voice")
        ch.published.line = Timeline("LOCKED", stamp=10)
        ch.submit(self.window(10.25))
        self.assertIsNotNone(ch.pending)
        ch.reset()
        self.assertEqual(ch.context_until, 0)

    def test_front_pair_rescue_only_on_clean_surround_miss(self):
        rng = np.random.default_rng(20)
        raw = rng.normal(0, .02, (12000, 6)).astype("float32")
        window = AudioWindow(raw, self.cfg.rate, 10, 63)
        stats = {"front": 0, "early": 0}
        window.hud_radio = ("fast", stats)
        lib = Mock(cfg=self.cfg, query_cache=window, audio_channel_mask=63, candidate_ttl=0)
        engine = rec.MediaEngine(lib, rec.multi.Display(), speech_channel=True)
        lib.evidence.side_effect = [Evidence(ambiguous=True)]
        engine.step(window.pcm(self.cfg), 9.75)
        self.assertEqual(lib.evidence.call_count, 1)
        lib.evidence.side_effect = [Evidence(), self.ev, Evidence()]
        engine.step(window.pcm(self.cfg), 10.)
        np.testing.assert_allclose(lib.evidence.call_args_list[2].args[0], raw[:, :2].mean(axis=1))
        self.assertEqual(stats["front"], 1)
        self.assertEqual(engine.tracker.candidate.audio_id, "recording")

    def test_weak_extra_scan_does_not_erase_pending_evidence(self):
        window = self.window(10)
        window.hud_radio = ("balanced", {})
        window.hud_extra_radio = True
        lib = Mock(cfg=self.cfg, query_cache=window, audio_channel_mask=4, candidate_ttl=0)
        lib.evidence.return_value = Evidence()
        engine = rec.MediaEngine(lib, rec.multi.Display(), speech_channel=True)
        engine.tracker.candidate = replace(self.match, capture_timestamp=9.75)
        engine.last_step = 9.75
        engine.step(window.pcm(self.cfg), 10)
        self.assertEqual(engine.last_step, 9.75)
        self.assertEqual(engine.tracker.candidate.audio_id, "recording")

    def test_fractional_frame_intervals(self):
        for rate, interval in [(44100, .125), (11025, .5), (48000, .125)]:
            cfg = replace(self.cfg, interval=interval)
            stream = rec.HudStream(cfg)
            stream.rate = rate
            stream.configure_window(cfg)
            self.assertGreaterEqual(stream.interval / rate, interval)
            self.assertLess(stream.interval / rate - interval, 1/rate)

    def test_visual_styles_do_not_restart_worker(self):
        with patch.object(server, "load_settings", return_value=UserSettings()), patch.object(server, "save_settings"):
            rt = server.LocalizationRuntime()
            with patch.object(rt.worker, "start") as restart:
                for style in ("coast", "grid", "cinema", "classic"):
                    rt.apply_settings(server.SettingsPatch(ui_style=style).model_dump(exclude_none=True))
                    self.assertEqual(rt.settings.ui_style, style)
                    self.assertEqual(rt.settings.theme, "dark")
                restart.assert_not_called()
        self.assertEqual(UserSettings(ui_style="invalid").sanitized().ui_style, "classic")

    def test_profile_validation_and_restart(self):
        self.assertEqual(UserSettings(recognition_profile="x").sanitized().recognition_profile, "precision")
        with self.assertRaises(ValueError):
            server.SettingsPatch(recognition_profile="x")
        worker = GameSubWorkerBridge()
        with patch.object(worker, "start") as start:
            worker.update_runtime_config(recognition_profile="balanced", npc_mode="completion")
            worker.update_runtime_config(recognition_profile="balanced")
            start.assert_called_once()
        self.assertEqual(worker.npc_mode, "completion")
        self.assertEqual(worker.recognition_profile, "balanced")

    def test_scoring_counts_channels_separately(self):
        truth = [dict(start=0, end=3, channel="radio", audio_id="a"),
                 dict(start=1, end=2, channel="npc", audio_id="b")]
        events = [dict(t=1, channel="radio", audio_id="a"), dict(t=1.1, channel="npc", audio_id="a")]
        result = replay.score(events, truth, 60)
        self.assertEqual(result["first_ms"], [1000, None])
        self.assertEqual(result["misses"], 1)
        self.assertEqual(result["false_per_minute"], 1)
        self.assertIsNone(replay.score([], [], 60)["median_ms"])
        with self.assertRaises(ValueError):
            replay.score(events, truth * 2, 60)

    def test_duplicate_caption_events_are_not_extra_hits(self):
        trace = replay.Onsets()
        trace.start_us = replay.qpc_clock_us()
        event = dict(type="caption", caption=dict(channels=[dict(channel="radio", audio_id="a")]))
        trace.receive(event)
        trace.receive(event)
        trace.receive({"type": "clear"})
        trace.receive(event)
        self.assertEqual(len(trace.events), 2)
        json.dumps(trace.events)
