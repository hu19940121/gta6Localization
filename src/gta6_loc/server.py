"""FastAPI + WebSocket orchestrator for GTA 6 Offline Localization Web HUD."""

from __future__ import annotations

import asyncio
from collections import deque
from contextlib import asynccontextmanager
from dataclasses import asdict, replace
import json
import os
from pathlib import Path
import time
from typing import Any, Literal

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .audio import (
    AudioCapture,
    AudioDeviceInfo,
    MultichannelAudioCapture,
    PcmFormat,
    get_default_device_index,
    list_audio_devices,
    qpc_clock_us,
)
from . import __version__
from .config import GAMESUB_DIR, UserSettings, load_settings, save_settings
from .hdmi import HdmiCapture, TV_DEVICE, tv_address
from .tv_hud import control_tv_hud
from .worker import CREDIT_TIMEOUT, GameSubWorkerBridge, list_installed_languages

STATIC_DIR = Path(__file__).parent / "static"
FONTS_DIR = GAMESUB_DIR / "ui" / "fonts"


class SettingsPatch(BaseModel):
    language: str | None = None
    display_mode: str | None = None
    radio_display_mode: str | None = None
    npc_display_mode: str | None = None
    music_display_mode: str | None = None
    police_language_mode: str | None = None
    offset_ms: int | None = None
    recognition_profile: Literal["precision", "balanced", "fast"] | None = None
    npc_mode: str | None = None
    radio_scale: int | None = None
    npc_scale: int | None = None
    music_scale: int | None = None
    mission_scale: int | None = None
    police_radio_scale: int | None = None
    police_card_scale: int | None = None
    music_position: str | None = None
    theme: str | None = None
    radio_enabled: bool | None = None
    npc_enabled: bool | None = None
    music_enabled: bool | None = None
    police_enabled: bool | None = None
    police_display_mode: int | None = None
    police_position: str | None = None
    police_radio_position: str | None = None
    caption_position: str | None = None
    caption_offset_y: int | None = None
    hud_contrast: str | None = None
    police_fast_scan: bool | None = None
    media_stereo_filter: bool | None = None
    reduced_motion: bool | None = None
    tv_ip: str | None = None


class DeviceSwitchRequest(BaseModel):
    device_index: int


class TvHudRequest(BaseModel):
    scene: Literal["all", "police", "radio", "npc", "music", "mission"] = "all"
    action: str  # start | demo | reload | stop | status
    tv_ip: str | None = None


def channel_profiles() -> list[dict[str, Any]]:
    profiles = []
    try:
        manifest = json.loads((GAMESUB_DIR / "resources.json").read_text(encoding="utf-8"))
        for resource in manifest["resources"]:
            if not resource.get("enabled", True):
                continue
            row: dict[str, Any] = {
                "id": resource["id"],
                "revision": str(resource.get("revision") or ""),
                "backend": str(resource.get("backend") or "landmark"),
            }
            try:
                cfg_ref = resource["config"]
                config = json.loads((GAMESUB_DIR / cfg_ref).read_text(encoding="utf-8")) if isinstance(cfg_ref, str) else cfg_ref
                row.update(interval_ms=round(1000 * config["interval"]), warmup_ms=round(1000 * config["warmup"]))
            except (OSError, ValueError, KeyError, TypeError):
                pass
            profiles.append(row)
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return profiles


