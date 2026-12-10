"""VASR v2 subprocess bridge to the bundled GameSub recognition worker."""

from __future__ import annotations

from collections import deque
from enum import IntEnum
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import threading
import time
from typing import Any, Callable

from .audio import PcmFormat, qpc_clock_us
from .config import CONFIG_DIR, GAMESUB_DIR, SRC_DIR


class FrameType(IntEnum):
    CONFIG = 1
    RESET = 2
    AUDIO = 3
    QUIT = 4
    GAP = 5


HEADER = struct.Struct("<IIQqII")
MAGIC = 0x52534156  # 'VASR'
PROTOCOL_V1 = 1
PROTOCOL_V2 = 2
MAX_PAYLOAD_V2 = 16384


def pack_frame(kind: FrameType, epoch: int, playout_us: int = 0, payload: bytes = b"") -> bytes:
    return HEADER.pack(MAGIC, int(kind), epoch, playout_us, len(payload), 0) + payload


class GameSubWorkerBridge:
    """Manages GameSub's embedded Python worker via VASR v2 stdin + NDJSON stdout."""

    def __init__(
        self,
        gamesub_dir: Path = GAMESUB_DIR,
        *,
        language: str = "zh-Hans",
        offset_ms: int = 0,
        npc_mode: str = "precision",
        police_fast_scan: bool = True,
        media_stereo_filter: bool = True,
        on_event: Callable[[dict[str, Any]], None] | None = None,
    ) -> None:
        self.gamesub_dir = gamesub_dir
        self.language = language
        self.offset_ms = offset_ms
        self.npc_mode = npc_mode
        self.npc_mode_revision = 0
        self.police_fast_scan = police_fast_scan
        self.media_stereo_filter = bool(media_stereo_filter)
        self.on_event = on_event

        self._lock = threading.RLock()
        self._proc: subprocess.Popen[bytes] | None = None
        self._stdout_thread: threading.Thread | None = None
        self._stderr_thread: threading.Thread | None = None
        self._stopping = False

        self.ready = False
        self.native_pcm = False
        self.epoch = 1
        self.in_flight_bytes = 0
        self.last_credit_ts = 0.0
        self.current_format: PcmFormat | None = None
        self.config_sent_for_epoch = False
        self.gap_pending = False
        self.stderr_tail: deque[str] = deque(maxlen=40)

        self.resource_status: dict[str, Any] = {
            "stage": "idle",  # idle | loading | ready | partial | error
            "loaded": 0,
            "loading": 0,
            "channels": [],
            "issues": [],
            "message": "正在准备字幕识别引擎…",
        }
        self.active_caption: dict[str, Any] | None = None
        self.active_music: dict[str, Any] | None = None
        self.active_police: dict[str, Any] | None = None

    def _emit(self, payload: dict[str, Any]) -> None:
        if self.on_event:
            try:
                self.on_event(payload)
            except Exception:
                pass

    def _resolve_launch(self) -> tuple[Path, list[str]]:
        bundled_python = self.gamesub_dir / "runtime" / "python.exe"
        python_exe = bundled_python if bundled_python.is_file() else Path(sys.executable)

        manifest = self.gamesub_dir / "resources.json"
        if not manifest.is_file() and self.gamesub_dir.is_dir() and (CONFIG_DIR / "resources.json").is_file():
            try:
                manifest.write_bytes((CONFIG_DIR / "resources.json").read_bytes())
            except OSError:
                pass

        # Prefer repo-tracked src/gamesub even when embedded python312._pth ignores PYTHONPATH.
        has_repo_gamesub = (SRC_DIR / "gamesub" / "__main__.py").is_file()
        bootstrap = (
            "import sys; sys.path.insert(0, sys.argv[1]); "
            "from gamesub.__main__ import main; raise SystemExit(main(sys.argv[2:]))"
        )
        base_cmd = (
            [str(python_exe), "-X", "utf8", "-u", "-c", bootstrap, str(SRC_DIR)]
            if has_repo_gamesub
            else [str(python_exe), "-X", "utf8", "-u", "-m", "gamesub"]
        )

        if manifest.is_file():
            args = base_cmd + [
                "--resources",
                str(manifest),
                "--language",
                self.language,
                "veyra-worker",
            ]
            return python_exe, args

        # Fallback for single-library installs
        candidates = (
            ("Radio_library_CHT.sqlite", "library.sqlite", "Radio_library_CHS.sqlite")
            if self.language == "zh-Hant"
            else ("Radio_library_CHS.sqlite", "library.sqlite", "Radio_library_CHT.sqlite")
        )
        db = next((self.gamesub_dir / name for name in candidates if (self.gamesub_dir / name).is_file()), None)
        cfg = self.gamesub_dir / "engine.json"
        if not cfg.is_file():
            cfg = CONFIG_DIR / "engine.json"
        if db is None or not cfg.is_file():
            raise FileNotFoundError(
                "缺少 GameSub/resources.json 或四库数据库（请将 GameSub 运行库与四库放入 GameSub/ 目录）"
            )
        args = base_cmd + [
            "--db",
            str(db),
            "--config",
            str(cfg),
            "veyra-worker",
        ]
        return python_exe, args

    def start(self) -> None:
        with self._lock:
            self.stop()
            self._stopping = False
            self.ready = False
            self.native_pcm = False
            self.in_flight_bytes = 0
            self.current_format = None
            self.config_sent_for_epoch = False
            self.gap_pending = False
            self.stderr_tail.clear()
            self.active_caption = None
            self.active_music = None
            self.active_police = None
            self.epoch += 1

            try:
                _, cmd = self._resolve_launch()
            except Exception as exc:
                self._set_resource_status(
                    stage="error",
                    loaded=0,
                    loading=0,
                    issues=[{"channel": "manifest", "message": str(exc)}],
                    message=str(exc),
                )
                return

            env = os.environ.copy()
            env["OPENBLAS_NUM_THREADS"] = "1"
            env["OMP_NUM_THREADS"] = "1"
            env["GAMESUB_OBS_PORT"] = "0"  # Handled by our FastAPI Web HUD
            env["GAMESUB_POLICE_FAST_SCAN"] = "1" if self.police_fast_scan else "0"
            for env_key, dll_name in (
                ("GAMESUB_COMPAT_LIBRARY", "gamesub_compat.dll"),
                ("GAMESUB_STREAM_NATIVE_DLL", "gs_stream_native.dll"),
            ):
                if env_key not in env:
                    for candidate in (
                        self.gamesub_dir / "app" / "gamesub" / dll_name,
                        self.gamesub_dir / "native" / dll_name,
                        self.gamesub_dir / dll_name,
                    ):
                        if candidate.is_file():
                            env[env_key] = str(candidate.resolve())
                            break

            creationflags = 0
            if sys.platform == "win32":
                creationflags = (
                    getattr(subprocess, "CREATE_NO_WINDOW", 0)
                    | getattr(subprocess, "BELOW_NORMAL_PRIORITY_CLASS", 0)
                )

            self._set_resource_status(
                stage="loading",
                loaded=0,
                loading=4,
                issues=[],
                message="正在启动字幕识别引擎并加载数据库…",
            )
            try:
                self._proc = subprocess.Popen(
                    cmd,
                    cwd=str(self.gamesub_dir),
                    env=env,
                    stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    bufsize=0,
                    creationflags=creationflags,
                )
            except Exception as exc:
                self._set_resource_status(
                    stage="error",
                    loaded=0,
                    loading=0,
                    issues=[{"channel": "worker", "message": str(exc)}],
                    message=f"无法启动字幕引擎: {exc}",
                )
                return

            proc = self._proc
            self._stdout_thread = threading.Thread(
                target=self._read_stdout, args=(proc,), name="GameSubWorkerStdout", daemon=True
            )
            self._stderr_thread = threading.Thread(
                target=self._read_stderr, args=(proc,), name="GameSubWorkerStderr", daemon=True
            )
            self._stdout_thread.start()
            self._stderr_thread.start()

    def stop(self) -> None:
        with self._lock:
            proc = self._proc
            self._proc = None
            self._stopping = True
            self.ready = False
            self.in_flight_bytes = 0
        if proc is None:
            return
        try:
            if proc.stdin and proc.poll() is None:
                proc.stdin.write(pack_frame(FrameType.QUIT, self.epoch))
                proc.stdin.flush()
                proc.stdin.close()
        except OSError:
            pass
        try:
            proc.wait(timeout=1.5)
        except subprocess.TimeoutExpired:
            proc.kill()
            try:
                proc.wait(timeout=1.0)
            except subprocess.TimeoutExpired:
                pass

    def _set_resource_status(
        self,
        *,
        stage: str,
        loaded: int,
        loading: int,
        issues: list[dict[str, Any]],
        message: str,
        channels: list[str] | None = None,
    ) -> None:
        self.resource_status = {
            "stage": stage,
            "loaded": loaded,
            "loading": loading,
            "channels": channels if channels is not None else self.resource_status.get("channels", []),
            "issues": issues,
            "message": message,
        }
        self._emit({"type": "resource_status", "status": self.resource_status})

    def _write_raw(self, data: bytes) -> bool:
        proc = self._proc
        if proc is None or proc.stdin is None or proc.poll() is not None:
            return False
        try:
            proc.stdin.write(data)
            proc.stdin.flush()
            return True
        except OSError:
            return False

    def _send_config_locked(self, fmt: PcmFormat | None = None) -> bool:
        if not self.ready:
            return False
        target_fmt = fmt or self.current_format
        cfg: dict[str, Any] = {
            "protocol": PROTOCOL_V2 if (self.native_pcm and target_fmt is not None) else PROTOCOL_V1,
            "offset_ms": int(self.offset_ms),
            "npc_mode": self.npc_mode,
            "npc_mode_revision": int(self.npc_mode_revision),
            "media_stereo_filter": bool(self.media_stereo_filter),
        }
        if cfg["protocol"] == PROTOCOL_V2 and target_fmt is not None:
            cfg["sample_rate"] = int(target_fmt.sample_rate)
            cfg["channels"] = int(target_fmt.channels)
            cfg["channel_mask"] = int(target_fmt.channel_mask)
            cfg["sample_format"] = "f32le"
        body = json.dumps(cfg, separators=(",", ":")).encode("utf-8")
        ok = self._write_raw(pack_frame(FrameType.CONFIG, self.epoch, 0, body))
        if ok:
            self.config_sent_for_epoch = True
        return ok

    def update_runtime_config(
        self,
        *,
        offset_ms: int | None = None,
        npc_mode: str | None = None,
        language: str | None = None,
        police_fast_scan: bool | None = None,
        media_stereo_filter: bool | None = None,
    ) -> None:
        restart_needed = False
        with self._lock:
            if language is not None and language != self.language:
                self.language = language
                restart_needed = True
            if police_fast_scan is not None and police_fast_scan != self.police_fast_scan:
                self.police_fast_scan = police_fast_scan
                restart_needed = True
            if restart_needed:
                if offset_ms is not None:
                    self.offset_ms = max(-5000, min(5000, int(offset_ms)))
                if npc_mode is not None and npc_mode in ("precision", "completion"):
                    self.npc_mode = npc_mode
                    self.npc_mode_revision += 1
                if media_stereo_filter is not None:
                    self.media_stereo_filter = bool(media_stereo_filter)
        if restart_needed:
            self.start()
            return

        with self._lock:
            changed = False
            if offset_ms is not None:
                clamped = max(-5000, min(5000, int(offset_ms)))
                if clamped != self.offset_ms:
                    self.offset_ms = clamped
                    self.active_caption = None
                    self.active_music = None
                    changed = True
            if npc_mode is not None and npc_mode in ("precision", "completion") and npc_mode != self.npc_mode:
                self.npc_mode = npc_mode
                self.npc_mode_revision += 1
                self.active_caption = None
                changed = True
            if media_stereo_filter is not None and bool(media_stereo_filter) != self.media_stereo_filter:
                self.media_stereo_filter = bool(media_stereo_filter)
                changed = True
            if changed and self.ready:
                self._send_config_locked()

    def reset_stream(self) -> None:
        with self._lock:
            self.epoch += 1
            self.config_sent_for_epoch = False
            self.gap_pending = False
            self.active_caption = None
            self.active_music = None
            self.active_police = None
            if self.ready:
                self._write_raw(pack_frame(FrameType.RESET, self.epoch))
                self._send_config_locked()
        self._emit({"type": "clear"})

    def mark_gap(self) -> None:
        with self._lock:
            if self.ready and not self.gap_pending:
                self.gap_pending = True
                self._write_raw(pack_frame(FrameType.GAP, self.epoch))

    def send_pcm(self, payload: bytes, frame_count: int, playout_us: int, fmt: PcmFormat) -> None:
        with self._lock:
            if not self.ready or self._proc is None:
                return
            if self.current_format != fmt:
                self.current_format = fmt
                self.epoch += 1
                self.config_sent_for_epoch = False
                self._write_raw(pack_frame(FrameType.RESET, self.epoch))
                self._send_config_locked(fmt)
            elif not self.config_sent_for_epoch:
                self._send_config_locked(fmt)

            self.gap_pending = False
            bytes_per_frame = 4 * fmt.channels
            max_frames_per_chunk = max(1, MAX_PAYLOAD_V2 // bytes_per_frame)
            credit_limit = max(MAX_PAYLOAD_V2 * 2, int(fmt.sample_rate * bytes_per_frame * 0.16))

            # If worker hasn't returned credit for >3s, drop silently rather than blocking audio thread.
            if self.in_flight_bytes > credit_limit:
                if time.monotonic() - self.last_credit_ts > 3.0:
                    # Recover gracefully if credit accounting drifted
                    self.in_flight_bytes = 0
                else:
                    return

            offset_frames = 0
            while offset_frames < frame_count:
                take = min(max_frames_per_chunk, frame_count - offset_frames)
                start_b = offset_frames * bytes_per_frame
                chunk = payload[start_b : start_b + take * bytes_per_frame]
                chunk_playout_us = playout_us + offset_frames * 1_000_000 // fmt.sample_rate
                if self.in_flight_bytes + len(chunk) > credit_limit:
                    break
                if not self._write_raw(pack_frame(FrameType.AUDIO, self.epoch, chunk_playout_us, chunk)):
                    break
                if self.in_flight_bytes == 0:
                    self.last_credit_ts = time.monotonic()
                self.in_flight_bytes += len(chunk)
                offset_frames += take

    def prune_expired(self) -> list[dict[str, Any]]:
        """Clear expired caption/music snapshots using the shared QPC clock."""
        events: list[dict[str, Any]] = []
        now_us = qpc_clock_us()
        with self._lock:
            if self.active_caption is not None:
                until = self.active_caption.get("valid_until_us")
                if until and now_us >= until:
                    self.active_caption = None
                    events.append({"type": "caption", "caption": None})
            if self.active_music is not None:
                until = self.active_music.get("valid_until_us")
                if until and now_us >= until:
                    self.active_music = None
                    events.append({"type": "music", "music": None})
        return events

    def _read_stderr(self, proc: subprocess.Popen[bytes]) -> None:
        assert proc.stderr is not None
        try:
            for raw in proc.stderr:
                line = raw.decode("utf-8", errors="replace").strip()
                if line:
                    self.stderr_tail.append(line)
        except OSError:
            pass

    def _read_stdout(self, proc: subprocess.Popen[bytes]) -> None:
        assert proc.stdout is not None
        try:
            for raw in proc.stdout:
                line = raw.decode("utf-8", errors="replace").strip()
                if not line:
                    continue
                try:
                    event = json.loads(line)
                except ValueError:
                    continue
                if not isinstance(event, dict):
                    continue
                self._handle_worker_event(event)
        except OSError:
            pass
        finally:
            code = proc.poll()
            with self._lock:
                stopping = self._stopping or self._proc is not proc
                if self._proc is proc:
                    self.ready = False
            if not stopping:
                detail = " | ".join(list(self.stderr_tail)[-3:])
                msg = f"字幕识别进程意外退出 (code={code})"
                if detail:
                    msg += f"：{detail[-240:]}"
                self._set_resource_status(
                    stage="error",
                    loaded=0,
                    loading=0,
                    issues=[{"channel": "worker", "message": msg}],
                    message=msg,
                )

    def _handle_worker_event(self, ev: dict[str, Any]) -> None:
        kind = ev.get("event")
        if kind == "credit":
            consumed = int(ev.get("bytes", 0))
            with self._lock:
                self.in_flight_bytes = max(0, self.in_flight_bytes - consumed)
                self.last_credit_ts = time.monotonic()
            return

        if kind == "ready":
            with self._lock:
                protocols = ev.get("audio_protocols") or [PROTOCOL_V1]
                self.native_pcm = PROTOCOL_V2 in protocols
                self.ready = True
                channels = ev.get("channels") or []
                self._send_config_locked()
            self._set_resource_status(
                stage="loading" if ev.get("reports_resource_status") else "ready",
                loaded=0 if ev.get("reports_resource_status") else 1,
                loading=len(channels) if ev.get("reports_resource_status") else 0,
                channels=channels,
                issues=[],
                message="识别引擎已就绪，正在载入四类字幕库…" if ev.get("reports_resource_status") else "字幕库已就绪，监听中",
            )
            return

        if kind == "resource_status":
            loaded = int(ev.get("loaded", 0))
            loading = int(ev.get("loading", 0))
            issues = ev.get("issues") or []
            if loading > 0:
                stage = "loading"
                msg = f"正在加载字幕资源 ({loaded}/{loaded + loading})…"
            elif loaded > 0 and not issues:
                stage = "ready"
                msg = f"全部 {loaded} 类字幕资源已就绪，正在监听音频"
            elif loaded > 0:
                stage = "partial"
                msg = f"已加载 {loaded} 类资源，部分资源未就绪"
            else:
                stage = "error"
                msg = "字幕资源未能加载"
            self._set_resource_status(stage=stage, loaded=loaded, loading=loading, issues=issues, message=msg)
            return

        if kind == "error":
            issues = ev.get("issues") or []
            msg = str(ev.get("message") or "字幕引擎报错")
            self._set_resource_status(stage="error", loaded=0, loading=0, issues=issues, message=msg)
            return

        if kind not in ("caption", "music", "police"):
            return

        with self._lock:
            if int(ev.get("epoch", -1)) != self.epoch:
                return
            if int(ev.get("offset_ms", self.offset_ms + 99999)) != self.offset_ms:
                return
            if str(ev.get("npc_mode", self.npc_mode)) != self.npc_mode:
                return
            if int(ev.get("npc_mode_revision", self.npc_mode_revision)) != self.npc_mode_revision:
                return

        now_us = qpc_clock_us()

        if kind == "police":
            status = ev.get("status")
            with self._lock:
                self.active_police = status
            self._emit({"type": "police", "status": status, "clock_s": now_us / 1_000_000.0})
            return

        if kind == "music":
            song = ev.get("music")
            if song and int(song.get("valid_until_us") or 0) <= now_us:
                song = None
            with self._lock:
                self.active_music = song
            self._emit({"type": "music", "music": song, "clock_s": now_us / 1_000_000.0})
            return

        if kind == "caption":
            until_us = ev.get("valid_until_us")
            source = str(ev.get("source") or "")
            translation = str(ev.get("translation") or "")
            if not (source or translation) or (until_us is not None and int(until_us) <= now_us):
                with self._lock:
                    self.active_caption = None
                self._emit({"type": "caption", "caption": None, "clock_s": now_us / 1_000_000.0})
                return

            raw_channels = ev.get("channels") or []
            channels = []
            for entry in raw_channels:
                c_until = entry.get("valid_until_us")
                if c_until is not None and int(c_until) <= now_us:
                    continue
                c_src = str(entry.get("source_text") or "")
                c_tr = str(entry.get("translated_text") or "")
                if not (c_src or c_tr):
                    continue
                channels.append(
                    {
                        "channel": str(entry.get("channel") or ""),
                        "source_kind": str(entry.get("source_kind") or entry.get("channel") or ""),
                        "original": c_src,
                        "translation": c_tr,
                        "audio_id": str(entry.get("audio_id") or ""),
                        "speaker_role": str(entry.get("speaker_role") or entry.get("speaker") or ""),
                        "presentation_id": str(entry.get("presentation_id") or ""),
                        "valid_until_us": int(c_until) if c_until is not None else int(until_us or 0),
                    }
                )

            payload = {
                "source_kind": str(ev.get("source_kind") or ""),
                "original": source,
                "translation": translation,
                "audio_id": str(ev.get("audio_id") or ""),
                "speaker_role": str(ev.get("speaker_role") or ev.get("speaker") or ""),
                "presentation_id": str(ev.get("presentation_id") or ""),
                "valid_until_us": int(until_us or 0),
                "channels": channels,
            }
            with self._lock:
                self.active_caption = payload
            self._emit({"type": "caption", "caption": payload, "clock_s": now_us / 1_000_000.0})
