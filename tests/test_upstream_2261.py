"""Offline regression tests for Veyra-LocalizationPlus v2.2.6.1 (816897cd) integration."""
from __future__ import annotations

from contextlib import closing
from dataclasses import replace
import json
from pathlib import Path
import sqlite3
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

import numpy as np
from scipy.ndimage import median_filter

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from gamesub import music, native_compat, npc_native, resources
from gamesub.config import Config
from gamesub.fingerprint import Evidence, Library, Match
from gamesub.mission_lyrics import MissionLyrics
from gamesub.multi import AudioWindow
from gamesub.police_metadata import (
    LOCATION_TTL_SEC,
    MOBILITY_TTL_SEC,
    PERSON_TTL_SEC,
    PURSUIT_IDLE_SEC,
    PoliceState,
)
from gamesub.tracker import Timeline
from gta6_loc import recognition as rec, server
from gta6_loc.config import UserSettings, load_settings, save_settings
from gta6_loc.worker import (
    GameSubWorkerBridge,
    inspect_setup_warnings,
    list_installed_languages,
    probe_native_compat,
)


class PoliceExpiryTests(unittest.TestCase):
    def test_idle_timeout_and_per_fact_ttls(self):
        state = PoliceState()
        state.apply(
            {
                "confirmed": True,
                "channel": "police_unified",
                "asset_id": "a1",
                "updatedAt": 10.0,
                "startedAt": 10.0,
                "occurrence": 1,
                "updates": {
                    "visual": {"state": "lost"},
                    "location": {"place": "华盛顿海滩", "placeLabelEn": "Washington Beach", "source": "witness", "role": "reported"},
                    "mobility": {"mode": "car", "model": "跑车", "modelEn": "Sports Car", "modelKey": "sports car", "colorKey": "red"},
                    "appearance": {"description": "短发", "descriptionEn": "Short hair", "subjectId": "suspect_a"},
                    "deployment": {"unit": "空中单位", "stage": "en_route"},
                },
            }
        )
        snap = state.snapshot()
        self.assertIsNotNone(snap)
        self.assertEqual(snap["deployments"][0]["unitId"], "air_unit")
        self.assertEqual(snap["location"]["placeLabelEn"], "Washington Beach")

        # Keep pursuit alive with periodic visual pings (< 120s apart) while individual clues age out.
        state.apply(
            {
                "confirmed": True,
                "channel": "police_unified",
                "asset_id": "a1b",
                "updatedAt": 70.0,
                "startedAt": 70.0,
                "occurrence": 10,
                "updates": {"visual": {"state": "visual"}},
            }
        )
        state.apply(
            {
                "confirmed": True,
                "channel": "police_unified",
                "asset_id": "a2",
                "updatedAt": 10.0 + LOCATION_TTL_SEC + 1,
                "startedAt": 10.0 + LOCATION_TTL_SEC + 1,
                "occurrence": 2,
                "updates": {"visual": {"state": "lost"}},
            }
        )
        snap = state.snapshot()
        self.assertNotIn("location", snap)
        self.assertIn("mobility", snap)
        self.assertIn("appearance", snap)

        # Mobility expires at 180s while appearance remains until 300s.
        state.apply(
            {
                "confirmed": True,
                "channel": "police_unified",
                "asset_id": "a3",
                "updatedAt": 10.0 + MOBILITY_TTL_SEC + 1,
                "startedAt": 10.0 + MOBILITY_TTL_SEC + 1,
                "occurrence": 3,
                "updates": {"visual": {"state": "visual"}},
            }
        )
        snap = state.snapshot()
        self.assertNotIn("mobility", snap)
        self.assertIn("appearance", snap)

        # Ping at t=260s so pursuit stays active until t=311s where appearance expires at 300s.
        state.apply(
            {
                "confirmed": True,
                "channel": "police_unified",
                "asset_id": "a3b",
                "updatedAt": 260.0,
                "startedAt": 260.0,
                "occurrence": 30,
                "updates": {"visual": {"state": "lost"}},
            }
        )
        state.apply(
            {
                "confirmed": True,
                "channel": "police_unified",
                "asset_id": "a4",
                "updatedAt": 10.0 + PERSON_TTL_SEC + 1,
                "startedAt": 10.0 + PERSON_TTL_SEC + 1,
                "occurrence": 4,
                "updates": {"visual": {"state": "visual"}},
            }
        )
        self.assertNotIn("appearance", state.snapshot())

        # 120s of silence resets the entire incident.
        reason = state.expire(10.0 + PERSON_TTL_SEC + 1 + PURSUIT_IDLE_SEC)
        self.assertEqual(reason, "idle_timeout")
        self.assertIsNone(state.snapshot())