class LocalizationRuntime:
    def __init__(self) -> None:
        self.settings: UserSettings = load_settings()
        self.loop: asyncio.AbstractEventLoop | None = None
        self.clients: dict[WebSocket, asyncio.Queue[str]] = {}
        self.control_lock = asyncio.Lock()
        self.started_at = time.monotonic()
        self.restarts = 0
        self._retries: deque[float] = deque()
        self._retry_at = 0.0
        self._credit_retries = 0
        self._credit_due = None
        self._recovery_task: asyncio.Task[None] | None = None
        self._audio_retry_at = 0.0
        self.log: deque[dict[str, str]] = deque(maxlen=80)
        self.profiles = channel_profiles()
        self.history: deque[dict[str, Any]] = deque(maxlen=150)
        self._last_history_keys: dict[str, None] = {}
        self._history_seq = 0

        self.paused = False
        self.active_device_index: int | None = None
        self.active_device_key = ""
        self.active_device_name: str = ""
        self.active_format: dict[str, Any] | None = None
        self.audio_error: str = ""
        self._last_meter_ts = 0.0
        self._last_pcm_ts = 0.0
        self._idle_gap_sent = False

        self.capture: AudioCapture | None = None
        self.worker = GameSubWorkerBridge(
            GAMESUB_DIR,
            language=self.settings.language,
            offset_ms=self.settings.offset_ms,
            recognition_profile=self.settings.recognition_profile,
            npc_mode=self.settings.npc_mode,
            police_fast_scan=self.settings.police_fast_scan,
            media_stereo_filter=self.settings.media_stereo_filter,
            on_event=self._on_worker_event,
        )
        self._housekeeper_task: asyncio.Task[None] | None = None

    async def start(self) -> None:
        self.loop = asyncio.get_running_loop()
        self.started_at = time.monotonic()
        await asyncio.to_thread(self.worker.start)
        await self.reconnect_audio()

        self._housekeeper_task = asyncio.create_task(self._housekeeper())

    async def stop(self) -> None:
        if self._housekeeper_task:
            self._housekeeper_task.cancel()
            try:
                await self._housekeeper_task
            except asyncio.CancelledError:
                pass
        if self._recovery_task:
            try:
                await self._recovery_task
            except Exception as exc:
                self.note(f"关闭时恢复任务失败 · {exc}")
        if self.capture:
            await asyncio.to_thread(self.capture.stop)
            self.capture = None
        await asyncio.to_thread(self.worker.stop)

    def note(self, message: str) -> None:
        self.log.append({"time": time.strftime("%H:%M:%S"), "message": message})

    def _schedule_broadcast(self, message: dict[str, Any]) -> None:
        if self.loop and not self.loop.is_closed():
            try:
                self.loop.call_soon_threadsafe(self.broadcast, message)
            except RuntimeError:
                pass

    def broadcast(self, message: dict[str, Any]) -> None:
        # Only the event loop mutates history and queues. Each socket has one writer.
        kind = message["type"]
        if kind == "caption":
            added = self._record_history(message.get("caption"))
            if added:
                message = {**message, "history_added": added}
        elif kind == "resource_status":
            self.note(message["status"]["message"])
        elif kind == "police" and message.get("reason"):
            reason = message["reason"]
            if reason == "idle_timeout":
                self.note("警情已清空 · 连续 120 秒无有效更新")
            elif reason == "suspect_down":
                self.note("警情已重置 · 追捕结束")
        elif kind == "audio_error":
            self.note(message["message"])
        if not self.clients:
            return
        data = json.dumps(message, ensure_ascii=False, separators=(",", ":"))
        for ws, outbox in list(self.clients.items()):
            if kind == "meter" and (outbox.qsize() > 1 or ws.query_params.get("meter") == "0"):
                continue
            if outbox.full():
                # Reconnect for a fresh snapshot rather than replaying stale captions.
                del self.clients[ws]
                asyncio.create_task(ws.close(code=1013))
            else:
                outbox.put_nowait(data)

    def _record_history(self, caption: dict[str, Any] | None) -> list[dict[str, Any]]:
        if not caption:
            return []
        added: list[dict[str, Any]] = []
        items = caption.get("channels") or [caption]
        now_str = time.strftime("%H:%M:%S")
        for item in items:
            src = (item.get("original") or "").strip()
            tr = (item.get("translation") or "").strip()
            if not (src or tr):
                continue
            kind = item.get("source_kind") or item.get("channel") or caption.get("source_kind") or "radio"
            if kind == "music":
                continue
            dedup_key = f"{kind}|{item.get('audio_id','')}|{item.get('presentation_id','')}|{tr}|{src}"
            if dedup_key in self._last_history_keys:
                continue
            self._last_history_keys[dedup_key] = None
            if len(self._last_history_keys) > 400:
                del self._last_history_keys[next(iter(self._last_history_keys))]
            self._history_seq += 1
            entry = {
                "id": self._history_seq,
                "time": now_str,
                "kind": kind,
                "speaker_role": item.get("speaker_role") or "",
                "original": src,
                "translation": tr,
            }
            self.history.append(entry)
            added.append(entry)
        return added

    def _on_worker_event(self, ev: dict[str, Any]) -> None:
        self._schedule_broadcast(ev)

    def _on_pcm(
        self,
        payload: bytes,
        frame_count: int,
        playout_us: int,
        fmt: PcmFormat,
        rms: float,
        dbfs: float,
    ) -> None:
        now = time.monotonic()
        self._last_pcm_ts = now
        self._idle_gap_sent = False
        if self.active_format is None or self.active_format["sample_rate"] != fmt.sample_rate or self.active_format["channels"] != fmt.channels:
            self.active_format = {
                "sample_rate": fmt.sample_rate,
                "channels": fmt.channels,
                "channel_mask": fmt.channel_mask,
            }

        if not self.paused:
            self.worker.send_pcm(payload, frame_count, playout_us, fmt)

        if now - self._last_meter_ts >= 0.08:
            self._last_meter_ts = now
            self._schedule_broadcast(
                {
                    "type": "meter",
                    "rms": round(rms, 5),
                    "dbfs": round(dbfs, 1),
                    "paused": self.paused,
                    "clock_s": qpc_clock_us() / 1_000_000.0,
                }
            )

    def _on_audio_idle(self) -> None:
        now = time.monotonic()
        if not self._idle_gap_sent and self._last_pcm_ts > 0 and now - self._last_pcm_ts >= 0.85:
            self._idle_gap_sent = True
            self.worker.mark_gap()
        if now - self._last_meter_ts >= 0.15:
            self._last_meter_ts = now
            self._schedule_broadcast(
                {
                    "type": "meter",
                    "rms": 0.0,
                    "dbfs": -96.0,
                    "paused": self.paused,
                    "clock_s": qpc_clock_us() / 1_000_000.0,
                }
            )

    def _on_audio_error(self, message: str) -> None:
        self.audio_error = message
        print(f"[Audio] {message}", flush=True)
        self._schedule_broadcast({"type": "audio_error", "message": message})

    async def reconnect_audio(self) -> bool:
        try:
            if self.settings.device_key == TV_DEVICE.key or self.settings.device_index == TV_DEVICE.index:
                await self.start_capture(TV_DEVICE)
                return True
            devices = await asyncio.to_thread(list_audio_devices)
            key = self.settings.device_key
            chosen = next((d for d in devices if d.index == self.settings.device_index and
                           (not key or d.key == key)), None)
            if key and chosen is None:
                chosen = next((d for d in devices if d.key == key), None)
                if chosen is None:
                    raise OSError("原采集设备未连接，请重新接入或手动选择")
            if chosen is None:
                default = get_default_device_index(devices)
                chosen = next((d for d in devices if d.index == default), None)
            if chosen is None:
                raise OSError("未检测到可用的 Windows 音频设备")
            await self.start_capture(chosen)
            return True
        except (OSError, ValueError, RuntimeError) as exc:
            self._audio_retry_at = time.monotonic() + 10
            if self.capture and not self.capture.error and not self.audio_error:
                self.note(f"重连失败，保留原设备 · {exc}")
                raise
            if str(exc) != self.audio_error:
                self._on_audio_error(str(exc))
            return False

    async def start_capture(self, device: AudioDeviceInfo, *, persist: bool = False) -> None:
        callbacks = dict(on_pcm=self._on_pcm, on_idle=self._on_audio_idle, on_error=self._on_audio_error)
        if device.index == TV_DEVICE.index:
            # A live UDP socket cannot be opened twice on the same port.
            if isinstance(self.capture, HdmiCapture) and not self.capture.error:
                self.capture.reconnect(self.settings.tv_ip)
                self.worker.reset_stream()
                return
            port = int(os.environ.get("GTA6_LOC_ACTIVE_PORT") or self.settings.port)
            candidate = HdmiCapture(self.settings.host, port, self.settings.tv_ip, **callbacks)
        else:
            candidate = MultichannelAudioCapture(device_index=device.index, **callbacks)
        candidate.start()
        try:
            await asyncio.to_thread(candidate.wait_open)
            if candidate.device_name != device.name:
                raise OSError("音频设备列表已变化，请刷新后重试")
            # Keep the current stream/settings intact if the new profile cannot be saved.
            settings = replace(self.settings, device_offsets=self.settings.device_offsets.copy())
            default = 0 if settings.device_key or settings.device_offsets else settings.offset_ms
            settings.offset_ms = settings.device_offsets.get(device.key, default)
            if persist or settings.device_index is not None or settings.device_key:
                settings.device_key = device.key
                settings.device_index = device.index
            settings.device_offsets[device.key] = settings.offset_ms
            if persist:
                await asyncio.to_thread(save_settings, settings)
        except BaseException:
            await asyncio.to_thread(candidate.stop)
            raise

        if self.capture:
            await asyncio.to_thread(self.capture.stop)
        self.capture = candidate
        self.audio_error = ""
        self._last_pcm_ts = 0
        self.active_device_index = device.index
        self.active_device_name = device.name
        self.active_device_key = device.key
        self.active_format = asdict(candidate.pcm_format) if candidate.pcm_format else None
        self.settings = settings
        self.worker.update_runtime_config(offset_ms=settings.offset_ms)
        self.worker.reset_stream()
        candidate.activate()
        self.note(f"已连接音频设备 #{device.index}")
        self.broadcast({"type": "device_changed", "device_index": device.index, "device_name": device.name,
                        "hdmi": self.hdmi_status()})
        self.broadcast({"type": "settings", "settings": settings.to_dict()})

    async def restart_worker(self, reason: str) -> None:
        self.note("重启识别引擎 · " + reason)
        self.restarts += 1
        await asyncio.to_thread(self.worker.start)
        self._retry_at = time.monotonic() + 3

    def recovery_due(self, now: float) -> bool:
        reason = self.worker.failure_reason()
        if reason != CREDIT_TIMEOUT:
            self._credit_due = None
            start = self.worker.healthy_since
            if not reason and start is not None and self.worker.last_credit_ts - start >= 60:
                self._credit_retries = 0
            return bool(reason)
        delays = (5, 15, 30)
        if self._credit_retries >= len(delays):
            return False
        if self._credit_due is None:
            delay = delays[self._credit_retries]
            self._credit_due = now + delay
            self.note(f"音频确认超时，{delay} 秒后复查并尝试恢复")
        return now >= self._credit_due

    async def recover(self) -> None:
        async with self.control_lock:
            now = time.monotonic()
            while self._retries and now - self._retries[0] > 120:
                self._retries.popleft()
            reason = self.worker.failure_reason()
            if reason and now >= self._retry_at and len(self._retries) < 3 and self.recovery_due(now):
                if reason == CREDIT_TIMEOUT:
                    self._credit_due = None
                    self._credit_retries += 1
                self._retries.append(now)
                await self.restart_worker(reason)
            elif reason and len(self._retries) >= 3:
                self._retry_at = self._retries[0] + 120
            if self.audio_error and time.monotonic() >= self._audio_retry_at:
                await self.reconnect_audio()

    def hdmi_status(self):
        capture = self.capture
        return capture.stats() if isinstance(capture, HdmiCapture) else None

    def diagnostics(self) -> dict[str, Any]:
        capture = self.capture
        worker = self.worker
        now = time.monotonic()
        return {
            "version": __version__, "uptime_s": int(now - self.started_at), "clients": len(self.clients),
            "format": self.active_format, "audio_error": self.audio_error,
            "hdmi": self.hdmi_status(),
            "queue_ms": round(capture.queue_ms, 1) if capture else None,
            "dropped_blocks": capture.dropped_blocks if capture else 0,
            "sanitized_blocks": capture.sanitized_blocks if capture else 0,
            "worker_dropped_frames": worker.dropped_frames,
            "in_flight_bytes": worker.in_flight_bytes,
            "credit_observed_ms": round(worker.watchdog.wait * 1000),
            "credit_wait_ms": round((now - worker.last_credit_ts) * 1000) if worker.in_flight_bytes else 0,
            "caption_age_ms": worker.last_caption_age_ms,
            "recognition": worker.metrics,
            "restarts": self.restarts, "failure": worker.failure_reason(),
            "resources": worker.resource_status, "profiles": channel_profiles() or self.profiles,
            "native": worker.native_info,
            "languages": list_installed_languages(GAMESUB_DIR),
            "setup_warnings": worker.setup_warnings(),
            "manual_install_guide": "docs/upstream-2.2.6.1.md",
            "events": list(self.log),
        }

    def apply_settings(self, patch: dict[str, Any]) -> UserSettings:
        updated = replace(self.settings, **patch).sanitized()
        change_tv = isinstance(self.capture, HdmiCapture) and updated.tv_ip != self.settings.tv_ip
        if change_tv:
            try:
                tv_address(updated.tv_ip)
            except ValueError as exc:
                raise HTTPException(422, str(exc)) from exc
        key = self.active_device_key or updated.device_key
        if key:
            updated.device_offsets[key] = updated.offset_ms
        save_settings(updated)
        self.settings = updated
        if change_tv:
            self.capture.reconnect(updated.tv_ip)
            self.worker.reset_stream()

        self.worker.update_runtime_config(
            recognition_profile=self.settings.recognition_profile,
            offset_ms=self.settings.offset_ms,
            npc_mode=self.settings.npc_mode,
            language=self.settings.language,
            police_fast_scan=self.settings.police_fast_scan,
            media_stereo_filter=self.settings.media_stereo_filter,
        )
        return self.settings

    def snapshot(self) -> dict[str, Any]:
        return {
            "type": "init",
            "settings": self.settings.to_dict(),
            "paused": self.paused,
            "active_device_index": self.active_device_index,
            "active_device_name": self.active_device_name,
            "active_format": self.active_format,
            "hdmi": self.hdmi_status(),
            "audio_error": self.audio_error,
            "resource_status": self.worker.resource_status,
            "installed_languages": list_installed_languages(GAMESUB_DIR),
            "caption": self.worker.active_caption,
            "music": self.worker.active_music,
            "police": self.worker.active_police,
            "history": list(self.history),
            "clock_s": qpc_clock_us() / 1_000_000.0,
        }

    async def _housekeeper(self) -> None:
        last_police_tick = last_heartbeat = 0.0
        while True:
            await asyncio.sleep(0.08)
            now = time.monotonic()
            self.worker.tick_watchdog(now)
            if self._recovery_task and self._recovery_task.done():
                try:
                    self._recovery_task.result()
                except Exception as exc:
                    self.note(f"自动恢复失败 · {exc}")
                self._recovery_task = None
            if self._recovery_task is None and (
                (self.audio_error and now >= self._audio_retry_at) or
                (now >= self._retry_at and self.recovery_due(now))
            ):
                self._recovery_task = asyncio.create_task(self.recover())
            if now - last_heartbeat >= 2:
                last_heartbeat = now
                self.broadcast({"type": "heartbeat", "hdmi": self.hdmi_status()})
            for ev in self.worker.prune_expired():
                self.broadcast(ev)
            if self.worker.active_police is not None and now - last_police_tick >= 0.5:
                last_police_tick = now
                self.broadcast({"type": "clock", "clock_s": qpc_clock_us() / 1_000_000.0})


