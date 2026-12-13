"""Persistent configuration for gta6Localization Web HUD."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
import json
import os
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SRC_DIR = Path(__file__).resolve().parents[1]
CONFIG_DIR = PROJECT_ROOT / "config"
GAMESUB_DIR = PROJECT_ROOT / "GameSub"
SETTINGS_PATH = PROJECT_ROOT / "user_settings.json"


@dataclass
class UserSettings:
    host: str = "0.0.0.0"
    port: int = 18765
    tv_ip: str = ""
    device_index: int | None = None
    device_key: str = ""
    device_offsets: dict[str, int] = field(default_factory=dict)
    language: str = "zh-Hans"  # "zh-Hans" | "zh-Hant"
    display_mode: str = "bilingual"  # "zh" | "bilingual" | "source"
    offset_ms: int = 0  # -5000..5000, positive shows captions earlier
    recognition_profile: str = "precision"
    npc_mode: str = "precision"  # "precision" | "completion"
    size_preset: int = 1  # 0 small | 1 standard | 2 large
    ui_style: str = "classic"
    theme: str = "dark"  # "dark" | "oled" | "transparent"
    radio_enabled: bool = True
    npc_enabled: bool = True
    music_enabled: bool = True
    police_enabled: bool = True
    police_display_mode: int = 1  # 1 detailed card | 0 compact captions only
    police_position: str = "topLeft"  # "topLeft" | "bottomRight"
    police_radio_position: str = "same"  # "same" | "topLeft" | "bottomRight"
    caption_position: str = "bottom"  # "bottom" | "top"
    caption_offset_y: int = 0  # -40..180 design px (1080p)
    caption_scale: int = 100  # 50..180 percent for bottom/main caption
    hud_contrast: str = "standard"  # "light" | "standard" | "deep"
    police_fast_scan: bool = True
    media_stereo_filter: bool = True
    reduced_motion: bool = False

    def sanitized(self) -> "UserSettings":
        self.port = max(1024, min(65535, int(self.port)))
        self.device_key = str(self.device_key or "")
        if not isinstance(self.device_offsets, dict):
            self.device_offsets = {}
        self.device_offsets = {
            key: max(-5000, min(5000, v)) for key, v in self.device_offsets.items()
            if isinstance(key, str) and type(v) is int
        }
        self.tv_ip = str(self.tv_ip or "").strip()
        if self.language not in ("zh-Hans", "zh-Hant"):
            self.language = "zh-Hans"
        if self.display_mode not in ("zh", "bilingual", "source"):
            self.display_mode = "bilingual"
        self.offset_ms = max(-5000, min(5000, int(self.offset_ms)))
        if self.recognition_profile not in ("precision", "balanced", "fast"):
            self.recognition_profile = "precision"
        if self.npc_mode not in ("precision", "completion"):
            self.npc_mode = "precision"
        self.size_preset = max(0, min(2, int(self.size_preset)))
        if self.ui_style not in ("classic", "coast", "cinema", "grid"):
            self.ui_style = "classic"
        if self.theme not in ("dark", "oled", "transparent"):
            self.theme = "dark"
        self.police_display_mode = 1 if int(self.police_display_mode) else 0
        if self.police_position not in ("topLeft", "bottomRight"):
            self.police_position = "topLeft"
        if self.police_radio_position not in ("same", "topLeft", "bottomRight"):
            self.police_radio_position = "same"
        if self.caption_position not in ("bottom", "top"):
            self.caption_position = "bottom"
        self.caption_offset_y = max(-40, min(180, int(self.caption_offset_y)))
        self.caption_scale = max(50, min(180, int(self.caption_scale)))
        if self.hud_contrast not in ("light", "standard", "deep"):
            self.hud_contrast = "standard"
        self.radio_enabled = bool(self.radio_enabled)
        self.npc_enabled = bool(self.npc_enabled)
        self.music_enabled = bool(self.music_enabled)
        self.police_enabled = bool(self.police_enabled)
        self.police_fast_scan = bool(self.police_fast_scan)
        self.media_stereo_filter = bool(self.media_stereo_filter)
        self.reduced_motion = bool(self.reduced_motion)
        if self.device_index is not None:
            try:
                self.device_index = int(self.device_index)
            except (TypeError, ValueError):
                self.device_index = None
        return self

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def load_settings() -> UserSettings:
    data: dict[str, Any] = {}
    if SETTINGS_PATH.is_file():
        try:
            raw = json.loads(SETTINGS_PATH.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                data = raw
        except (OSError, ValueError):
            data = {}
    allowed = {f for f in UserSettings.__dataclass_fields__}
    filtered = {k: v for k, v in data.items() if k in allowed}
    settings = UserSettings(**filtered)
    if env_port := os.environ.get("GTA6_LOC_PORT"):
        try:
            settings.port = int(env_port)
        except ValueError:
            pass
    if env_host := os.environ.get("GTA6_LOC_HOST"):
        settings.host = env_host
    return settings.sanitized()


def save_settings(settings: UserSettings) -> None:
    settings.sanitized()
    tmp = SETTINGS_PATH.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(settings.to_dict(), ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(SETTINGS_PATH)
