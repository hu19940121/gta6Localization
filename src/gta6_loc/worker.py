"""VASR v2 subprocess bridge to the bundled GameSub recognition worker.

Targets Veyra-LocalizationPlus v2.2.6.1 (816897cd) recognition layout and
independent v1.4.0 subtitle language packs (GameSub/languages/<locale>/).
"""

from __future__ import annotations

import atexit
from collections import deque
import ctypes
from enum import IntEnum
import json
import os
import queue
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import threading
import time
from typing import Any, Callable

from .audio import PcmFormat, qpc_clock_us
from .config import GAMESUB_DIR, SRC_DIR, is_valid_locale


CREDIT_TIMEOUT = "识别进程超过 3 秒未确认音频"


class CreditWatchdog:
    """Count observable wait only. Diagnostics must not advance this clock."""

    def __init__(self):
        self.last_tick = None
        self.resume_after = 0.0
        self.wait = 0.0

    def tick(self, now: float, pending: bool, progress: float) -> None:
        previous, self.last_tick = self.last_tick, now
        if not pending or previous is None:
            self.wait = 0.0
            return
        if progress >= previous:
            self.wait = 0.0
        if now - previous >= 0.25:
            self.resume_after = now + 0.25
        else:
            self.wait += max(0.0, now - max(previous, progress))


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

_RESOURCE_IDS = ("radio", "music", "npc", "police_unified")


def pack_frame(kind: FrameType, epoch: int, playout_us: int = 0, payload: bytes = b"") -> bytes:
    return HEADER.pack(MAGIC, int(kind), epoch, playout_us, len(payload), 0) + payload


def _find_native_dll(gamesub_dir: Path, dll_name: str, env_key: str) -> Path | None:
    configured = os.environ.get(env_key)
    if configured:
        candidate = Path(configured).expanduser()
        if candidate.is_file():
            return candidate.resolve()
        return None
    for candidate in (
        gamesub_dir / "app" / "gamesub" / dll_name,
        gamesub_dir / "native" / dll_name,
        gamesub_dir / dll_name,
    ):
        if candidate.is_file():
            return candidate.resolve()
    return None


def probe_native_compat(gamesub_dir: Path = GAMESUB_DIR) -> dict[str, Any]:
    """Inspect optional native acceleration libraries without mutating files."""
    compat = _find_native_dll(gamesub_dir, "gamesub_compat.dll", "GAMESUB_COMPAT_LIBRARY")
    stream = _find_native_dll(gamesub_dir, "gs_stream_native.dll", "GAMESUB_STREAM_NATIVE_DLL")
    info: dict[str, Any] = {
        "compat_dll": str(compat) if compat else None,
        "stream_dll": str(stream) if stream else None,
        "loaded": False,
        "abi_version": None,
        "gs_packed_probe": False,
        "gs_time_median21": False,
        "gs_npc_open_index": False,
        "fallback_active": True,
        "error": "",
    }
    if compat is None:
        info["error"] = "未检测到 gamesub_compat.dll，已自动使用 Python/SciPy 降级路径"
        return info
    try:
        lib = ctypes.CDLL(str(compat))
        abi = None
        if hasattr(lib, "gamesub_compat_abi_version"):
            lib.gamesub_compat_abi_version.argtypes = []
            lib.gamesub_compat_abi_version.restype = ctypes.c_uint32
            abi = int(lib.gamesub_compat_abi_version())
        info["loaded"] = True
        info["abi_version"] = abi
        info["gs_packed_probe"] = hasattr(lib, "gs_packed_probe")
        info["gs_time_median21"] = hasattr(lib, "gs_time_median21")
        info["gs_npc_open_index"] = hasattr(lib, "gs_npc_open_index")
        info["fallback_active"] = not (info["gs_packed_probe"] and info["gs_time_median21"])
        if info["fallback_active"]:
            info["error"] = "当前为旧版 gamesub_compat.dll（缺少 gs_packed_probe/gs_time_median21），已自动降级兼容运行；放入 v2.2.6.1 新版 DLL 可启用完整原生加速"
    except OSError as exc:
        info["error"] = f"无法加载 gamesub_compat.dll（已回退 Python 路径）: {exc}"
    return info