runtime = LocalizationRuntime()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await runtime.start()
    try:
        yield
    finally:
        await runtime.stop()


app = FastAPI(title="GTA 6 Offline Localization HUD", version=__version__, lifespan=lifespan)

if FONTS_DIR.is_dir():
    app.mount("/fonts", StaticFiles(directory=str(FONTS_DIR)), name="fonts")


@app.get("/")
async def index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html", headers={"Cache-Control": "no-store"})


@app.get("/static/hud.css")
async def static_css() -> FileResponse:
    return FileResponse(
        STATIC_DIR / "hud.css",
        media_type="text/css; charset=utf-8",
        headers={"Cache-Control": "no-store"},
    )


@app.get("/static/app.js")
async def static_js() -> FileResponse:
    return FileResponse(
        STATIC_DIR / "app.js",
        media_type="application/javascript; charset=utf-8",
        headers={"Cache-Control": "no-store"},
    )


@app.get("/static/diagnostics.js")
async def diagnostics_js() -> FileResponse:
    return FileResponse(STATIC_DIR / "diagnostics.js", media_type="application/javascript",
                        headers={"Cache-Control": "no-store"})


@app.get("/api/devices")
async def api_devices() -> dict[str, Any]:
    devices = await asyncio.to_thread(list_audio_devices)
    return {
        "devices": [asdict(d) for d in [*devices, TV_DEVICE]],
        "active_device_index": runtime.active_device_index,
        "active_device_name": runtime.active_device_name,
    }


