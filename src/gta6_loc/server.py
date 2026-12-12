"""FastAPI + WebSocket orchestrator for GTA 6 Offline Localization Web HUD."""

from __future__ import annotations

import asyncio
from collections import deque
from contextlib import asynccontextmanager
from dataclasses import asdict
import os
from pathlib import Path
import time
from typing import Any

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .audio import (
    MultichannelAudioCapture,
    PcmFormat,
    get_default_device_index,
    list_audio_devices,
    qpc_clock_us,
)
from .config import GAMESUB_DIR, UserSettings, load_settings, save_settings
from .tv_hud import control_tv_hud
from .worker import GameSubWorkerBridge

STATIC_DIR = Path(__file__).parent / "static"
FONTS_DIR = GAMESUB_DIR / "ui" / "fonts"


class SettingsPatch(BaseModel):
    language: str | None = None
    display_mode: str | None = None
    offset_ms: int | None = None
    npc_mode: str | None = None
    size_preset: int | None = None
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
    caption_scale: int | None = None
    hud_contrast: str | None = None
    police_fast_scan: bool | None = None
    media_stereo_filter: bool | None = None
    reduced_motion: bool | None = None
    tv_ip: str | None = None


class DeviceSwitchRequest(BaseModel):
    device_index: int


class TvHudRequest(BaseModel):
    action: str  # start | demo | reload | stop | status
    tv_ip: str | None = None


class LocalizationRuntime:
    def __init__(self) -> None:
        self.settings: UserSettings = load_settings()
        self.loop: asyncio.AbstractEventLoop | None = None
        self.clients: set[WebSocket] = set()
        self.history: deque[dict[str, Any]] = deque(maxlen=150)
        self._last_history_keys: set[str] = set()
        self._history_seq = 0

        self.paused = False
        self.active_device_index: int | None = None
        self.active_device_name: str = ""
        self.active_format: dict[str, Any] | None = None
        self.audio_error: str = ""
        self._last_meter_ts = 0.0
        self._last_pcm_ts = 0.0
        self._idle_gap_sent = False

        self.capture: MultichannelAudioCapture | None = None
        self.worker = GameSubWorkerBridge(
            GAMESUB_DIR,
            language=self.settings.language,
            offset_ms=self.settings.offset_ms,
            npc_mode=self.settings.npc_mode,
            police_fast_scan=self.settings.police_fast_scan,
            media_stereo_filter=self.settings.media_stereo_filter,
            on_event=self._on_worker_event,
        )
        self._housekeeper_task: asyncio.Task[None] | None = None

    async def start(self) -> None:
        self.loop = asyncio.get_running_loop()
        self.worker.start()

        devices = list_audio_devices()
        chosen = self.settings.device_index
        if chosen is None or not any(d.index == chosen for d in devices):
            chosen = get_default_device_index()
        if chosen is not None:
            self.start_capture(chosen)
        else:
            self.audio_error = "未检测到可用的 Windows 音频设备"
            print(f"[Audio] {self.audio_error}", flush=True)

        self._housekeeper_task = asyncio.create_task(self._housekeeper())

    async def stop(self) -> None:
        if self._housekeeper_task:
            self._housekeeper_task.cancel()
            try:
                await self._housekeeper_task
            except asyncio.CancelledError:
                pass
        if self.capture:
            self.capture.stop()
            self.capture = None
        self.worker.stop()

    def _schedule_broadcast(self, message: dict[str, Any]) -> None:
        loop = self.loop
        if loop and not loop.is_closed():
            try:
                loop.call_soon_threadsafe(asyncio.create_task, self.broadcast(message))
            except RuntimeError:
                pass

    async def broadcast(self, message: dict[str, Any]) -> None:
        if not self.clients:
            return
        dead: list[WebSocket] = []
        for ws in list(self.clients):
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.clients.discard(ws)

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
            self._last_history_keys.add(dedup_key)
            if len(self._last_history_keys) > 400:
                self._last_history_keys = set(list(self._last_history_keys)[-200:])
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
        if ev.get("type") == "caption":
            added = self._record_history(ev.get("caption"))
            if added:
                ev = {**ev, "history_added": added}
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

    def start_capture(self, device_index: int) -> None:
        if self.capture:
            self.capture.stop()
            self.capture = None
        self.audio_error = ""
        self.active_format = None
        devices = list_audio_devices()
        matched = next((d for d in devices if d.index == device_index), None)
        self.active_device_index = device_index
        self.active_device_name = matched.name if matched else f"Device #{device_index}"
        self.worker.reset_stream()

        self.capture = MultichannelAudioCapture(
            device_index=device_index,
            on_pcm=self._on_pcm,
            on_idle=self._on_audio_idle,
            on_error=self._on_audio_error,
        )
        self.capture.start()
        print(
            f"[Audio] 已连接设备 #{device_index}: {self.active_device_name}"
            + (f" ({matched.sample_rate}Hz, {matched.channels}ch)" if matched else ""),
            flush=True,
        )

    def apply_settings(self, patch: dict[str, Any]) -> UserSettings:
        for key, value in patch.items():
            if value is not None and hasattr(self.settings, key):
                setattr(self.settings, key, value)
        self.settings.sanitized()
        save_settings(self.settings)

        self.worker.update_runtime_config(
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
            "audio_error": self.audio_error,
            "resource_status": self.worker.resource_status,
            "caption": self.worker.active_caption,
            "music": self.worker.active_music,
            "police": self.worker.active_police,
            "history": list(self.history),
            "clock_s": qpc_clock_us() / 1_000_000.0,
        }

    async def _housekeeper(self) -> None:
        last_police_tick = 0.0
        while True:
            await asyncio.sleep(0.08)
            for ev in self.worker.prune_expired():
                await self.broadcast(ev)
            now = time.monotonic()
            if self.worker.active_police is not None and now - last_police_tick >= 0.5:
                last_police_tick = now
                await self.broadcast({"type": "clock", "clock_s": qpc_clock_us() / 1_000_000.0})