def list_installed_languages(gamesub_dir: Path = GAMESUB_DIR) -> list[dict[str, Any]]:
    """Read-only scan of GameSub/languages/<locale>/*.sqlite language packs."""
    lang_root = gamesub_dir / "languages"
    if not lang_root.is_dir():
        return []
    packs: list[dict[str, Any]] = []
    try:
        entries = sorted(lang_root.iterdir(), key=lambda p: p.name.lower())
    except OSError:
        return []
    for entry in entries:
        if entry.is_symlink() or not entry.is_dir() or not is_valid_locale(entry.name):
            continue
        resources = [
            rid for rid in _RESOURCE_IDS
            if (entry / f"{rid}.sqlite").is_file() or (entry / f"{rid}.bundled.sqlite").is_file()
        ]
        if resources:
            packs.append({"locale": entry.name, "resources": resources})
    return packs


def inspect_setup_warnings(gamesub_dir: Path = GAMESUB_DIR, language: str = "zh-Hans") -> list[str]:
    """Return actionable manual-install hints for v2.2.6.1 resources + v1.4.0 language packs."""
    warnings: list[str] = []
    request_file = gamesub_dir / "prepare-needed.txt"
    ready_file = gamesub_dir / "prepare-ready.txt"
    if request_file.is_file():
        prepared = False
        if ready_file.is_file():
            try:
                prepared = request_file.read_bytes() == ready_file.read_bytes()
            except OSError:
                prepared = False
        if not prepared:
            warnings.append(
                "检测到未解包的 v2.2.6.1 压缩资源，请先运行 "
                "GameSub\\runtime\\python.exe -m gamesub.prepare_resources GameSub 完成首次准备"
            )
    manifest = gamesub_dir / "resources.json"
    if not manifest.is_file():
        warnings.append(
            "缺少 GameSub/resources.json：请手动下载 Veyra-LocalizationPlus v2.2.6.1 完整包并展开至 GameSub/，"
            "同时将 v1.4.0 字幕语言包解压至 GameSub/languages/（详见 docs/upstream-2.2.6.1.md）"
        )
        return warnings

    try:
        doc = json.loads(manifest.read_text(encoding="utf-8"))
        rows = doc.get("resources") if isinstance(doc, dict) else None
    except (OSError, ValueError):
        rows = None
    if isinstance(rows, list):
        uses_recognition_layout = any(
            isinstance(r, dict) and str(r.get("database", "")).replace("\\", "/").startswith("recognition/")
            for r in rows if isinstance(r, dict) and r.get("enabled", True)
        )
        has_manifest_subtitles = any(
            isinstance(r, dict) and r.get("subtitles")
            for r in rows if isinstance(r, dict) and r.get("enabled", True)
        )
        if uses_recognition_layout and not has_manifest_subtitles:
            lang_dir = gamesub_dir / "languages" / language
            if not lang_dir.is_dir():
                warnings.append(
                    f"未检测到语言包目录 GameSub/languages/{language}/："
                    f"请从 GTAVI-LocalizationPlus-Translations v1.4.0 下载 pack.{language}.zip 并解压至 GameSub/languages/"
                )
        music_row = next((r for r in rows if isinstance(r, dict) and r.get("id") == "music" and r.get("enabled", True)), None)
        if uses_recognition_layout and music_row is not None:
            ml_rel = music_row.get("mission_lyrics") or "recognition/music/mission-lyrics.json"
            if not (gamesub_dir / ml_rel).is_file():
                warnings.append("未找到剧情歌曲识别库 GameSub/recognition/music/mission-lyrics.json，剧情同步电影式歌词暂不可用")
    return warnings