@app.post("/api/device")
async def api_switch_device(req: DeviceSwitchRequest) -> dict[str, Any]:
    async with runtime.control_lock:
        devices = [TV_DEVICE] if req.device_index == TV_DEVICE.index else await asyncio.to_thread(list_audio_devices)
        device = next((d for d in devices if d.index == req.device_index), None)
        if device is None:
            raise HTTPException(404, "采集设备不存在，请刷新后重试")
        try:
            await runtime.start_capture(device, persist=True)
        except (OSError, ValueError, RuntimeError) as exc:
            raise HTTPException(409, str(exc)) from exc
    return {"ok": True, "device_index": runtime.active_device_index, "device_name": runtime.active_device_name}


@app.get("/api/diagnostics")
async def api_diagnostics() -> dict[str, Any]:
    return runtime.diagnostics()


@app.get("/api/languages")
async def api_languages() -> dict[str, Any]:
    return {
        "active": runtime.settings.language,
        "languages": list_installed_languages(GAMESUB_DIR),
        "setup_warnings": runtime.worker.setup_warnings(),
    }


@app.post("/api/restart")
async def api_restart() -> dict[str, bool]:
    async with runtime.control_lock:
        runtime._retries.clear()
        runtime._credit_retries = 0
        runtime._credit_due = None
        await runtime.restart_worker("手动")
    return {"ok": True}


