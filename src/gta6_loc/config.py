"""Persistent configuration for gta6Localization Web HUD."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
import json
import os
from pathlib import Path
import re
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SRC_DIR = Path(__file__).resolve().parents[1]
CONFIG_DIR = PROJECT_ROOT / "config"
GAMESUB_DIR = PROJECT_ROOT / "GameSub"
SETTINGS_PATH = PROJECT_ROOT / "user_settings.json"

_LOCALE_RE = re.compile(r"^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$")
_CHANNEL_DISPLAY_MODES = ("inherit", "bilingual", "zh", "source")
_MUSIC_POSITIONS = ("right", "left", "top", "bottom")
_POLICE_RADIO_POSITIONS = ("same", "topLeft", "bottomRight", "aboveMinimap", "belowWanted")


def is_valid_locale(value: Any) -> bool:
    return isinstance(value, str) and _LOCALE_RE.fullmatch(value.strip()) is not None


@dataclass
class UserSettings:
    host: str = "0.0.0.0"
    port: int = 18765
    tv_ip: str = ""
    device_index: int | None = None
    device_key: str = ""
    device_offsets: dict[str, int] = field(default_factory=dict)
    language: str = "zh-Hans"  # BCP-47 locale, e.g. "zh-Hans" | "zh-Hant" | "ko" | "ru"
    display_mode: str = "bilingual"  # "zh" | "bilingual" | "source"
    radio_display_mode: str = "inherit"  # "inherit" | "zh" | "bilingual" | "source"
    npc_display_mode: str = "inherit"  # "inherit" | "zh" | "bilingual" | "source"
    music_display_mode: str = "inherit"  # "inherit" | "zh" | "bilingual" | "source"
    police_language_mode: str = "inherit"  # "inherit" | "zh" | "bilingual" | "source"
    offset_ms: int = 0  # -5000..5000, positive shows captions earlier
    recognition_profile: str = "precision"
    npc_mode: str = "precision"  # "precision" | "completion"
    radio_scale: int = 100
    npc_scale: int = 100
    music_scale: int = 100
    mission_scale: int = 100
    police_radio_scale: int = 100
    police_card_scale: int = 100
    music_position: str = "right"  # "right" | "left" | "top" | "bottom"
    theme: str = "dark"  # "dark" | "oled" | "transparent"
    radio_enabled: bool = True
    npc_enabled: bool = True
    music_enabled: bool = True
    police_enabled: bool = True
    police_display_mode: int = 1  # 1 detailed card | 0 compact captions only
    police_position: str = "topLeft"  # "topLeft" | "bottomRight"
    police_radio_position: str = "same"  # "same" | "topLeft" | "bottomRight" | "aboveMinimap" | "belowWanted"
    caption_position: str = "bottom"  # "bottom" | "top"
    caption_offset_y: int = 0  # -40..180 design px (1080p)
    hud_contrast: str = "standard"  # "light" | "standard" | "deep"
    police_fast_scan: bool = True
    media_stereo_filter: bool = True
    reduced_motion: bool = False

    def sanitized(self) -> "UserSettings":
        for name in ("radio_scale", "npc_scale", "music_scale", "mission_scale",
                     "police_radio_scale", "police_card_scale"):
            setattr(self, name, max(50, min(200, int(getattr(self, name)))))
        self.port = max(1024, min(65535, int(self.port)))
        self.device_key = str(self.device_key or "")
        if not isinstance(self.device_offsets, dict):
            self.device_offsets = {}
        self.device_offsets = {
            key: max(-5000, min(5000, v)) for key, v in self.device_offsets.items()
            if isinstance(key, str) and type(v) is int
        }
        self.tv_ip = str(self.tv_ip or "").strip()
        lang = str(self.language or "").strip()
        self.language = lang if is_valid_locale(lang) else "zh-Hans"
        if self.display_mode not in ("zh", "bilingual", "source"):
            self.display_mode = "bilingual"
        if self.radio_display_mode not in _CHANNEL_DISPLAY_MODES:
            self.radio_display_mode = "inherit"
        if self.npc_display_mode not in _CHANNEL_DISPLAY_MODES:
            self.npc_display_mode = "inherit"
        if self.music_display_mode not in _CHANNEL_DISPLAY_MODES:
            self.music_display_mode = "inherit"
        if self.police_language_mode not in _CHANNEL_DISPLAY_MODES:
            self.police_language_mode = "inherit"
        self.offset_ms = max(-5000, min(5000, int(self.offset_ms)))
        if self.recognition_profile not in ("precision", "balanced", "fast"):
            self.recognition_profile = "precision"
        if self.npc_mode not in ("precision", "completion"):
            self.npc_mode = "precision"
        if self.music_position not in _MUSIC_POSITIONS:
            self.music_position = "right"
        if self.theme not in ("dark", "oled", "transparent"):
            self.theme = "dark"
        self.police_display_mode = 1 if int(self.police_display_mode) else 0
        if self.police_position not in ("topLeft", "bottomRight"):
            self.police_position = "topLeft"
        if self.police_radio_position not in _POLICE_RADIO_POSITIONS:
            self.police_radio_position = "same"
        if self.caption_position not in ("bottom", "top"):
            self.caption_position = "bottom"
        self.caption_offset_y = max(-40, min(180, int(self.caption_offset_y)))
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
    # Older HUDs multiplied the main caption slider by the global preset.
    def preset(key: str, values: tuple[int, int, int]) -> int:
        return values[max(0, min(2, int(data.get(key, 1))))]

    global_pct = preset("size_preset", (86, 100, 118))
    speech_pct = round(global_pct * int(data.get("caption_scale", 100)) / 100)
    data.setdefault("radio_scale", speech_pct)
    data.setdefault("npc_scale", speech_pct)
    data.setdefault("police_card_scale", global_pct)
    data.setdefault("music_scale", preset("music_size", (87, 100, 113)))
    data.setdefault("police_radio_scale", preset("police_radio_size", (78, 100, 118)))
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