class NativeFallbackTests(unittest.TestCase):
    def test_time_median21_falls_back_when_export_missing_or_dll_absent(self):
        rng = np.random.default_rng(7)
        spec = rng.normal(size=(16, 40)).astype(np.float64)
        expected = median_filter(spec, size=(1, 21), mode="nearest")
        with patch.object(native_compat, "_load_library", return_value=None):
            np.testing.assert_allclose(native_compat.time_median21(spec), expected)
        old_dll = SimpleNamespace()  # Lacks gs_time_median21
        with patch.object(native_compat, "_load_library", return_value=old_dll):
            np.testing.assert_allclose(native_compat.time_median21(spec), expected)

    def test_packed_probe_returns_none_without_export(self):
        with patch.object(npc_native, "_backend", return_value=SimpleNamespace()):
            self.assertIsNone(npc_native.packed_probe(SimpleNamespace(), {}, 4, -1))

    def test_probe_native_compat_missing_dir(self):
        with tempfile.TemporaryDirectory() as tmp:
            with patch.dict("os.environ", {"GAMESUB_COMPAT_LIBRARY": "", "GAMESUB_STREAM_NATIVE_DLL": ""}):
                info = probe_native_compat(Path(tmp))
        self.assertFalse(info["loaded"])
        self.assertTrue(info["fallback_active"])
        self.assertIn("降级", info["error"])


class ThreeTierUpstreamCompatTests(unittest.TestCase):
    def test_hud_stream_rounds_focus_interval_up(self):
        cfg = Config(interval=0.25)
        stream = rec.HudStream(cfg)
        stream.rate = 44100
        stream.configure_window(cfg)
        self.assertGreaterEqual(stream.focus_interval / stream.rate, 0.125)
        self.assertLess(stream.focus_interval / stream.rate - 0.125, 1 / stream.rate)

    def test_adaptive_channel_respects_mission_waiting_and_media_check(self):
        cfg = Config(interval=0.5, warmup=1.0)
        resource = SimpleNamespace(config=cfg, id="music")
        with patch("threading.Thread.start"):
            ch = rec.AdaptiveChannel(resource, "precision", "fast")
        ch.ready.set()
        samples = np.full(24000, 0.05, dtype="float32")
        samples[::2] = -0.05
        ch.last_submitted = ch.last_scan = 10.0

        # When mission_waiting is active, AdaptiveChannel must not enqueue hud_extra_music.
        ch.mission_waiting = True
        ch.submit(AudioWindow(samples, 11025, 10.25, 3))
        self.assertTrue(ch.focus_pending)
        self.assertFalse(hasattr(ch.pending[1], "hud_extra_music"))

        # Clear pending and test media_due -> media_check is preserved without extra tag.
        ch.pending = None
        ch.focus_pending = False
        ch.mission_waiting = False
        ch.media_due = 10.25
        ch.submit(AudioWindow(samples, 11025, 10.25, 3))
        self.assertIsNotNone(ch.media_check)
        self.assertFalse(hasattr(ch.pending[1], "hud_extra_music"))

    def test_media_engine_bypasses_extra_logic_during_confirm_media(self):
        cfg = Config()
        match = Match("song1", 5.0, 10.0, 0.95, 24, 2, 0.05)
        win = AudioWindow(np.zeros(24000, dtype="float32"), cfg.rate, 10.0, 3)
        win.hud_radio = ("fast", {"front": 0, "early": 0})
        lib = Mock(
            cfg=cfg,
            query_cache=win,
            audio_channel_mask=3,
            candidate_ttl=0,
            by_id={"song1": 1},
            tracks={1: ("song1", "Song", 10.0)},
            police_metadata=None,
        )
        lib.cues.return_value = []
        lib.db.execute.return_value.fetchone.return_value = ("{}",)
        engine = rec.MediaEngine(lib, rec.multi.Display(), speech_channel=True)
        trial = Mock()
        trial.update.return_value = Timeline("LOCKED", "song1", 5.0, 10.0, 12.0, match=match)
        with patch.object(rec, "verify_halves") as vh:
            engine._apply_evidence(Evidence(match), 10.0, -20.0, False, 0.0, tracker=trial)
        vh.assert_not_called()
        self.assertTrue(engine.accepted)