@app.post("/api/reconnect")
async def api_reconnect() -> dict[str, bool]:
    async with runtime.control_lock:
        try:
            if not await runtime.reconnect_audio():
                raise HTTPException(409, runtime.audio_error)
        except (OSError, ValueError, RuntimeError) as exc:
            raise HTTPException(409, str(exc)) from exc
    return {"ok": True}


@app.get("/api/state")
async def api_state() -> dict[str, Any]:
    return runtime.snapshot()


@app.post("/api/settings")
async def api_update_settings(patch: SettingsPatch) -> dict[str, Any]:
    async with runtime.control_lock:
        updated = await asyncio.to_thread(runtime.apply_settings, patch.model_dump(exclude_none=True))
    runtime.broadcast({"type": "settings", "settings": updated.to_dict()})
    return {"ok": True, "settings": updated.to_dict()}


@app.post("/api/pause")
async def api_toggle_pause() -> dict[str, Any]:
    async with runtime.control_lock:
        runtime.paused = not runtime.paused
        if runtime.paused:
            runtime.worker.reset_stream()
    runtime.broadcast({"type": "paused", "paused": runtime.paused})
    return {"ok": True, "paused": runtime.paused}


@app.post("/api/reset")
async def api_reset() -> dict[str, Any]:
    async with runtime.control_lock:
        runtime.worker.reset_stream(clear_mission_session=True)
    return {"ok": True}


