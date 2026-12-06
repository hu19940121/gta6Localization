"""Entry point for GTA 6 Offline Audio-Fingerprint Localization Web HUD."""

from __future__ import annotations

import os
import socket
import subprocess
import sys

import uvicorn

from gta6_loc.config import GAMESUB_DIR, load_settings


def get_lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"


def ensure_resources_prepared() -> None:
    need = GAMESUB_DIR / "prepare-needed.txt"
    ready = GAMESUB_DIR / "prepare-ready.txt"
    manifest = GAMESUB_DIR / "resources.json"
    if manifest.is_file() and (not need.is_file() or (ready.is_file() and ready.read_bytes() == need.read_bytes())):
        return
    if not need.is_file():
        return
    python_exe = GAMESUB_DIR / "runtime" / "python.exe"
    if not python_exe.is_file():
        return
    print("[GameSub] 检测到尚未完成首次离线索引准备，正在自动准备（仅首次需要）...", flush=True)
    subprocess.run(
        [str(python_exe), "-X", "utf8", "-u", "-m", "gamesub.prepare_resources", str(GAMESUB_DIR)],
        check=True,
    )


def pick_available_port(host: str, preferred: int) -> int:
    """Return `preferred` if bindable, otherwise scan forward to avoid Windows excluded port ranges."""
    candidates = [preferred] + [p for p in range(preferred + 1, min(65535, preferred + 50))]
    for port in candidates:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind((host, port))
                return port
            except OSError:
                continue
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind((host, 0))
        return int(s.getsockname()[1])


def main() -> None:
    ensure_resources_prepared()
    settings = load_settings()
    port = pick_available_port(settings.host, settings.port)
    os.environ["GTA6_LOC_ACTIVE_PORT"] = str(port)
    if port != settings.port:
        print(f"[Port] 端口 {settings.port} 被系统保留或占用，已自动切换至 {port}", flush=True)
    lan_ip = get_lan_ip()
    print("=" * 64)
    print("  GTA 6 离线音频指纹字幕 HUD (GameSub Web)")
    print(f"  本机/副屏: http://127.0.0.1:{port}")
    print(f"  手机/平板: http://{lan_ip}:{port}  (需同一局域网)")
    print(f"  OBS 透明源: http://127.0.0.1:{port}/?theme=transparent")
    print("=" * 64, flush=True)

    uvicorn.run(
        "gta6_loc.server:app",
        host=settings.host,
        port=port,
        log_level="warning",
    )


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(0)