class GameSubWorkerBridge:
    """Manages GameSub's embedded Python worker via VASR v2 stdin + NDJSON stdout."""

    def __init__(
        self,
        gamesub_dir: Path = GAMESUB_DIR,
        *,
        language: str = "zh-Hans",
        offset_ms: int = 0,
        recognition_profile: str = "precision",
        npc_mode: str = "precision",
        police_fast_scan: bool = True,
        media_stereo_filter: bool = True,
        on_event: Callable[[dict[str, Any]], None] | None = None,
    ) -> None:
        self.gamesub_dir = gamesub_dir
        self.language = language
        self.offset_ms = offset_ms
        self.recognition_profile = recognition_profile
        self.metrics: dict[str, Any] = {}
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
        self._outbox: queue.Queue[bytes] = queue.Queue(maxsize=64)
        self._started_at = 0.0
        self._write_error = ""
        self._writing_since = 0.0
        self.dropped_frames = 0
        self.last_caption_age_ms: float | None = None

        self.ready = False
        self.native_pcm = False
        self.epoch = 1
        self.in_flight_bytes = 0
        self.last_credit_ts = 0.0
        self.watchdog = CreditWatchdog()
        self.healthy_since = None
        self.current_format: PcmFormat | None = None
        self.config_sent_for_epoch = False
        self.gap_pending = False
        self.stderr_tail: deque[str] = deque(maxlen=40)
        self.native_info: dict[str, Any] = probe_native_compat(gamesub_dir)

        # Persists armed mission cues across language switches / worker restarts;
        # cleared on explicit stream reset or app exit.
        self._mission_session_path = (
            Path(tempfile.gettempdir()) / f"gta6loc-mission-session-{os.getpid()}-{id(self)}.json"
        )
        atexit.register(self._cleanup_mission_session)

        self.resource_status: dict[str, Any] = {
            "stage": "idle",  # idle | loading | ready | partial | error
            "loaded": 0,
            "loading": 0,
            "channels": [],
            "issues": [],
            "language": language,
            "message": "正在准备字幕识别引擎…",
        }
        self.active_caption: dict[str, Any] | None = None
        self.active_music: dict[str, Any] | None = None
        self.active_police: dict[str, Any] | None = None

    def _cleanup_mission_session(self) -> None:
        try:
            self._mission_session_path.unlink(missing_ok=True)
        except OSError:
            pass

    def setup_warnings(self) -> list[str]:
        return inspect_setup_warnings(self.gamesub_dir, self.language)

    def _emit(self, payload: dict[str, Any]) -> None:
        if self.on_event:
            try:
                self.on_event(payload)
            except Exception:
                pass

    def _resolve_launch(self) -> tuple[Path, list[str]]:
        bundled_python = self.gamesub_dir / "runtime" / "python.exe"
        python_exe = bundled_python if bundled_python.is_file() else Path(sys.executable)

        request_file = self.gamesub_dir / "prepare-needed.txt"
        ready_file = self.gamesub_dir / "prepare-ready.txt"
        if request_file.is_file():
            prepared = False
            if ready_file.is_file():
                try:
                    prepared = request_file.read_bytes() == ready_file.read_bytes()
                except OSError:
                    prepared = False
            if not prepared:
                raise FileNotFoundError(
                    "检测到尚未解包的 v2.2.6.1 压缩资源包：请先运行 "
                    "GameSub\\runtime\\python.exe -m gamesub.prepare_resources GameSub"
                    "（或运行一次 Veyra.exe）完成首次资源准备后再重启本服务。"
                )

        manifest = self.gamesub_dir / "resources.json"
        if not manifest.is_file():
            raise FileNotFoundError(
                "缺少 GameSub/resources.json：请手动下载 Veyra-LocalizationPlus v2.2.6.1 资源包展开至 GameSub/，"
                "并将 GTAVI-LocalizationPlus-Translations v1.4.0 语言包解压至 GameSub/languages/"
                "（详见 docs/upstream-2.2.6.1.md）。"
            )

        # Prefer repo-tracked src/gamesub even when embedded python312._pth ignores PYTHONPATH.
        has_repo_gamesub = (SRC_DIR / "gamesub" / "__main__.py").is_file()
        bootstrap = (
            "import sys; sys.path.insert(0, sys.argv[1]); "
            "import os; from gta6_loc.recognition import install; "
            "install(os.environ['GTA6_LOC_PROFILE']); "
            "from gamesub.__main__ import main; raise SystemExit(main(sys.argv[2:]))"
        )
        base_cmd = (
            [str(python_exe), "-X", "utf8", "-u", "-c", bootstrap, str(SRC_DIR)]
            if has_repo_gamesub
            else [str(python_exe), "-X", "utf8", "-u", "-m", "gamesub"]
        )

        args = base_cmd + [
            "--resources",
            str(manifest),
            "--language",
            self.language,
            "--language-root",
            str(self.gamesub_dir),
            "veyra-worker",
        ]
        return python_exe, args

    def start(self) -> None:
        self.stop()
        with self._lock:
            self._outbox = queue.Queue(maxsize=64)
            self._write_error = ""
            self._writing_since = 0.0
            self.last_credit_ts = 0.0
            self.watchdog = CreditWatchdog()
            self.healthy_since = None
            self.metrics = {}
            self.last_caption_age_ms = None
            self.native_info = probe_native_compat(self.gamesub_dir)
            self._emit({"type": "clear"})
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
            env["GTA6_LOC_PROFILE"] = self.recognition_profile
            env["OPENBLAS_NUM_THREADS"] = "1"
            env["OMP_NUM_THREADS"] = "1"
            env["GAMESUB_OBS_PORT"] = "0"  # Handled by our FastAPI Web HUD
            env["GAMESUB_POLICE_FAST_SCAN"] = "1" if self.police_fast_scan else "0"
            env["GAMESUB_MISSION_SESSION"] = str(self._mission_session_path)
            for env_key, dll_name in (
                ("GAMESUB_COMPAT_LIBRARY", "gamesub_compat.dll"),
                ("GAMESUB_STREAM_NATIVE_DLL", "gs_stream_native.dll"),
            ):
                if env_key not in env:
                    found = _find_native_dll(self.gamesub_dir, dll_name, env_key)
                    if found is not None:
                        env[env_key] = str(found)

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
            self._started_at = time.monotonic()
            threading.Thread(target=self._write_loop, args=(proc, self._outbox),
                             name="GameSubWorkerStdin", daemon=True).start()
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
        # Never block the restart path on a stuck pipe. The writer owns stdin.
        try:
            self._outbox.put_nowait(pack_frame(FrameType.QUIT, self.epoch))
        except queue.Full:
            proc.kill()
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
        language: str | None = None,
    ) -> None:
        self.resource_status = {
            "stage": stage,
            "loaded": loaded,
            "loading": loading,
            "channels": channels if channels is not None else self.resource_status.get("channels", []),
            "issues": issues,
            "language": language or self.language,
            "message": message,
        }
        self._emit({"type": "resource_status", "status": self.resource_status})

    def _write_loop(self, proc: subprocess.Popen[bytes], outbox: queue.Queue[bytes]) -> None:
        assert proc.stdin is not None
        try:
            while proc.poll() is None:
                try:
                    data = outbox.get(timeout=0.5)
                except queue.Empty:
                    continue
                if self._proc is proc:
                    self._writing_since = time.monotonic()
                view = memoryview(data)
                while view:
                    written = proc.stdin.write(view)
                    if not written:
                        raise BrokenPipeError("管道写入失败")
                    view = view[written:]
                if self._proc is proc:
                    self._writing_since = 0.0
                if HEADER.unpack_from(data)[1] == FrameType.QUIT:
                    return
        except OSError as exc:
            if self._proc is proc:
                self._write_error = str(exc)
        finally:
            proc.stdin.close()

    def _write_raw(self, data: bytes) -> bool:
        if self._proc is None or self._write_error:
            return False
        try:
            self._outbox.put_nowait(data)
            return True
        except queue.Full:
            self._write_error = "识别管道队列已满"
            return False

    def tick_watchdog(self, now: float) -> None:
        with self._lock:
            self.watchdog.tick(now, bool(self.in_flight_bytes), self.last_credit_ts)

    def failure_reason(self) -> str:
        proc = self._proc
        if self._stopping or proc is None:
            return ""
        now = time.monotonic()
        if proc.poll() is not None:
            return "识别进程已退出"
        if self._write_error:
            return self._write_error
        if now < self.watchdog.resume_after:
            return ""
        if self._writing_since and now - self._writing_since > 3:
            return "音频管道写入超时"
        if self.in_flight_bytes and self.watchdog.wait >= 3 and now - self.last_credit_ts >= 3:
            return CREDIT_TIMEOUT
        if not self.ready and now - self._started_at > 45:
            return "识别进程启动超时"
        return ""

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
        recognition_profile: str | None = None,
        npc_mode: str | None = None,
        language: str | None = None,
        police_fast_scan: bool | None = None,
        media_stereo_filter: bool | None = None,
    ) -> None:
        restart_needed = False
        with self._lock:
            if recognition_profile is not None and recognition_profile != self.recognition_profile:
                self.recognition_profile = recognition_profile
                restart_needed = True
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
                    self._emit({"type": "caption", "caption": None})
                    self._emit({"type": "music", "music": None})
                    changed = True
            if npc_mode is not None and npc_mode in ("precision", "completion") and npc_mode != self.npc_mode:
                self.npc_mode = npc_mode
                self.npc_mode_revision += 1
                self.active_caption = None
                self._emit({"type": "caption", "caption": None})
                changed = True
            if media_stereo_filter is not None and bool(media_stereo_filter) != self.media_stereo_filter:
                self.media_stereo_filter = bool(media_stereo_filter)
                changed = True
            if changed and self.ready:
                self._send_config_locked()

    def reset_stream(self, *, clear_mission_session: bool = False) -> None:
        with self._lock:
            if clear_mission_session:
                self._cleanup_mission_session()
            self.epoch += 1
            self.config_sent_for_epoch = False
            self.gap_pending = False
            self.active_caption = None
            self.active_music = None
            self.active_police = None
            self.last_caption_age_ms = None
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

            # The independent watchdog also runs when no more PCM arrives.
            if self.in_flight_bytes + len(payload) > credit_limit or self._write_error:
                self.dropped_frames += frame_count
                return

            offset_frames = 0
            while offset_frames < frame_count:
                take = min(max_frames_per_chunk, frame_count - offset_frames)
                start_b = offset_frames * bytes_per_frame
                chunk = payload[start_b : start_b + take * bytes_per_frame]
                chunk_playout_us = playout_us + offset_frames * 1_000_000 // fmt.sample_rate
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
                with self._lock:
                    if proc is not self._proc:
                        return
                    self._handle_worker_event(event)
        except OSError:
            pass
        finally:
            code = proc.poll()
            with self._lock:
                if self._stopping or self._proc is not proc:
                    return
                self.ready = False
                self.active_caption = self.active_music = self.active_police = None
                self._write_error = "识别进程输出已中断"
                self._emit({"type": "clear"})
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
        if kind == "hud_metrics":
            self.metrics = {"profile": ev["profile"], "channels": ev["channels"],
                            "cpu_seconds": ev.get("cpu_seconds", 0)}
            return

        if kind == "credit":
            consumed = int(ev.get("bytes", 0))
            with self._lock:
                if consumed > 0 and self.in_flight_bytes:
                    self.in_flight_bytes = max(0, self.in_flight_bytes - consumed)
                    self.last_credit_ts = time.monotonic()
                    self.watchdog.wait = 0.0
                    if self.healthy_since is None:
                        self.healthy_since = self.last_credit_ts
            return

        if kind == "ready":
            with self._lock:
                protocols = ev.get("audio_protocols") or [PROTOCOL_V1]
                self.native_pcm = PROTOCOL_V2 in protocols
                self.ready = True
                channels = ev.get("channels") or []
                lang = str(ev.get("language") or self.language)
                self._send_config_locked()
            self._set_resource_status(
                stage="loading" if ev.get("reports_resource_status") else "ready",
                loaded=0 if ev.get("reports_resource_status") else 1,
                loading=len(channels) if ev.get("reports_resource_status") else 0,
                channels=channels,
                language=lang,
                issues=[],
                message="识别引擎已就绪，正在载入四类字幕库…" if ev.get("reports_resource_status") else "字幕库已就绪，监听中",
            )
            return

        if kind == "resource_status":
            loaded = int(ev.get("loaded", 0))
            loading = int(ev.get("loading", 0))
            issues = ev.get("issues") or []
            lang = str(ev.get("language") or self.language)
            if loading > 0:
                stage = "loading"
                msg = f"正在加载字幕资源 ({loaded}/{loaded + loading})…"
            elif loaded > 0 and not issues:
                stage = "ready"
                msg = f"全部 {loaded} 类字幕资源已就绪（{lang}），正在监听音频"
            elif loaded > 0:
                stage = "partial"
                msg = f"已加载 {loaded} 类资源，部分资源或语言包未就绪"
            else:
                stage = "error"
                msg = "字幕资源未能加载，请检查 GameSub/resources.json 与语言包"
            self._set_resource_status(
                stage=stage, loaded=loaded, loading=loading, issues=issues, message=msg, language=lang
            )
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
            reason = str(ev.get("reason") or "")
            with self._lock:
                self.active_police = status
            payload: dict[str, Any] = {"type": "police", "status": status, "clock_s": now_us / 1_000_000.0}
            if reason:
                payload["reason"] = reason
            self._emit(payload)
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

            if ev.get("playout_us"):
                self.last_caption_age_ms = round((now_us - int(ev["playout_us"])) / 1000, 1)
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