class ResourceAndLanguagePackTests(unittest.TestCase):
    def _create_min_pack(self, root: Path, *, with_languages: bool = True):
        cfg = Config()
        rec_dir = root / "recognition" / "radio"
        rec_dir.mkdir(parents=True)
        db_path = rec_dir / "tracks.sqlite"
        lib = Library(db_path, cfg)
        try:
            with lib.db:
                lib.db.execute("INSERT INTO meta VALUES('resource_id','radio')")
                lib.db.execute("INSERT INTO meta VALUES('audio_revision','rev-radio-1')")
                lib.db.execute("INSERT INTO tracks VALUES(1,'r1','Radio Show',5.0,'{}')")
                lib.db.execute("INSERT INTO cue VALUES(1,0,5,'Hello world','你好世界','')")
        finally:
            lib.close()
        (rec_dir / "engine.json").write_text(json.dumps({"interval": 0.5, "warmup": 1.5}), encoding="utf-8")
        manifest = {
            "version": 1,
            "resources": [
                {
                    "id": "radio",
                    "enabled": True,
                    "backend": "landmark",
                    "database": "recognition/radio/tracks.sqlite",
                    "config": "recognition/radio/engine.json",
                }
            ],
        }
        (root / "resources.json").write_text(json.dumps(manifest), encoding="utf-8")

        if with_languages:
            for locale, zh in (("zh-Hans", "简体电台"), ("zh-Hant", "繁體電台")):
                ldir = root / "languages" / locale
                ldir.mkdir(parents=True)
                with closing(sqlite3.connect(ldir / "radio.sqlite")) as sdb:
                    sdb.execute("CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT)")
                    sdb.execute("CREATE TABLE subtitle_cue(audio_id TEXT, a REAL, b REAL, src TEXT, zh TEXT, speaker TEXT)")
                    sdb.executemany(
                        "INSERT INTO meta VALUES(?,?)",
                        [
                            ("resource_id", "radio"),
                            ("audio_revision", "rev-radio-1"),
                            ("language", locale),
                            ("schema_version", "1"),
                        ],
                    )
                    sdb.execute("INSERT INTO subtitle_cue VALUES('r1',0,5,'Hello world',?,'')", (zh,))
                    sdb.commit()

    def test_v2261_language_pack_resolution_and_diagnostics(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self._create_min_pack(root, with_languages=True)
            packs = list_installed_languages(root)
            self.assertEqual([p["locale"] for p in packs], ["zh-Hans", "zh-Hant"])
            self.assertEqual(inspect_setup_warnings(root, "zh-Hant"), [])

            loaded = resources.load_resources(root / "resources.json", "zh-Hant", language_roots=(root,))
            self.assertEqual(len(loaded), 1)
            opened = loaded[0].open()
            try:
                cues = opened.cues("r1")
                self.assertEqual(cues[0][3], "繁體電台")
            finally:
                opened.close()

    def test_no_legacy_fallback_and_unprepared_pack_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            # Even if legacy single-library file exists, reject without resources.json.
            (root / "Radio_library_CHS.sqlite").write_bytes(b"legacy")
            bridge = GameSubWorkerBridge(root)
            with self.assertRaises(FileNotFoundError) as ctx:
                bridge._resolve_launch()
            self.assertIn("v2.2.6.1", str(ctx.exception))

            # Unprepared compact pack must fail with prepare_resources guidance.
            (root / "prepare-needed.txt").write_text("v2261", encoding="utf-8")
            with self.assertRaises(FileNotFoundError) as ctx2:
                bridge._resolve_launch()
            self.assertIn("prepare_resources", str(ctx2.exception))

            # Missing language directory produces clear setup warning.
            (root / "prepare-needed.txt").unlink()
            self._create_min_pack(root, with_languages=False)
            warnings = inspect_setup_warnings(root, "zh-Hans")
            self.assertTrue(any("GameSub/languages/zh-Hans" in w for w in warnings))

            _, cmd = bridge._resolve_launch()
            self.assertIn("--language-root", cmd)
            self.assertIn(str(root), cmd)


class MissionLyricsAndInterludeTests(unittest.TestCase):
    def test_interlude_centers_next_lyric_with_current_index_minus_one(self):
        cues = [
            (0.0, 3.0, "Line 1", "第一句", ""),
            (8.0, 11.0, "Line 2", "第二句", ""),
            (12.0, 15.0, "Line 3", "第三句", ""),
        ]
        line = Timeline("LOCKED", "song-1", 5.0, 10.0, 15.0)
        snap = music.song_snapshot({"title": "Song", "artist": "Artist", "instrumental": False}, cues, line, 20.0, 0.0, 10.0)
        self.assertIsNotNone(snap)
        self.assertEqual(snap["current_index"], -1)
        self.assertEqual([c["index"] for c in snap["cues"]], [0, 1, 2])

    def test_mission_lyrics_v2_recognition_emits_mission_source(self):
        cfg = Config()
        rng = np.random.default_rng(2026)
        samples = rng.normal(0, 0.05, cfg.rate * 6).astype("float32")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            db_path = root / "tracks.sqlite"
            lib = Library(db_path, cfg)
            try:
                marks = [[int(t), int(h)] for t, h in lib.hashes(samples)]
                self.assertGreater(len(marks), 40)
                with lib.db:
                    lib.db.execute("INSERT INTO meta VALUES('resource_id','music')")
                    lib.db.execute("INSERT INTO meta VALUES('audio_revision','rev-m')")
                    lib.db.execute("INSERT INTO tracks VALUES(1,'m1','Radio',6.0,'{}')")
                sub_path = root / "music.sqlite"
                with closing(sqlite3.connect(sub_path)) as sdb:
                    sdb.execute("CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT)")
                    sdb.execute("CREATE TABLE subtitle_cue(audio_id TEXT, a REAL, b REAL, src TEXT, zh TEXT, speaker TEXT)")
                    sdb.execute(
                        "INSERT INTO subtitle_cue VALUES('mission_edit_03',0.5,5.5,'Story line','剧情竖排歌词','')"
                    )
                    sdb.commit()
                lib.subtitle_db = sqlite3.connect(sub_path)
                doc = {
                    "version": 2,
                    "fingerprint": json.loads(cfg.signature()),
                    "edits": [
                        {
                            "id": "03",
                            "title": "Story Track",
                            "artist": "Band",
                            "duration": 6.0,
                            "fingerprints": marks,
                            "exclusive": marks,
                        }
                    ],
                }
                ml = MissionLyrics(cfg, "zh-Hans", doc, library=lib)
                radio_idle = Timeline()
                # Feed two observations spaced by 0.5s on the same origin (origin = 10.0)
                w1 = samples[: cfg.rate * 3]
                w2 = samples[: int(cfg.rate * 3.5)]
                ml.step([(int(t), int(h)) for t, h in lib.hashes(w1)], 10.0, 13.0, radio_idle, 0.0, w1)
                ml.step([(int(t), int(h)) for t, h in lib.hashes(w2)], 10.0, 13.5, radio_idle, 0.0, w2)
                pres = ml.presentation(radio_idle, None, (), 0.0, 13.5)
                self.assertIsNotNone(pres)
                meta, cues, line, _dur = pres
                self.assertEqual(meta["lyrics_source"], "mission")
                self.assertEqual(line.audio_id, "mission:03")
                self.assertEqual(cues[0][3], "剧情竖排歌词")
            finally:
                lib.close()


class SettingsSanitizationTests(unittest.TestCase):
    def test_migrate_and_persist_independent_font_scales(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "settings.json"
            path.write_text(json.dumps(dict(size_preset=2, caption_scale=95, music_size=0,
                                            police_radio_size=2, npc_scale=143)))
            with patch("gta6_loc.config.SETTINGS_PATH", path):
                settings = load_settings()
                self.assertEqual((settings.radio_scale, settings.npc_scale), (112, 143))
                self.assertEqual((settings.police_card_scale, settings.police_radio_scale), (118, 118))
                self.assertEqual((settings.music_scale, settings.mission_scale), (87, 100))
                settings.mission_scale = 181
                save_settings(settings)
                self.assertEqual(load_settings(), settings)
                self.assertNotIn("size_preset", json.loads(path.read_text()))

    def test_new_settings_fields_and_bcp47_locales(self):
        s = UserSettings(
            language="zh-Hant",
            music_position="bottom",
            music_scale=240,
            police_radio_scale=0,
            police_radio_position="aboveMinimap",
            npc_display_mode="bilingual",
            radio_display_mode="zh",
            police_language_mode="source",
        ).sanitized()
        self.assertEqual(s.language, "zh-Hant")
        self.assertEqual(s.music_position, "bottom")
        self.assertEqual(s.music_scale, 200)
        self.assertEqual(s.police_radio_scale, 50)
        self.assertEqual(s.police_radio_position, "aboveMinimap")
        self.assertEqual(s.npc_display_mode, "bilingual")

        bad = UserSettings(
            language="../bad",
            music_position="invalid",
            police_radio_position="nowhere",
            npc_display_mode="bad",
        ).sanitized()
        self.assertEqual(bad.language, "zh-Hans")
        self.assertEqual(bad.music_position, "right")
        self.assertEqual(bad.police_radio_position, "same")
        self.assertEqual(bad.npc_display_mode, "inherit")

        patch_obj = server.SettingsPatch(music_position="left", police_radio_scale=135, npc_display_mode="bilingual")
        self.assertEqual(patch_obj.music_position, "left")


if __name__ == "__main__":
    unittest.main()
