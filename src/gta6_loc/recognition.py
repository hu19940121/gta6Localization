"""Web HUD acquisition profiles, installed only inside our GameSub subprocess.

Keep the upstream package replaceable. Normal ticks, police verification, the
optional streaming index, mission focus probes and NPC admission all stay with
the upstream owners.
"""
from __future__ import annotations

from dataclasses import replace
import math
import time

import numpy as np

from gamesub import multi, veyra_worker
from gamesub.config import MISSION_SEARCH_INTERVAL
from gamesub.media_balance import media_stereo_suppressed


def strong(evidence, cfg, end: float, *, fast: bool) -> bool:
    """Stricter than ordinary discovery. Confidence is not a probability."""
    m = evidence.discovery
    return bool(m and not evidence.ambiguous and evidence.can_lock and evidence.query_view is not None
                and m.capture_timestamp == end and 0 <= m.evidence_age <= min(.20, cfg.fresh)
                and m.matched_hash_count >= (2 if fast else 3) * cfg.min_votes
                and m.matched_hash_count >= max(cfg.margin, 3) * max(1, m.runner_up)
                and not media_stereo_suppressed(m))


def verify_halves(lib, samples, end, match) -> bool:
    """Require two fresh, non-overlapping searches with consistent playheads."""
    cfg = lib.cfg
    width = min(len(samples) // 2, round(.9 * cfg.rate))
    if width < round(.5 * cfg.rate):
        return False
    for shift in (width, 0):
        stop = len(samples) - shift
        stamp = end - shift / cfg.rate
        result = lib.evidence(samples[stop-width:stop], stamp)
        m = result.discovery
        if (not m or result.ambiguous or not result.can_lock or result.query_view is None
                or m.audio_id != match.audio_id or m.capture_timestamp != stamp
                or not 0 <= m.evidence_age <= min(.25, cfg.fresh)
                or abs(m.offset_seconds + shift / cfg.rate - match.offset_seconds) > min(.10, cfg.track_error)):
            return False
    return True


def active_audio(window) -> bool:
    # A quiet input only skips optional work. Never suppress the normal matcher.
    def measure():
        tail = window.samples[-max(1, round(.125 * window.rate)):]
        if not tail.size:
            return False
        power = np.var(tail, axis=0, dtype=np.float64)
        return float(np.max(power)) >= 10 ** (-52 / 10)
    return window.once(("hud-active",), measure)


class HudStream(veyra_worker._Stream):
    def configure_window(self, cfg):
        super().configure_window(cfg)
        # At 44100 Hz a rounded-down 125 ms tick makes four ticks shorter
        # than 500 ms and the channel can reject a full scan as premature.
        self.interval = math.ceil(cfg.interval * self.rate)
        self.focus_interval = max(1, math.ceil(MISSION_SEARCH_INTERVAL * self.rate))


class AdaptiveChannel(multi.Channel):
    def __init__(self, resource, mode, profile):
        self.profile = profile
        self.last_scan = -math.inf
        self.context_until = 0
        self._submitted = 0
        self.stats = dict(extra=0, early=0, front=0, throttled=0)
        super().__init__(resource, mode)

    def reset(self):
        with self.cv:
            self.last_scan = -math.inf
            self.context_until = 0
            self._submitted = self.processed_windows + self.replaced_windows
            super().reset()

    def submit(self, window):
        with self.cv:
            if self.closed or self.error:
                return
            # Upstream retains its own schedule (normal tick, 250 ms media_check,
            # or 125 ms mission focus probe). An extra scan must never move a
            # normal tick or displace an already queued observation.
            setattr(window, "hud_" + self.resource.id, (self.profile, self.stats))
            previous = self.pending
            super().submit(window)
            if self.pending is not None and self.pending is not previous:
                self._submitted += 1
            if self.pending is not None:
                if not getattr(self, "focus_pending", False):
                    self.last_scan = window.end
                return
            if not self.ready.is_set() or self.npc_result is not None:
                return
            # Leave story-song 125 ms focus polling completely owned by upstream.
            if getattr(self, "mission_waiting", False):
                return
            npc = self.resource.id == "npc"
            line = self.published.line
            if npc:
                # Let native startup probes and completion predictions run as
                # usual. Only accelerate acoustically anchored precise scenes.
                scene = getattr(self.published, "conversation", None) or {}
                if self.npc_mode != "precision" or not scene.get("anchor_audio_id"):
                    return
                if scene.get("mode") in ("matched", "context"):
                    self.context_until = line.stamp + 3
                if window.end > getattr(self, "context_until", 0):
                    return
            elif line.state == "LOCKED" and window.end < line.expires:
                return
            interval = .125 if self.profile == "fast" else .25
            if window.end - self.last_scan < interval - 1e-5:
                return
            if len(window.samples) < window.rate * (self.warmup if npc else min(1., self.warmup)):
                return
            # Don't add jobs while an earlier submitted scan is still computing.
            if (self.processed_windows + self.replaced_windows < self._submitted
                    or self.published.work_ms > interval * 700):
                self.stats["throttled"] += 1
                return
            if not active_audio(window):
                return
            if not npc:
                # This window is shared across all channels. Tag by resource.
                setattr(window, "hud_extra_" + self.resource.id, True)
            self.stats["extra"] += 1
            self._submitted += 1
            self.last_scan = window.end
            self.pending = (self.generation, window)
            self.cv.notify()


class MediaEngine(multi.Engine):
    """Only instantiated for ordinary media resources, never for NPC/police."""

    def step(self, y, end):
        # A rejected supplemental window must not move the normal switch clock.
        resource = "music" if self.song_channel else "radio"
        if getattr(self.lib.query_cache, "hud_extra_" + resource, False):
            # Short acquisition only. Do not repeat the six-second song query.
            y = y[-round(self.lib.cfg.rate * 1.5):]
        previous = self.last_step
        started = time.perf_counter()
        self.accepted = False
        result = super().step(y, end)
        if not self.accepted:
            self.last_step = previous
            self.d.work_ms = (time.perf_counter() - started) * 1000
        return result

    def _apply_evidence(self, evidence, end, level, silent, start, **kwargs):
        # Upstream confirm_media() runs with an explicit trial tracker; never
        # alter its candidate verification or trigger extra front-pair retries.
        if kwargs.get("tracker") is not None:
            self.accepted = True
            return super()._apply_evidence(evidence, end, level, silent, start, **kwargs)
        window = self.lib.query_cache
        resource = "music" if self.song_channel else "radio"
        profile = getattr(window, "hud_" + resource, None)
        if not profile:
            self.accepted = True
            return super()._apply_evidence(evidence, end, level, silent, start, **kwargs)
        mode, stats = profile
        extra = getattr(window, "hud_extra_" + resource, False)
        fast = mode == "fast"
        cfg = self.lib.cfg
        seeking = self.tracker.expected(end) is None
        if extra and not seeking:
            return False
        pcm = self.query_pcm
        # In surround mixes the default centre-weighted view can mask radio
        # speech. Retry the front pair only on a clean miss, never on conflict.
        budget = .085 if fast else .17
        if (fast and seeking and evidence.discovery is None and not evidence.ambiguous
                and time.perf_counter() - start < budget and end - getattr(self, "last_front", -math.inf) >= .5
                and window.samples.ndim == 2 and window.samples.shape[1] > 2
                and window.channel_mask & 3 == 3 and active_audio(window)):
            full = window.pcm(cfg, multichannel=True)
            self.last_front = end
            front = full[-round(1.5 * cfg.rate):, :2].mean(axis=1)
            candidate = self.lib.evidence(front, end)
            if strong(candidate, cfg, end, fast=True):
                evidence = candidate
                pcm = front
                level = 20 * math.log10(max(1e-5, float(np.sqrt(np.mean(front[-round(.35*cfg.rate):]**2)))))
                silent = level < cfg.silence_db
                stats["front"] += 1

        # An extra weak or negative observation must not clear or confirm a
        # pending candidate. Source switches always go through the normal path.
        qualified = not silent and seeking and strong(evidence, cfg, end, fast=fast)
        if extra and not qualified:
            return False
        # Closely spaced windows overlap. A second tick must contain newer
        # reference peaks, even when the previous winner is still prominent.
        previous = self.tracker.candidate
        if extra and previous and previous.audio_id == evidence.discovery.audio_id:
            if end - evidence.discovery.evidence_age <= previous.capture_timestamp:
                return False
        if (qualified and time.perf_counter() - start < budget and cfg.confirm == 2 and self.tracker.candidate is None
                and self.tracker.anchor is None and verify_halves(self.lib, pcm, end, evidence.discovery)):
            evidence = replace(evidence, split_pcm_confirmed=True)
            stats["early"] += 1
        self.accepted = True
        self.last_evidence = evidence
        return super()._apply_evidence(evidence, end, level, silent, start, **kwargs)


def install(profile: str) -> None:
    """Bind process-local scheduling and matcher factories before loading resources."""
    if profile not in ("precision", "balanced", "fast"):
        raise ValueError("Unknown recognition profile")
    from gamesub import resources

    original_cadence = resources.capture_config

    def capture_config(libraries):
        cfg = original_cadence(libraries)
        if any(r.id in ("radio", "music") for r in libraries):
            return replace(cfg, interval=min(cfg.interval, .125 if profile == "fast" else .25),
                           warmup=min(cfg.warmup, 1.))
        return cfg

    original_engine = multi.Engine

    def engine_factory(lib, display, **kwargs):
        if kwargs.get("song_channel") or kwargs.get("speech_channel"):
            return MediaEngine(lib, display, **kwargs)
        return original_engine(lib, display, **kwargs)

    class HudEngine(multi.MultiEngine):
        last_report = -math.inf

        def _new_channel(self, resource):
            if profile != "precision" and resource.id in ("radio", "music", "npc") and (
                    resource.id == "npc" or self.broadcast is None):
                return AdaptiveChannel(resource, self.npc_mode, profile)
            return super()._new_channel(resource)

        def snapshot(self, now=None, **kwargs):
            result = super().snapshot(now, **kwargs)
            stamp = time.monotonic()
            if stamp - self.last_report >= 1:
                self.last_report = stamp
                stats = {}
                for c in self.channels:
                    stats[c.resource.id] = dict(processed=c.processed_windows, replaced=c.replaced_windows,
                        work_ms=round(c.published.work_ms, 1), **getattr(c, "stats", {}))
                veyra_worker._write("hud_metrics", profile=profile, channels=stats, cpu_seconds=time.process_time())
            return result

    veyra_worker._Stream = HudStream
    multi.MultiEngine = HudEngine
    if profile != "precision":
        resources.capture_config = capture_config
        multi.Engine = engine_factory