@app.post("/api/history/clear")
async def api_clear_history() -> dict[str, Any]:
    runtime.history.clear()
    runtime._last_history_keys.clear()
    runtime.broadcast({"type": "history_cleared"})
    return {"ok": True}


@app.post("/api/tv-hud")
async def api_tv_hud(req: TvHudRequest) -> dict[str, Any]:
    tv_ip = (req.tv_ip if req.tv_ip is not None else runtime.settings.tv_ip).strip()
    if tv_ip and tv_ip != runtime.settings.tv_ip:
        async with runtime.control_lock:
            await asyncio.to_thread(runtime.apply_settings, {"tv_ip": tv_ip})
        runtime.broadcast({"type": "settings", "settings": runtime.settings.to_dict()})
    active_port = int(os.environ.get("GTA6_LOC_ACTIVE_PORT") or runtime.settings.port)
    result = await asyncio.to_thread(control_tv_hud, req.action, tv_ip, active_port, req.scene)
    runtime.broadcast({"type": "tv_hud_status", "status": result})
    return result


@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket) -> None:
    await ws.accept()
    outbox: asyncio.Queue[str] = asyncio.Queue(maxsize=32)
    runtime.clients[ws] = outbox
    outbox.put_nowait(json.dumps(runtime.snapshot(), ensure_ascii=False))

    async def write_messages() -> None:
        while ws in runtime.clients:
            data = await outbox.get()
            await asyncio.wait_for(ws.send_text(data), timeout=3)

    async def read_messages() -> None:
        while True:
            await ws.receive_text()

    tasks = [asyncio.create_task(write_messages()), asyncio.create_task(read_messages())]
    try:
        done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for task in done:
            task.result()
    except (WebSocketDisconnect, OSError, RuntimeError, TimeoutError):
        pass
    finally:
        runtime.clients.pop(ws, None)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        try:
            await ws.close()
        except (RuntimeError, OSError, WebSocketDisconnect):
            pass