runtime = LocalizationRuntime()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await runtime.start()
    try:
        yield
    finally:
        await runtime.stop()


app = FastAPI(title="GTA 6 Offline Localization HUD", lifespan=lifespan)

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


@app.get("/api/devices")
async def api_devices() -> dict[str, Any]:
    return {
        "devices": [asdict(d) for d in list_audio_devices()],
        "active_device_index": runtime.active_device_index,
        "active_device_name": runtime.active_device_name,
    }


@app.post("/api/device")
async def api_switch_device(req: DeviceSwitchRequest) -> dict[str, Any]:
    runtime.settings.device_index = req.device_index
    save_settings(runtime.settings)
    runtime.start_capture(req.device_index)
    await runtime.broadcast(
        {
            "type": "device_changed",
            "device_index": runtime.active_device_index,
            "device_name": runtime.active_device_name,
        }
    )
    return {"ok": True, "device_index": runtime.active_device_index, "device_name": runtime.active_device_name}


@app.get("/api/state")
async def api_state() -> dict[str, Any]:
    return runtime.snapshot()


@app.post("/api/settings")
async def api_update_settings(patch: SettingsPatch) -> dict[str, Any]:
    updated = runtime.apply_settings(patch.model_dump(exclude_none=True))
    await runtime.broadcast({"type": "settings", "settings": updated.to_dict()})
    return {"ok": True, "settings": updated.to_dict()}


@app.post("/api/pause")
async def api_toggle_pause() -> dict[str, Any]:
    runtime.paused = not runtime.paused
    if runtime.paused:
        runtime.worker.reset_stream()
    await runtime.broadcast({"type": "paused", "paused": runtime.paused})
    return {"ok": True, "paused": runtime.paused}


@app.post("/api/reset")
async def api_reset() -> dict[str, Any]:
    runtime.worker.reset_stream()
    return {"ok": True}


@app.post("/api/history/clear")
async def api_clear_history() -> dict[str, Any]:
    runtime.history.clear()
    runtime._last_history_keys.clear()
    await runtime.broadcast({"type": "history_cleared"})
    return {"ok": True}


@app.post("/api/tv-hud")
async def api_tv_hud(req: TvHudRequest) -> dict[str, Any]:
    tv_ip = (req.tv_ip if req.tv_ip is not None else runtime.settings.tv_ip).strip()
    if tv_ip and tv_ip != runtime.settings.tv_ip:
        runtime.settings.tv_ip = tv_ip
        save_settings(runtime.settings)
        await runtime.broadcast({"type": "settings", "settings": runtime.settings.to_dict()})
    active_port = int(os.environ.get("GTA6_LOC_ACTIVE_PORT") or runtime.settings.port)
    result = await asyncio.to_thread(control_tv_hud, req.action, tv_ip, active_port)
    await runtime.broadcast({"type": "tv_hud_status", "status": result})
    return result


@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket) -> None:
    await ws.accept()
    runtime.clients.add(ws)
    try:
        await ws.send_json(runtime.snapshot())
        while True:
            # Keepalive / future client commands
            await ws.receive_text()
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        runtime.clients.discard(ws)
