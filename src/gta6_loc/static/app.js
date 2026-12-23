// SPDX-License-Identifier: GPL-3.0-only
// Web HUD presentation adapted from Veyra-LocalizationPlus v2.2.6.1 (816897cd):
// qml/Veyra/overlay/{MissionLyric,RadioLyricsOverlay,PoliceChannelOverlay,GameSubCaption}.qml & HudLanguage.js

// Official lifted low-saturation vehicle & clothing palette from PoliceChannelOverlay.qml
const VEHICLE_PAINT = {
  "black": "#A6AAB2", "dark grey": "#A9ADB5", "grey": "#BDC1C8", "gray": "#BDC1C8",
  "light grey": "#D9DCE1", "white": "#FAFAFA", "silver": "#D2D6DE", "dark silver": "#B2B9C6",
  "blue": "#83B9FF", "dark blue": "#8CA7EA", "light blue": "#9FD9F5", "navy": "#8CA7EA",
  "cyan": "#7FDCE0", "teal": "#7CD4C8",
  "green": "#90D595", "bright green": "#A3EB8B", "olive": "#B7C582",
  "red": "#F28B86", "dark red": "#D69594", "bright red": "#FF9E8F", "crimson": "#F28B86", "maroon": "#D69594",
  "orange": "#F2AD71", "dark orange": "#DCA478", "bright orange": "#FFC078",
  "yellow": "#E8D17A", "bright yellow": "#FAE78C", "gold": "#DFC384",
  "brown": "#C8A68A", "beige": "#DED0B5", "tan": "#D6C49E",
  "khaki": "#C8B887", "heather grey": "#BDC1C8",
  "pink": "#F0A2C5", "purple": "#C6A7EB"
};

const ROLE_LABEL = {
  dispatcher: "调度中心",
  air_dispatch: "空中支援",
  officer: "警员",
  military: "军方",
  air_unit: "空中单位"
};

const UNIT_IDS = {
  "警力": "police", "特警": "swat", "战术单位": "tactical", "国安局": "noose", "空中单位": "air_unit",
  "军方": "military", "军方增援": "military", "路障": "roadblock", "roadblocks": "roadblock",
  "警犬": "k9", "警犬单位": "k9", "水上单位": "maritime", "海岸警卫队": "coast_guard",
  "坦克": "tank", "坦克支援": "tank", "增援": "support", "急救": "emt", "消防": "fire", "绳降单位": "rappel"
};

// Dynamic fact localization for Traditional Chinese (from HudLanguage.js @ 816897cd)
const FACT_TERMS_HANT = {
  "jacket": "夾克", "leather jacket": "皮夾克", "shirt": "襯衫", "patterned shirt": "花紋襯衫",
  "t-shirt": "T恤", "hoodie": "連帽衫", "sweater": "毛衣", "tank top": "背心", "coat": "外套",
  "pants": "長褲", "trousers": "長褲", "jeans": "牛仔褲", "shorts": "短褲", "dress": "連身裙",
  "skirt": "裙子", "hat": "帽子", "cap": "便帽", "helmet": "頭盔", "mask": "面罩",
  "sunglasses": "太陽眼鏡", "suit": "西裝",
  "black": "黑色", "grey": "灰色", "white": "白色", "silver": "銀色", "blue": "藍色",
  "green": "綠色", "red": "紅色", "orange": "橙色", "yellow": "黃色", "gold": "金色",
  "brown": "棕色", "beige": "米色", "pink": "粉色", "purple": "紫色", "multi-colored": "多色",
  "car": "汽車", "sedan": "轎車", "coupe": "雙門轎車", "sports car": "跑車",
  "pickup truck": "皮卡", "truck": "卡車", "van": "廂型車", "suv": "休旅車",
  "motorcycle": "機車", "bicycle": "單車", "aircraft": "航空器", "helicopter": "直升機",
  "boat": "船隻", "parachute": "降落傘", "swimming": "游泳", "train": "列車",
  "male": "男性", "female": "女性", "muscular": "健壯", "thin": "偏瘦",
  "on foot": "徒步", "airborne": "空中移動", "vehicle": "載具", "unknown vehicle": "未知載具",
  "short hair": "短髮", "long hair": "長髮", "parking lot": "停車場", "alley": "小巷",
  "prison": "監獄", "dye pack stains": "染料包墨漬"
};

function factText(locale, label, original, key) {
  const local = String(label || "");
  if (String(locale || "zh-Hans").toLowerCase().startsWith("zh-hans") && local) return local;
  const id = String(key || original || "").trim().toLowerCase().replace(/^an?\s+/, "");
  if (String(locale || "").toLowerCase().includes("hant") && Object.prototype.hasOwnProperty.call(FACT_TERMS_HANT, id)) {
    return FACT_TERMS_HANT[id];
  }
  return local || String(original || key || "");
}

function unitIdentity(item) {
  if (!item) return "support";
  return item.unitId || UNIT_IDS[item.unit] || item.unit || "support";
}

// Wanted-star 6-state badge icons + clue/speaker icons (aligned with PoliceChannelOverlay.qml @ 816897cd)
const SVG_ICONS = {
  starSolid: (c) => `<svg viewBox="0 0 20 20" width="20" height="20" fill="${c}" stroke="none"><path d="M10 1.8l2.45 5.18 5.68.76-4.15 3.96 1.02 5.64L10 14.6l-5 2.74 1.02-5.64-4.15-3.96 5.68-.76Z"/></svg>`,
  starHollow: (c) => `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="${c}" stroke-width="1.65" stroke-linejoin="round"><path d="M10 2.3l2.3 4.86 5.34.72-3.9 3.72.96 5.3L10 14.32 5.3 16.9l.96-5.3-3.9-3.72 5.34-.72Z"/></svg>`,
  car: `<svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9.5V7.2L4.2 4.4H9.8L12 7.2V9.5Z"/><circle cx="4.3" cy="10.6" r="1.25" fill="currentColor" stroke="none"/><circle cx="9.7" cy="10.6" r="1.25" fill="currentColor" stroke="none"/></svg>`,
  foot: `<svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="3.2" r="1.7" fill="currentColor" stroke="none"/><path d="M7 5.4L6.2 9.5L4.2 12.6M6.5 9.2L9.5 12.6M4.5 7.2L9.5 7.6"/></svg>`,
  boat: `<svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9.5H12L10.4 12H3.6Z"/><path d="M5 9.5L6.5 5.5L9.5 9.5"/></svg>`,
  aircraft: `<svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M7 1.3L8.1 5.1L12.3 8.5L8.1 7.5L7.9 10.4L9.2 12L7 11.4L4.8 12L6.1 10.4L5.9 7.5L1.7 8.5L5.9 5.1Z"/></svg>`,
  pin: `<svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 5.5A3.3 3.3 0 1 0 3.7 5.5L7 12.2Z"/><circle cx="7" cy="5.5" r="1.15" fill="currentColor" stroke="none"/></svg>`,
  dispatcher: `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5.5A4 4 0 0 1 10 5.5"/><rect x="1.3" y="5.5" width="1.6" height="3.4"/><rect x="9.1" y="5.5" width="1.6" height="3.4"/><path d="M9.5 9L7.5 10.6H5.5"/></svg>`,
  officer: `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="6" height="6"/><path d="M4 4.5V1.5M5 6.6H7"/><rect x="5" y="8.4" width="2" height="1" fill="currentColor" stroke="none"/></svg>`,
  air_dispatch: `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 3H10.5M6 1.5V9M2 10.5L6 8.5L10 10.5"/></svg>`,
  air_unit: `<svg viewBox="0 0 12 12" fill="currentColor"><path d="M6 1L7.1 4.2L10.9 7.4V8.6L7 7.1V9.3L8.4 10.6V11.1L6 10.5L3.6 11.1V10.6L5 9.3V7.1L1.1 8.6V7.4L4.9 4.2Z"/></svg>`,
  military: `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.8 2.4H10.2V6.3L6 10.6L1.8 6.3Z"/><path d="M3.8 6.6L6 4.5L8.2 6.6"/></svg>`,
  radioWave: `<svg viewBox="0 0 12 12" fill="currentColor"><rect x="2" y="6" width="1.5" height="5" rx=".5"/><rect x="5" y="1.5" width="1.5" height="9.5" rx=".5"/><rect x="8" y="4" width="1.5" height="7" rx=".5"/></svg>`
};

// 17 Story Song Cinematic Lyric Profiles (exact coordinates & metrics from MissionLyric.qml @ 816897cd)
function missionStyle(x, y, anchor, face, tint, silver, space, tracking, cn, en, step) {
  return {
    x, y, anchor, face, tint, silver, space, tracking, step,
    primary: Math.round(cn * (face === "cond" ? 0.6906077 : 0.6958942)),
    source: Math.round(en * (face === "cond" ? 0.7412898 : 0.6958942))
  };
}
function missionProfile(id) {
  switch (id) {
    case "01": return missionStyle(1780, 950, 6, "italic", "#F9DDA4", "#E2E0D8", 3.41, 0.19, 46, 33, 36);
    case "02": return missionStyle(960, 748, 5, "italic", "#FFE8C8", "#F6D8C5", 5.09, 0.32, 48, 33, 38);
    case "03": return missionStyle(1749, 183, 6, "italic", "#F5DAB6", "#EFDDD0", 3.71, 0.23, 46, 33, 46);
    case "04": return missionStyle(126, 150, 4, "italic", "#FFD2CC", "#FBECDD", 3.02, 0.25, 46, 33, 36);
    case "05": case "06": case "07": case "08": case "09": case "10": case "11": {
      const right = id === "05" || id === "07" || id === "11";
      const y = ({ "06": 152, "07": 748, "09": 147 })[id] || 950;
      return missionStyle(right ? 1784 : 126, y, right ? 6 : 4, "roman", "#FFE7BB", "#F4ECDD", 2.44, 0.33, 45, 32, 36);
    }
    case "12": return missionStyle(960, 950, 5, "cond", "#FFE7B3", "#FFF0ED", 2.44, 2.53, 48, 34, 37);
    case "13": return missionStyle(126, 950, 4, "cond", "#F2D7F0", "#F6EADF", 1.61, 1.61, 47, 33, 37);
    case "14": return missionStyle(960, 950, 5, "roman", "#F9D6CD", "#E2D6D9", 4.52, 0.67, 46, 32, 36);
    case "15": return missionStyle(122, 127, 4, "cond", "#FFB688", "#F6E7D7", 1.44, 1.33, 46, 33, 36);
    case "16": return missionStyle(122, 130, 4, "cond", "#FFDD8F", "#FFF3D5", 1.84, 1.61, 46, 33, 36);
    case "17": return missionStyle(128, 124, 4, "italic", "#C8F6EE", "#F2F9FF", 3.36, 0.32, 46, 33, 36);
    default: return missionStyle(960, 726, 5, "roman", "#FFE7BB", "#F4ECDD", 2.44, 0.33, 45, 32, 36);
  }
}

function estimateTextWidth(text, px, isHan, spacing) {
  if (!text) return 0;
  let maxW = 0;
  for (const line of String(text).split("\n")) {
    let w = 0;
    for (const ch of Array.from(line)) {
      w += (/[\u3400-\u9fff\uf900-\ufaff]/.test(ch) ? px : px * 0.56) + spacing;
    }
    if (w > maxW) maxW = w;
  }
  return maxW;
}

function placeMissionLyric(design, textW, textH, firstCentre, vertical, obstacles, bottomLimit = 1080) {
  const fit = Math.min(1, 1660 / Math.max(64, textW), 680 / Math.max(64, textH));
  const w = textW * fit;
  const h = textH * fit;
  const anchorX = design.x + (vertical ? 16 : 0);
  const rawX = design.anchor === 4 ? anchorX - 6 : design.anchor === 6 ? anchorX - w + 6 : anchorX - w / 2;
  const x = Math.max(24, Math.min(1920 - w - 24, rawX));
  const y = design.y - firstCentre * fit;
  const above = 1080 * 0.748;
  const below = 1080 * 0.86;
  const low = Math.max(below, 950 - firstCentre * fit);
  const preferred = design.y >= below ? low : y;
  const candidates = [preferred, above - h, low, 96];
  for (const top of candidates) {
    if (top < 48 || top + h > bottomLimit || (top < below && top + h > above)) continue;
    const collides = (obstacles || []).some(
      (r) => r && r.width > 0 && r.height > 0 && x < r.x + r.width && x + w > r.x && top < r.y + r.height && top + h > r.y
    );
    if (!collides) return { x, y: top, width: w, height: h, fit };
  }
  return { x, y: Math.max(48, Math.min(bottomLimit - h, preferred)), width: w, height: h, fit };
}

const SUPPORT_UNITS = new Set(["空中单位", "特警", "战术单位", "国安局", "军方", "坦克", "路障", "警犬", "水上单位", "海岸警卫队"]);
const SUPPORT_UNIT_IDS = new Set(["air_unit", "swat", "tactical", "noose", "military", "tank", "roadblock", "k9", "maritime", "coast_guard"]);
function visibleSupportUnit(item) {
  return !!(item && (SUPPORT_UNITS.has(item.unit) || SUPPORT_UNIT_IDS.has(item.unitId)));
}
function supportPhase(stage, unit, direction) {
  const s = String(stage || "");
  if (direction === "outbound" && s !== "withdrawn" && s !== "unavailable") return "outbound_order";
  if (unit === "路障" && (s === "deploying" || s === "on_scene")) return "on_scene";
  switch (s) {
    case "requested": case "ordered": case "authorized": case "dispatched": case "expected":
    case "en_route": case "arriving": case "deploying":
      return unit === "路障" && s === "requested" ? "pending" : "incoming";
    case "withdrawing": case "returning": return "leaving";
    case "refueling": case "unavailable": return "unavailable";
    default: return s;
  }
}
function stageGlyph(item) {
  switch (supportPhase(item.stage, item.unit, item.direction)) {
    case "pending": return "◷";
    case "incoming": return "→";
    case "on_scene": return "▲";
    case "leaving": case "outbound_order": return "↶";
    case "withdrawn": case "unavailable": return "⊘";
    case "deploying": return "»";
    default: return "·";
  }
}
function stageLabel(item) {
  const unit = item.unit || "支援";
  if (item.additional === true && item.noticeOnly === true) return "请求追加" + unit;
  const phase = supportPhase(item.stage, unit, item.direction);
  if (unit === "路障") {
    if (phase === "pending") return "路障待部署";
    if (phase === "on_scene") return "路障已设置";
  }
  switch (phase) {
    case "outbound_order":
    case "leaving": return unit + (unit === "空中单位" ? "返航中" : "撤离中");
    case "pending": return "等待" + unit;
    case "incoming": return unit + "在途";
    case "on_scene": return unit + "已到场";
    case "withdrawn": return unit + "已撤离";
    case "unavailable": return unit + "不可用";
    case "deploying": return unit + "部署中";
    case "reported": return "";
    default: return String(item.label || unit);
  }
}
function isAirborne(fact) {
  return !!(fact && (fact.mode === "airborne" || fact.reportedMode === "airborne"));
}
function inputPeople(status) {
  if (!status) return [];
  const people = Array.isArray(status.appearances) ? status.appearances.slice() : [];
  if (people.length < 2 && status.appearance && !people.some((p) => p && p.subjectId === status.appearance.subjectId)) {
    people.push(status.appearance);
  }
  return people;
}
function shortSubjectName(name) {
  const s = String(name || "").trim();
  return ({ "杰森·杜瓦尔": "杰森", "露西娅·卡米诺斯": "露西娅" })[s] || s;
}
function sourceLabel(src) {
  switch (src) {
    case "witness": return "目击来电";
    case "cctv": return "监控录像";
    default: return "";
  }
}
function factAgeSec(updatedAt, nowS) {
  if (typeof updatedAt !== "number" || !isFinite(updatedAt) || !nowS) return -1;
  return nowS - updatedAt;
}
function factInk(updatedAt, nowS, colorKey) {
  const age = factAgeSec(updatedAt, nowS);
  const color = VEHICLE_PAINT[String(colorKey || "").toLowerCase()];
  const ink = typeof color === "string" ? color : "#edf2fa";
  return age > 45 ? ink + "B8" : age > 20 ? ink + "DB" : ink;
}

const $ = (id) => document.getElementById(id);
const fontGroups = [
  ["对白", [["radio_scale", "电台与播客"], ["npc_scale", "路人 NPC"]]],
  ["歌词", [["music_scale", "电台歌词"], ["mission_scale", "剧情歌词"]]],
  ["警情", [["police_radio_scale", "警频播报"], ["police_card_scale", "情报卡与支援"]]]
];
const fontControls = new Map();
const fontDefaults = {};
for (const [group, entries] of fontGroups) {
  const section = document.createElement("div");
  section.classList.add("font-group");
  const title = document.createElement("div");
  title.classList.add("font-group-name");
  title.textContent = group;
  section.append(title);
  for (const [key, name] of entries) {
    const row = document.createElement("div");
    row.classList.add("font-row");
    const label = document.createElement("label");
    label.textContent = name;
    const slider = document.createElement("input");
    slider.id = "font-" + key;
    label.htmlFor = slider.id;
    slider.type = "range";
    slider.min = "50";
    slider.max = "200";
    slider.step = "1";
    const reset = document.createElement("button");
    reset.type = "button";
    reset.title = "还原至 100%";
    reset.onclick = () => changeFont(key, 100, true);
    slider.oninput = () => changeFont(key, Number(slider.value), false);
    slider.onchange = () => changeFont(key, Number(slider.value), true);
    row.append(label);
    row.append(slider);
    row.append(reset);
    section.append(row);
    fontControls.set(key, { slider, reset, name });
    fontDefaults[key] = 100;
  }
  $("font-rows").append(section);
}

const state = {
  wsConnected: false,
  paused: false,
  demo: false,
  settings: {
    ...fontDefaults,
    display_mode: "bilingual",
    radio_display_mode: "inherit",
    npc_display_mode: "inherit",
    music_display_mode: "inherit",
    police_language_mode: "inherit",
    music_position: "right",
    theme: "dark",
    language: "zh-Hans",
    offset_ms: 0,
    radio_enabled: true,
    npc_enabled: true,
    music_enabled: true,
    police_enabled: true,
    police_display_mode: 1,
    police_position: "topLeft",
    police_radio_position: "same",
    caption_position: "bottom",
    caption_offset_y: 0,
    hud_contrast: "standard",
    recognition_profile: "precision",
    npc_mode: "precision",
    police_fast_scan: true,
    media_stereo_filter: true,
    reduced_motion: false,
    tv_ip: ""
  },
  installed_languages: [],
  historyFilter: "all",
  resource_status: { stage: "loading", message: "正在连接本地识别服务…" },
  active_device_index: null,
  active_device_name: "",
  hdmi: null,
  audio_error: "",
  caption: null,
  music: null,
  police: null,
  clock_s: 0,
  history: []
};

const urlParams = new URLSearchParams(location.search);
const urlTheme = urlParams.get("theme");
let demoStartedAt = 0;
let demoTimer;

function esc(s) {
  return String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function fmtAge(updatedAt, nowS) {
  if (typeof updatedAt !== "number" || !isFinite(updatedAt) || !nowS) return { text: "", fresh: false };
  const diff = Math.max(0, Math.floor(nowS - updatedAt));
  if (diff <= 3) return { text: "刚刚", fresh: true };
  if (diff < 60) return { text: `${diff}秒前`, fresh: false };
  return { text: `${Math.min(999, Math.floor(diff / 60))}分钟前`, fresh: false };
}

function resolveDisplayMode(channelKind) {
  const s = state.settings;
  let override = "inherit";
  if (channelKind === "radio" || channelKind === "podcast") override = s.radio_display_mode;
  else if (channelKind === "npc") override = s.npc_display_mode;
  else if (channelKind === "music") override = s.music_display_mode;
  else if (channelKind === "police") override = s.police_language_mode;
  return (override && override !== "inherit") ? override : (s.display_mode || "bilingual");
}

function applyThemeAndSize() {
  const theme = urlTheme || state.settings.theme || "dark";
  document.body.dataset.theme = theme;
  for (const key of fontControls.keys()) {
    document.body.style.setProperty("--" + key.replace(/_/g, "-"), String(fontValue(key) / 100));
  }
  document.body.dataset.contrast = state.settings.hud_contrast || "standard";
  document.body.dataset.captionPos = state.settings.caption_position || "bottom";
  document.body.style.setProperty("--caption-offset-y", String(Number(state.settings.caption_offset_y || 0)));
  document.body.classList.toggle("reduced-motion", !!state.settings.reduced_motion);
  $("hud").style.transform = "";
}

function pickText(original, translation, channelKind = "") {
  const mode = resolveDisplayMode(channelKind);
  const orig = (original || "").trim();
  const tr = (translation || "").trim();
  if (mode === "source") return { primary: orig || tr, secondary: "" };
  if (mode === "zh") return { primary: tr || orig, secondary: "" };
  if (tr && orig && tr !== orig) return { primary: tr, secondary: orig };
  return { primary: tr || orig, secondary: "" };
}

const demoRadio = [
  [0, "dispatcher", "各单位注意，华盛顿海滩接到报案，涉及一辆红色跑车。", "All units, a red sports car was reported at Washington Beach."],
  [1.5, "officer", "收到，正在赶往现场。", "Copy, we're on our way."],
  [4, "air_unit", "看到那辆车了，就在海滨大道。", "We've spotted the car on Ocean Drive."],
  [7, "dispatcher", "收到，已更新车辆和人员信息。", "Copy. Vehicle and occupant descriptions updated."],
  [10, "officer", "目标驶入隧道，失去目视。", "Lost visual as they entered the tunnel."],
  [13, "dispatcher", "封锁出口，搜索附近街区。", "Cover the exits and search the area."],
  [16, "dispatcher", "解除警戒，各单位恢复巡逻。", "Stand down. Resume patrol."]
];

const demoSpeech = {
  radio: [
    ["欢迎回到海湾调频，今天的晚高峰提前了。", "Welcome back to Bay FM. Rush hour came early today."],
    ["海滨大道堵了三公里，建议改走西桥。", "Traffic is backed up for two miles. Take the west bridge."],
    ["接下来，把音量调高一点。", "Coming up next, turn that dial up a little."]
  ],
  npc: [
    ["嘿，你把车停在哪儿了？", "Hey, where did you park?"],
    ["就在那棵棕榈树旁边。", "Right over there, by the palm tree."],
    ["这条街上有四十棵棕榈树！", "There are forty palm trees on this block!"]
  ]
};
const demoLyrics = [
  [1, 4, "海风穿过空荡的站台", "Sea winds sweep the empty platform"],
  [4, 7, "末班车载走了夏天", "The last train carries summer away"],
  [9, 12, "等灯塔再亮一次", "One more flash from the lighthouse"],
  [12, 15, "我就沿着潮声回家", "I'll follow the tide back home"]
].map(([start_seconds, end_seconds, translation, original], index) =>
  ({ index, start_seconds, end_seconds, translation, original }));
const demoScenes = [
  ["police", "警情追逐", 18], ["radio", "电台播报", 9], ["npc", "路人对话", 9],
  ["music", "电台歌词", 16], ["mission", "剧情歌词 · 17 款", 17 * 3]
];
const demoOptions = [["all", "全部轮播"], ...demoScenes];
for (const id of ["demo-scene", "btn-tv-scene", "mc-tv-scene"]) {
  const select = $(id);
  select.innerHTML = demoOptions.map(([value, label]) =>
    `<option value="${value}">${label}</option>`).join("");
  select.value = "all";
}

function demoSong(t) {
  const next = demoLyrics.findIndex(cue => t < cue.end_seconds);
  const active = next >= 0 && t >= demoLyrics[next].start_seconds;
  const cues = next < 0 ? demoLyrics.slice(-1) : next === 0 && !active ? demoLyrics.slice(0, 1)
    : demoLyrics.slice(Math.max(0, next - 1), next + 2);
  return { title: "潮汐站台", artist: "海湾调频 · 演示", audio_id: "demo-song",
    position_seconds: t, current_index: active ? next : -1, cues };
}

function getDemoPayload() {
  const elapsed = (performance.now() - demoStartedAt) / 1000;
  const selected = demoScenes.find(([id]) => id === $("demo-scene").value);
  const playlist = selected ? [selected] : demoScenes;
  const cycle = playlist.reduce((sum, entry) => sum + entry[2], 0);
  let t = elapsed % cycle;
  for (const [id, , duration] of playlist) {
    if (t >= duration) { t -= duration; continue; }
    if (id === "police") return demoPolice(t, Math.floor(elapsed / cycle));
    if (id === "music") return { music: demoSong(t) };
    if (id === "mission") {
      const i = Math.floor(t / 3);
      const key = String(i + 1).padStart(2, "0");
      const cue = demoLyrics[i % demoLyrics.length];
      return { music: { lyrics_source: "mission", audio_id: "mission:" + key,
        current_index: t % 3 < 2.5 ? cue.index : -1, cues: [cue] } };
    }
    const [translation, original] = demoSpeech[id][Math.floor(t / 3)];
    return { caption: { channels: [{ source_kind: id, translation, original }] } };
  }
}

let lastPoliceRound = -1;
function demoPolice(t, round) {
  if (round !== lastPoliceRound) {
    resetSupportState();
    factSignatures.clear();
    lastPoliceRound = round;
  }
  const start = 1;
  const now = start + t;
  const [at, state, label] = [
    [16, "inactive", "警情解除"], [14, "heat_unknown", "区域警戒 · 特征未知"],
    [12, "heat_known", "区域警戒 · 特征已知"], [10, "visual_lost", "失去目视"],
    [4, "pursuit", "目视追捕"], [1.5, "responding", "正在响应"], [0, "reported", "接到报案"]
  ].find(([time]) => t >= time);
  const lines = demoRadio.filter(([at]) => at <= t && t - at < 7)
    .slice(-3).reverse().map(([at, speaker_role, translation, original]) => ({
      source_kind: "police", speaker_role, translation, original,
      presentation_id: `demo-${round}-${at}`
    }));
  return {
    clock_s: now,
    caption: { channels: lines },
    police: {
      action: { state, label, updatedAt: start + at },
      location: { place: "华盛顿海滩 · 海滨大道", source: "witness", updatedAt: start },
      mobility: t >= 3 && t < 15
        ? { mode: "car", description: "红色跑车 · 威皮公路霸者", colorKey: "red", updatedAt: start + 3 }
        : null,
      clothing: t >= 6 && t < 13 ? [
        { subjectId: "suspect_a", parts: {
          top: { type: "正装衬衫", colorKey: "khaki", updatedAt: start + 6 },
          bottom: { type: "西裤", colorKey: "dark grey", updatedAt: start + 6 }
        } },
        { subjectId: "suspect_b", parts: {
          headgear: { type: "棒球帽", colorKey: "black", updatedAt: start + 6 },
          top: { type: "夹克", colorKey: "blue", updatedAt: start + 6 }
        } }
      ] : [],
      deployments: t >= 5 && t < 11
        ? [{ unit: "空中单位", unitId: "air_unit", stage: "on_scene", updatedAt: start + 5 }]
        : [],
      majorEvent: t >= 7 && t < 13 ? { label: "车辆和人员信息已更新", updatedAt: start + 7 } : null
    }
  };
}

let policeVisible = false;
let mainVisible = false;
let policeCardActive = false;
const previousMarkup = new WeakMap();
function replaceMarkup(node, html) {
  if (previousMarkup.get(node) === html) return;
  previousMarkup.set(node, html);
  node.innerHTML = html;
}

// Support notice 2s -> 300ms handoff & caption tail hold state
const SUPPORT_NOTICE_MS = 2000;
const DEPLOYMENT_DURATION_SEC = 20;
const DEPLOYMENT_CAPTION_TAIL_SEC = 5;
const supportState = {
  seenPhases: new Map(),     // unitId -> `${phase}:${updatedAt}`
  settledKeys: new Set(),    // `${unitId}:${phase}:${updatedAt}`
  queue: [],                 // pending notice items
  active: null,              // { key, item, untilMs }
  timer: null,
  holdUntil: new Map()       // `${unitId}:${updatedAt}` -> sec
};

function resetSupportState() {
  if (supportState.timer) {
    clearTimeout(supportState.timer);
    supportState.timer = null;
  }
  supportState.seenPhases.clear();
  supportState.settledKeys.clear();
  supportState.queue.length = 0;
  supportState.active = null;
  supportState.holdUntil.clear();
}

function advanceSupportNotice() {
  if (supportState.timer) {
    clearTimeout(supportState.timer);
    supportState.timer = null;
  }
  const nowMs = performance.now();
  if (supportState.active && nowMs >= supportState.active.untilMs) {
    supportState.settledKeys.add(supportState.active.key);
    supportState.active = null;
  }
  if (!supportState.active && supportState.queue.length) {
    const next = supportState.queue.shift();
    supportState.active = { ...next, untilMs: nowMs + SUPPORT_NOTICE_MS };
    supportState.timer = setTimeout(() => {
      advanceSupportNotice();
      renderAll("police");
    }, SUPPORT_NOTICE_MS);
  }
}

// Track fact signatures for 150ms rise + 900ms highlight micro-animation
const factSignatures = new Map();
function markFactChanged(key, sig) {
  const prev = factSignatures.get(key);
  factSignatures.set(key, sig);
  return prev !== undefined && prev !== sig;
}

function renderAll(change = "all") {
  if (state.demo && change !== "all" && change !== "demo") return;
  if (change === "all") applyThemeAndSize();

  const src = state.demo ? getDemoPayload() : {
    caption: state.caption,
    music: state.music,
    police: state.police,
    clock_s: state.clock_s
  };

  // Preview even muted channels without writing to the live settings.
  const s = state.demo ? { ...state.settings, radio_enabled: true, npc_enabled: true,
    music_enabled: true, police_enabled: true, police_display_mode: 1 } : state.settings;
  const cap = src.caption;
  const channels = (cap && Array.isArray(cap.channels) && cap.channels.length)
    ? cap.channels
    : (cap && (cap.original || cap.translation) ? [cap] : []);

  const song = s.music_enabled ? src.music : null;
  const isMission = !!(song && song.lyrics_source === "mission");
  const hasMusic = !!(song && (song.title || isMission));
  const musicPos = s.music_position || "right";
  if (change === "all" || change === "music" || change === "demo") {
    $("police-zone").classList.toggle("with-music", hasMusic && !isMission && musicPos === "right");
  }
  if (change !== "music") policeVisible = renderPolice(s, src, channels, change);
  if (change !== "police") mainVisible = renderCaption(s, channels, hasMusic);
  renderMusic(s, song, hasMusic, isMission, channels);
  $("standby").classList.toggle("hidden", mainVisible || hasMusic || policeVisible);
  if (change === "all") renderStatus();
}

// Radio lines DOM reconciliation & animations
const radioNodes = new Map();
const radioMotion = new WeakMap();
const departingLines = new Map();

function fadeRadioLine(node, position, bottom) {
  const { left, top, width, opacity } = position;
  node.classList.remove("receiving");
  node.setAttribute("aria-hidden", "true");
  Object.assign(node.style, {
    position: "fixed", left: left + "px", top: top + "px", width: width + "px"
  });
  $("police-zone").append(node);
  const fade = node.animate([
    { opacity, transform: "none" },
    { opacity: 0, transform: bottom ? "translateY(5px)" : "translateY(-5px)" }
  ], { duration: 150, easing: "ease-out", fill: "forwards" });
  departingLines.set(node, fade);
  fade.onfinish = () => {
    departingLines.delete(node);
    node.remove();
  };
}

function moveRadioLines(list, lines, animate, immediate) {
  const next = new Set();
  const rows = lines.map(line => {
    const raw = String(line.speaker_role || "").trim().toLowerCase();
    const role = ["dispatcher", "dispatch", "central_dispatch", "中央调度"].includes(raw) ? "dispatcher"
      : ["officer", "警员"].includes(raw) ? "officer"
      : ["air_dispatch", "military", "air_unit"].includes(raw) ? raw : "";
    const id = JSON.stringify([line.audio_id, line.presentation_id || [role, line.original, line.translation]]);
    let key = id;
    while (next.has(key)) key += "+";
    next.add(key);
    const { primary, secondary } = pickText(line.original, line.translation, "police");
    return { key, role, primary, secondary };
  });
  const changed = rows.length !== list.children.length ||
    rows.some(({ key }, i) => list.children[i] !== radioNodes.get(key));
  const motion = animate && changed && list.animate;
  const effPos = list.dataset.detached || $("police-zone").dataset.pos;
  const bottom = effPos === "bottomRight" || effPos === "aboveMinimap";
  if (changed || immediate || !animate) {
    for (const [node, fade] of departingLines) {
      fade.cancel();
      node.remove();
    }
    departingLines.clear();
  }
  const before = new Map();
  if (motion) {
    for (const node of radioNodes.values()) {
      const { left, top, width } = node.getBoundingClientRect();
      before.set(node, { left, top, width, opacity: getComputedStyle(node).opacity });
    }
  }
  for (const [key, node] of radioNodes) {
    if (!animate || changed) radioMotion.get(node)?.cancel();
    if (!next.has(key)) {
      if (motion && !immediate) fadeRadioLine(node, before.get(node), bottom);
      else node.remove();
      radioNodes.delete(key);
    }
  }
  for (const [i, row] of rows.entries()) {
    let node = radioNodes.get(row.key);
    if (!node) {
      node = document.createElement("div");
      node.className = "police-line";
      radioNodes.set(row.key, node);
    }
    if (node.dataset.role !== row.role) node.dataset.role = row.role;
    if (!animate || i !== 0) node.classList.remove("receiving");
    const icon = SVG_ICONS[row.role] || SVG_ICONS.radioWave;
    replaceMarkup(node, `<div class="police-badge">
        <span class="police-symbol" aria-hidden="true">${icon}${SVG_ICONS.radioWave}</span>
        <span>${ROLE_LABEL[row.role] || "警频"}</span>
      </div>
      <div class="police-body">
        <div class="police-zh">${esc(row.primary)}</div>
        ${row.secondary ? `<div class="police-en">${esc(row.secondary)}</div>` : ""}
      </div>`);
    if (list.children[i] !== node) list.insertBefore(node, list.children[i] || null);
  }
  if (!motion) return;

  const shifts = Array.from(list.children, node =>
    before.has(node) ? before.get(node).top - node.getBoundingClientRect().top : null);
  shifts.forEach((dy, i) => {
    const node = list.children[i];
    const entering = dy === null;
    if (!entering && Math.abs(dy) < 1 && Number(before.get(node).opacity) === 1) return;
    if (entering && i === 0) {
      node.classList.add("receiving");
      node.addEventListener("animationend", event => {
        if (event.animationName === "radioBurst") node.classList.remove("receiving");
      });
    }
    const from = entering ? { opacity: 0, transform: bottom ? "translateY(4px)" : "translateY(-4px)" }
      : { opacity: before.get(node).opacity, transform: `translateY(${dy}px)` };
    radioMotion.set(node, node.animate([from, { opacity: 1, transform: "none" }], {
      duration: entering ? 160 : 210, easing: "cubic-bezier(.22,.75,.24,1)"
    }));
  });
}

let cardResize;
function updatePoliceDetails(card, html, animate) {
  const details = $("pc-details");
  if (!animate) cardResize?.cancel();
  if (previousMarkup.get(details) === html) return;
  const resize = animate && card.animate && card.classList.contains("visible");
  const start = resize && card.getBoundingClientRect().height;
  cardResize?.cancel();
  replaceMarkup(details, html);
  if (!resize) return;
  const end = card.getBoundingClientRect().height;
  if (start !== end) {
    cardResize = card.animate([{ height: start + "px" }, { height: end + "px" }], {
      duration: 240, easing: "cubic-bezier(.22,.75,.24,1)"
    });
  }
}

const panelMotions = new WeakMap();
function showPolicePanel(panel, visible, animate, clear, duration = 220) {
  const active = panelMotions.get(panel);
  const displayed = panel.classList.contains("visible");
  if (!active && displayed === visible) return;
  if (active && animate) {
    if (visible === active.visible) return;
    active.visible = visible;
    active.animation.reverse();
    return;
  }
  if (active) {
    active.animation.cancel();
    panelMotions.delete(panel);
  }
  const hide = () => {
    panel.classList.remove("visible");
    clear();
  };
  if (visible) panel.classList.add("visible");
  if (!animate || !panel.animate) {
    if (!visible) hide();
    return;
  }
  const zone = $("police-zone");
  const margin = zone.dataset.pos === "bottomRight" ? "marginTop" : "marginBottom";
  const distance = panel.getBoundingClientRect().height + parseFloat(getComputedStyle(zone).rowGap);
  const animation = panel.animate([
    { [margin]: -distance + "px", opacity: 0 },
    { [margin]: "0px", opacity: 1 }
  ], { duration, easing: "ease-in-out", direction: visible ? "normal" : "reverse" });
  const motion = { animation, visible };
  panelMotions.set(panel, motion);
  animation.onfinish = () => {
    if (panelMotions.get(panel) !== motion) return;
    panelMotions.delete(panel);
    if (!motion.visible) hide();
  };
}

function wantedStarIcon(wantedState) {
  switch (wantedState) {
    case "reported":
    case "heat_unknown":
      return SVG_ICONS.starHollow("currentColor");
    default:
      return SVG_ICONS.starSolid("currentColor");
  }
}

function renderPolice(s, src, channels, change) {
  const animate = (state.demo || !s.reduced_motion) && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const policeZone = $("police-zone");
  const policeList = $("police-radio-list");
  const policeCard = $("police-card");
  const policeMajor = $("police-major");
  if (change === "all") {
    policeZone.classList.toggle("demo-motion", state.demo);
    policeZone.dataset.pos = s.police_position || "topLeft";
    const radioPos = s.police_radio_position || "same";
    const detached = radioPos !== "same" && radioPos !== policeZone.dataset.pos;
    policeZone.classList.toggle("split", detached && s.police_display_mode === 1);
    if (detached) policeList.dataset.detached = radioPos;
    else delete policeList.dataset.detached;
  }

  const policeLines = s.police_enabled
    ? channels.filter((c) => (c.source_kind || c.channel) === "police").slice(0, 3)
    : [];
  const policeAudioIds = new Set(policeLines.map((l) => l.audio_id).filter(Boolean));

  const pStatus = s.police_enabled && s.police_display_mode === 1 ? src.police : null;
  let hasPoliceCard = false;
  let hasBanner = false;
  let bannerKind = "major";
  let bannerTag = "警情变更";
  let bannerText = "";
  let bannerPct = 100;
  let bannerUrgent = false;

  if (!pStatus || !Object.keys(pStatus).length) {
    resetSupportState();
    factSignatures.clear();
  }

  if (pStatus && Object.keys(pStatus).length > 0) {
    const nowS = src.clock_s || 0;
    const locale = s.language || "zh-Hans";
    const STATUS_IDLE_SEC = 30;
    const stopAt = (pStatus.search && pStatus.search.state === "standdown" && typeof pStatus.search.updatedAt === "number")
      ? pStatus.search.updatedAt : -1;
    let latestUpdate = -1;
    const scanStamp = (obj) => {
      if (!obj || typeof obj !== "object") return;
      for (const [k, v] of Object.entries(obj)) {
        if ((k === "updatedAt" || k.endsWith("UpdatedAt")) && typeof v === "number" && isFinite(v) && v >= 0 && (!nowS || v <= nowS + 2)) {
          if (v > latestUpdate) latestUpdate = v;
        }
      }
    };
    for (const key of ["visual","search","wantedStyle","action","threat","mobility","displayLocation","location","knownLocation","deploymentLocation","intelligenceUpdate","lastReport"]) {
      scanStamp(pStatus[key]);
    }
    const rawAppsForStamp = inputPeople(pStatus);
    for (const p of rawAppsForStamp) if (p && p.subjectId !== "suspect_c") scanStamp(p);
    for (const p of (pStatus.clothing || [])) {
      if (!p || p.subjectId === "suspect_c") continue;
      for (const pt of Object.values(p.parts || {})) scanStamp(pt);
    }
    for (const d of (pStatus.deployments || [])) if (visibleSupportUnit(d) && d.stage !== "reported") scanStamp(d);
    for (const d of (pStatus.deploymentPlans || [])) if (visibleSupportUnit(d) && d.stage !== "reported") scanStamp(d);

    const cardIdleExpired = !!(nowS && latestUpdate >= 0 && (nowS - latestUpdate >= STATUS_IDLE_SEC));
    const factEligible = (f) => {
      if (cardIdleExpired) return false;
      if (!f || typeof f.updatedAt !== "number" || !isFinite(f.updatedAt)) return false;
      if (f.updatedAt <= stopAt) return false;
      if (nowS && f.updatedAt > nowS + 2) return false;
      return true;
    };

    const visual = pStatus.visual && pStatus.visual.state && factEligible(pStatus.visual) ? pStatus.visual : null;
    const search = pStatus.search && pStatus.search.state && pStatus.search.state !== "standdown" && factEligible(pStatus.search) ? pStatus.search : null;
    const wantedStyle = pStatus.wantedStyle && factEligible(pStatus.wantedStyle) ? pStatus.wantedStyle : null;
    const actionObj = pStatus.action && pStatus.action.state && factEligible(pStatus.action) ? pStatus.action : null;
    const vState = visual ? String(visual.state) : "";
    const vAge = visual ? factAgeSec(visual.updatedAt, nowS) : -1;
    const vStale = visual !== null && vAge > 45;
    const isVisConfirmed = !vStale && (vState === "visual" || vState === "regained");
    const wantedState = actionObj?.state || wantedStyle?.state || (isVisConfirmed ? "pursuit" : vState === "lost" ? "visual_lost" : (vState === "reported" || vState === "suspected") ? "reported" : "responding");
    const wantedHeat = wantedState === "heat_known" || wantedState === "heat_unknown";
    const visLabelMap = { visual: "目视追捕", regained: "重新目视", lost: "失去目视", reported: "接到报案", suspected: "疑似发现" };
    const visLabel = visLabelMap[vState] || (visual?.detail ? String(visual.detail) : (search ? "搜索通报" : ""));
    const searchLabel = search ? (search.state === "active" ? "搜寻中" : search.state === "ordered" ? "已下达搜索指令" : (search.label || "")) : "";
    const mergeSearch = !!(visual && search && search.state === "active" && vState === "lost");
    const headline = actionObj?.label
      ? String(actionObj.label)
      : wantedHeat
      ? (wantedState === "heat_known" ? "区域警戒 · 特征已知" : "区域警戒 · 特征未知")
      : ((visLabel + (mergeSearch ? " · " + searchLabel : "")) || (wantedState === "reported" ? "接到报案" : wantedState === "inactive" ? "各单位撤回" : "正在响应"));
    const primaryStamp = actionObj ? actionObj.updatedAt : (wantedStyle && (wantedHeat || !visual) ? wantedStyle.updatedAt : visual ? visual.updatedAt : undefined);
    const headAge = fmtAge(primaryStamp ?? (latestUpdate >= 0 ? latestUpdate : undefined), nowS);
    const headIcon = wantedStarIcon(wantedState);

    // Mobility & Location rows (direct sight hides knownLocation, preserves deploymentLocation)
    const mob = pStatus.mobility && (pStatus.mobility.description || pStatus.mobility.mode) && factEligible(pStatus.mobility) ? pStatus.mobility : null;
    let locCand = (pStatus.displayLocation && pStatus.displayLocation.place) ? pStatus.displayLocation
      : (pStatus.location && String(pStatus.location.place || "").trim()) ? pStatus.location : null;
    if (locCand && locCand.kind !== "deployment" && visual && (vState === "visual" || vState === "regained")
        && visual.timeScope !== "historical" && !(wantedHeat || wantedState === "inactive")) {
      const depLoc = pStatus.deploymentLocation;
      locCand = (depLoc && String(depLoc.place || "").trim() && factEligible(depLoc))
        ? { ...depLoc, kind: "deployment" } : null;
    }
    const loc = locCand && factEligible(locCand) ? locCand : null;

    const factRows = [];
    if (mob) {
      const airborne = isAirborne(mob);
      const mobLabel = mob.mode === "foot" ? "移动" : "载具";
      const mobGlyph = airborne ? SVG_ICONS.aircraft : mob.mode === "foot" ? SVG_ICONS.foot : mob.mode === "boat" ? SVG_ICONS.boat : SVG_ICONS.car;
      const rawMobText = mob.description || mob.model || mob.vehicleClass || (airborne ? "空中移动" : mob.mode === "foot" ? "徒步" : "未知车辆");
      const mobText = factText(locale, rawMobText, mob.modelEn || mob.vehicleClassEn || mob.descriptionEn, mob.modelKey || mob.vehicleClassKey);
      const ink = factInk(mob.updatedAt, nowS, mob.colorKey);
      const mobChanged = animate && markFactChanged("mobility", `${mobText}|${mob.colorKey || ""}|${mob.updatedAt}`);
      factRows.push(`<div class="pc-row${mobChanged ? " fact-updated" : ""}"><span class="pc-k">${mobLabel}</span><span class="pc-glyph">${mobGlyph}</span><span class="pc-v" style="color:${ink}">${esc(mobText)}</span><span></span></div>`);
    } else {
      factSignatures.delete("mobility");
    }
    if (loc && loc.place) {
      const locTitle = loc.kind === "deployment" ? "部署点" : "已知位置";
      const locText = factText(locale, loc.place, loc.placeLabelEn, loc.placeKey);
      const ink = factInk(loc.updatedAt, nowS, null);
      const srcTag = sourceLabel(loc.source);
      const locChanged = animate && markFactChanged("location", `${locTitle}|${locText}|${loc.updatedAt}`);
      factRows.push(`<div class="pc-row${locChanged ? " fact-updated" : ""}"><span class="pc-k">${locTitle}</span><span class="pc-glyph">${SVG_ICONS.pin}</span><span class="pc-v" style="color:${ink}">${esc(locText)}</span>${srcTag ? `<span class="pc-src-badge">${esc(srcTag)}</span>` : "<span></span>"}</div>`);
    } else {
      factSignatures.delete("location");
    }

    // Appearance + Clothing (aligned with 816897cd: unattributed -> "嫌疑人", aligned rows)
    const appRaw = inputPeople(pStatus);
    const peopleMap = [];
    for (const item of appRaw) {
      if (item && (item.description || item.marking || item.known === true || item.identityConfirmed === true)
          && item.subjectId !== "suspect_c" && factEligible(item)) {
        peopleMap.push({ ...item, rows: [] });
      }
    }
    const namedCount = peopleMap.filter((x) => x.subjectId !== "unattributed").length;
    for (const person of (pStatus.clothing || [])) {
      if (!person || person.subjectId === "suspect_c") continue;
      const parts = person.parts || {};
      const outfit = factEligible(parts.fullBody) ? parts.fullBody : null;
      const seps = [parts.top, parts.bottom].filter((x) => factEligible(x));
      const useOutfit = outfit && seps.every((x) => Number(x.updatedAt || 0) <= Number(outfit.updatedAt || 0));
      const keys = useOutfit ? ["headgear", "fullBody"] : ["headgear", "top", "bottom"];
      const rows = keys.map((k) => parts[k]).filter((pt) => pt && (pt.type || pt.description) && factEligible(pt));
      if (!rows.length) continue;
      const existing = peopleMap.find((p) => p.subjectId === person.subjectId
        && (person.subjectId !== "unattributed" || namedCount < 2 || (person.reportId && p.reportId === person.reportId)));
      if (existing) existing.rows = rows;
      else peopleMap.push({ subjectId: person.subjectId, rows });
    }
    const rankOrder = { suspect_a: 0, suspect_b: 1, suspect_single: 2, jason_duval: 3, lucia_caminos: 4 };
    peopleMap.sort((a, b) => (rankOrder[a.subjectId] ?? 5) - (rankOrder[b.subjectId] ?? 5));
    const people = peopleMap.slice(0, 2);

    const threat = pStatus.threat && pStatus.threat.label && factEligible(pStatus.threat) ? pStatus.threat : null;
    const identityInHeader = people.some((p) => p.identityConfirmed === true && !shortSubjectName(p.name));
    let appHtml = "";
    if (people.length || threat) {
      const subjectTitle = (p) => {
        if (p.identityConfirmed && shortSubjectName(p.name)) return shortSubjectName(p.name);
        if (p.subjectId === "suspect_a") return "嫌犯 A";
        if (p.subjectId === "suspect_b") return "嫌犯 B";
        if (p.subjectId === "suspect_single") return "嫌犯";
        return "嫌疑人";
      };
      const colsHtml = people.map((p) => {
        const title = subjectTitle(p);
        const dyeMarked = p.dyeMarked === true || String(p.marking || "").includes("染料");
        const titleStyle = dyeMarked ? ' style="color:#ff4fd8"' : "";
        const lines = [];
        const rawDesc = String(p.description || p.marking || "").trim() || ((p.known === true || p.identityConfirmed === true) && !(p.rows || []).length ? "已知外貌" : "");
        const descText = rawDesc ? factText(locale, rawDesc, p.descriptionEn || p.markingEn, "") : "";
        if (descText) lines.push(`<div class="pc-garment" style="color:${factInk(p.updatedAt, nowS, null)}">${esc(descText)}</div>`);
        for (const g of (p.rows || [])) {
          const gText = factText(locale, g.type || g.description, g.typeEn, g.typeKey);
          const gInk = factInk(g.updatedAt, nowS, g.colorKey);
          lines.push(`<div class="pc-garment" style="color:${gInk}">${esc(gText)}</div>`);
        }
        return `<div class="pc-person">${title ? `<div class="pc-person-title"${titleStyle}>${esc(title)}</div>` : ""}${lines.join("")}</div>`;
      }).join("");
      const appChanged = animate && markFactChanged("appearance", colsHtml + (threat ? threat.label : ""));
      appHtml = `<div class="pc-app-sec${appChanged ? " fact-updated" : ""}">
        <div class="pc-app-head">
          <span class="pc-app-title">外观特征</span>
          ${identityInHeader ? `<span class="pc-id-badge">警方已确认身份</span>` : ""}
          ${threat ? `<span class="pc-threat ${threat.certainty === "confirmed" ? "confirmed" : ""}">${esc(threat.label)}</span>` : ""}
        </div>
        ${colsHtml ? `<div class="pc-people">${colsHtml}</div>` : ""}
      </div>`;
    } else {
      factSignatures.delete("appearance");
    }

    // Deployments: stable unitId merge + 20s lifetime + 5s caption tail hold + 2s->300ms notice handoff
    const depRanks = { on_scene: 0, incoming: 1, deploying: 1, pending: 2, reported: 3, unavailable: 4, outbound_order: 5, leaving: 5, withdrawn: 6 };
    const hasCoreFacts = !!(visual || search || wantedStyle || actionObj || mob || loc || people.length || threat);
    const rawDeps = [
      ...(Array.isArray(pStatus.deployments) ? pStatus.deployments : []),
      ...(Array.isArray(pStatus.deploymentPlans) ? pStatus.deploymentPlans.map((d) => ({ ...d, noticeOnly: true })) : []),
      ...(pStatus.deploymentNotice ? [{ ...pStatus.deploymentNotice, noticeOnly: true }] : [])
    ];
    const seenDepUnits = new Set();
    const eligibleDeps = [];
    for (const d of rawDeps) {
      if (!visibleSupportUnit(d) || !d.stage || d.stage === "reported" || !factEligible(d)) continue;
      const uid = unitIdentity(d);
      const holdKey = `${uid}:${d.updatedAt}`;
      let until = Math.max(Number(d.updatedAt) + DEPLOYMENT_DURATION_SEC, supportState.holdUntil.get(holdKey) || 0);
      if (d.assetId && policeAudioIds.has(d.assetId) && nowS > 0) {
        until = Math.max(until, nowS + DEPLOYMENT_CAPTION_TAIL_SEC);
      }
      supportState.holdUntil.set(holdKey, until);
      const keep = !hasCoreFacts || !nowS || nowS <= until;
      if (!keep) continue;
      const dedupKey = `${uid}:${d.noticeOnly ? "n" : "d"}`;
      if (seenDepUnits.has(dedupKey)) continue;
      seenDepUnits.add(dedupKey);
      eligibleDeps.push({ ...d, unitId: uid });
    }
    eligibleDeps.sort((a, b) => (depRanks[supportPhase(a.stage, a.unit, a.direction)] ?? 99) - (depRanks[supportPhase(b.stage, b.unit, b.direction)] ?? 99));

    // Enqueue fresh deployment notices (2s) before handing off to status board
    advanceSupportNotice();
    for (const d of eligibleDeps) {
      const phase = supportPhase(d.stage, d.unit, d.direction);
      const noticeKey = `${d.unitId}:${phase}:${d.updatedAt}`;
      const prevPhase = supportState.seenPhases.get(d.unitId);
      const age = factAgeSec(d.updatedAt, nowS);
      const fresh = age >= 0 && age <= 6;
      if (prevPhase !== `${phase}:${d.updatedAt}`) {
        supportState.seenPhases.set(d.unitId, `${phase}:${d.updatedAt}`);
        if (fresh && !supportState.settledKeys.has(noticeKey)
            && (!supportState.active || supportState.active.key !== noticeKey)
            && !supportState.queue.some((q) => q.key === noticeKey)) {
          supportState.queue.push({ key: noticeKey, item: d, phase });
        } else {
          supportState.settledKeys.add(noticeKey);
        }
      }
    }
    advanceSupportNotice();

    const boardDeps = eligibleDeps.filter((d) => {
      if (d.noticeOnly) return false;
      const phase = supportPhase(d.stage, d.unit, d.direction);
      const noticeKey = `${d.unitId}:${phase}:${d.updatedAt}`;
      if (supportState.active && supportState.active.key === noticeKey) return false;
      if (supportState.queue.some((q) => q.key === noticeKey)) return false;
      return true;
    });

    const depsHtml = boardDeps.length
      ? `<div class="pc-deploys ${boardDeps.length === 1 ? "single" : ""}">${boardDeps.map((d) => {
          const phase = supportPhase(d.stage, d.unit, d.direction);
          const urgent = phase === "on_scene";
          const age = factAgeSec(d.updatedAt, nowS);
          const stale = age > 45;
          const lbl = stageLabel(d);
          if (!lbl) return "";
          return `<div class="pc-dep-chip ${urgent ? "urgent" : ""} ${stale ? "stale" : ""}">
            <span class="pc-dep-glyph">${stageGlyph(d)}</span>
            <span class="pc-dep-text" style="color:${factInk(d.updatedAt, nowS, null)}">${esc(lbl)}</span>
          </div>`;
        }).join("")}</div>`
      : "";

    // Priority banner: active supportNotice (2s) > majorEvent (6.5s)
    if (supportState.active) {
      const act = supportState.active;
      const lbl = stageLabel(act.item);
      if (lbl) {
        hasBanner = true;
        bannerKind = "support";
        bannerTag = act.item.unit === "路障" ? "路障动态" : "支援动态";
        bannerText = lbl;
        bannerUrgent = act.phase === "on_scene";
        const rem = Math.max(0, act.untilMs - performance.now());
        bannerPct = Math.max(0, Math.min(100, (rem / SUPPORT_NOTICE_MS) * 100));
      }
    }
    if (!hasBanner) {
      const major = pStatus.majorEvent && pStatus.majorEvent.label ? pStatus.majorEvent : null;
      if (major) {
        const mAge = factAgeSec(major.updatedAt, nowS);
        if (mAge >= 0 && mAge <= 6.5) {
          hasBanner = true;
          bannerKind = "major";
          bannerTag = "警情变更";
          bannerText = major.label;
          bannerPct = Math.max(0, Math.min(100, (1 - mAge / 6.5) * 100));
        }
      }
    }

    if (hasCoreFacts || depsHtml) {
      hasPoliceCard = true;
      policeCard.dataset.wanted = wantedState;
      policeCard.classList.toggle("resting", !policeLines.length && !hasBanner);
      replaceMarkup($("pc-icon"), headIcon);
      if ($("pc-headline").textContent !== headline) $("pc-headline").textContent = headline;
      if ($("pc-age").textContent !== headAge.text) $("pc-age").textContent = headAge.text;
      $("pc-age").classList.toggle("fresh", headAge.fresh);
      updatePoliceDetails(policeCard, `
        ${search && visual && !mergeSearch ? `<div class="pc-search-sub">${esc(searchLabel)}</div>` : ""}
        ${factRows.length ? `<div class="pc-facts">${factRows.join("")}</div>` : ""}
        ${appHtml}
        ${depsHtml}
      `.trim(), animate);
    }
  }

  if (change !== "police") moveRadioLines(policeList, policeLines, animate, change === "all");

  if (hasBanner) {
    policeMajor.dataset.kind = bannerKind;
    if (bannerUrgent) policeMajor.dataset.urgent = "1";
    else delete policeMajor.dataset.urgent;
    if ($("pm-tag") && $("pm-tag").textContent !== bannerTag) $("pm-tag").textContent = bannerTag;
    if ($("pm-label").textContent !== bannerText) $("pm-label").textContent = bannerText;
    $("pm-bar").style.transform = "scaleX(" + bannerPct / 100 + ")";
  }

  policeCardActive = hasPoliceCard;
  const slide = animate && change !== "all";
  showPolicePanel(policeCard, hasPoliceCard, slide, () => {
    updatePoliceDetails(policeCard, "", false);
    $("pc-headline").textContent = "";
    $("pc-age").textContent = "";
  }, 300);
  showPolicePanel(policeMajor, hasBanner, slide, () => { $("pm-label").textContent = ""; }, 300);

  return !!(policeLines.length || hasPoliceCard || hasBanner);
}

let lastMissionText = "";
function renderMissionLyric(s, song) {
  const zone = $("mission-lyric-zone");
  const box = $("mission-lyric-box");
  const priEl = $("mission-lyric-primary");
  const origEl = $("mission-lyric-original");
  if (!zone || !box) return false;
  if (!song || song.lyrics_source !== "mission") {
    zone.classList.remove("visible");
    box.classList.remove("shown");
    lastMissionText = "";
    return false;
  }
  const cues = Array.isArray(song.cues) ? song.cues : [];
  const curIdx = typeof song.current_index === "number" ? song.current_index : -1;
  const cue = cues.find((c) => c.index === curIdx) || null;
  if (!cue) {
    zone.classList.remove("visible");
    box.classList.remove("shown");
    lastMissionText = "";
    return false;
  }
  const take = String(song.audio_id || song.audioId || "").replace(/^mission:/, "");
  const key = take === "8d3d71c4" ? "04" : take.replace(/^([0-9]{2})[a-z]$/, "$1");
  const design = missionProfile(key);
  const zoom = fontValue("mission_scale") / 100;
  for (const prop of ["primary", "source", "step", "space", "tracking"]) design[prop] *= zoom;
  const verticalStep = 41 * zoom;
  const mode = resolveDisplayMode("music");
  const srcText = String(cue.original || "").trim();
  const trText = mode === "source" ? "" : String(cue.translation || "").trim();
  const bilingual = mode === "bilingual" && !!trText && !!srcText && trText !== srcText;
  const han = /[\u3400-\u9fff\uf900-\ufaff]/.test(trText);
  const vertical = key === "03" && han;
  const condensed = design.face === "cond";
  const original = condensed ? srcText.toUpperCase() : srcText;
  const mainText = vertical ? Array.from(trText.replace(/　/g, "")).join("\n") : (trText || original);
  if (!mainText) {
    zone.classList.remove("visible");
    box.classList.remove("shown");
    lastMissionText = "";
    return false;
  }

  const lineCount = mainText.split("\n").length;
  const pitch = vertical ? (lineCount - 1) * verticalStep : 0;
  const mainH = vertical ? lineCount * verticalStep : design.primary * 1.2 * lineCount;
  const subH = bilingual ? design.source * 1.2 : 0;
  const firstCentre = Math.max(21, (mainH - pitch) / 2 + 3);
  const secondCentre = firstCentre + pitch + (vertical ? design.step : Math.max(design.step, (mainH + subH) / 2 - 2));
  const mainW = vertical ? design.primary + 16 : estimateTextWidth(mainText, design.primary, han, han ? design.space : design.tracking);
  const subW = bilingual ? estimateTextWidth(original, design.source, false, design.tracking) : 0;
  const textW = Math.max(64, mainW, subW) + 16;
  const textH = Math.max(64, Math.ceil(bilingual ? secondCentre + subH / 2 + 6 : firstCentre + (mainH + pitch) / 2 + 6));

  // Build design-space obstacles from police status card & bottom caption
  const obstacles = [];
  if (policeCardActive) {
    const pos = s.police_position || "topLeft";
    obstacles.push(pos === "bottomRight"
      ? { x: 1920 - 380, y: 1080 - 520, width: 350, height: 420 }
      : { x: 24, y: 36, width: 360, height: 420 });
  }
  if (mainVisible) {
    obstacles.push(s.caption_position === "top"
      ? { x: 192, y: 40, width: 1536, height: 140 }
      : { x: 192, y: 920, width: 1536, height: 140 });
  }

  const placed = placeMissionLyric(design, textW, textH, firstCentre, vertical, obstacles);
  const vw = window.innerWidth || 1920;
  const vh = window.innerHeight || 1080;
  const scale = Math.min(vw / 1920, vh / 1080);
  const stageLeft = (vw - 1920 * scale) / 2;
  const stageTop = (vh - 1080 * scale) / 2;

  zone.dataset.songKey = key;
  box.classList.toggle("vertical", vertical);
  const align = design.anchor === 4 ? "left" : design.anchor === 5 ? "center" : "right";
  Object.assign(box.style, {
    left: `${(stageLeft + placed.x * scale).toFixed(1)}px`,
    top: `${(stageTop + placed.y * scale).toFixed(1)}px`,
    width: `${(placed.width * scale).toFixed(1)}px`,
    textAlign: align
  });

  const zhFont = condensed ? '"MissionSansSC", var(--font-zh)' : '"MissionSerifSC", var(--font-zh)';
  const enFont = condensed ? '"MissionBarlowCond", var(--font-en)' : '"MissionGaramond", Georgia, serif';
  Object.assign(priEl.style, {
    lineHeight: vertical ? (verticalStep * placed.fit * scale) + "px" : "",
    color: design.tint,
    fontFamily: han ? zhFont : (trText ? "var(--font-zh)" : enFont),
    fontSize: `${(design.primary * placed.fit * scale).toFixed(1)}px`,
    letterSpacing: `${((han ? design.space : design.tracking) * placed.fit * scale).toFixed(2)}px`,
    fontWeight: han ? (condensed ? "700" : "500") : (condensed ? "600" : "400"),
    fontStyle: (!trText && design.face === "italic") ? "italic" : "normal"
  });
  priEl.textContent = mainText;

  if (bilingual) {
    Object.assign(origEl.style, {
      display: "block",
      color: design.silver,
      fontFamily: enFont,
      fontSize: `${(design.source * placed.fit * scale).toFixed(1)}px`,
      letterSpacing: `${(design.tracking * placed.fit * scale).toFixed(2)}px`,
      fontWeight: condensed ? "600" : "400",
      fontStyle: design.face === "italic" ? "italic" : "normal"
    });
    origEl.textContent = original;
  } else {
    origEl.style.display = "none";
    origEl.textContent = "";
  }

  zone.classList.add("visible");
  const fromBlank = !lastMissionText;
  lastMissionText = mainText;
  if (fromBlank && !s.reduced_motion && typeof requestAnimationFrame === "function") {
    box.classList.remove("shown");
    requestAnimationFrame(() => box.classList.add("shown"));
  } else {
    box.classList.add("shown");
  }
  return true;
}

function renderMusic(s, song, hasMusic, isMission, channels) {
  const musicZone = $("music-zone");
  if (isMission) {
    musicZone.classList.remove("visible");
    musicZone.classList.remove("preempted");
    renderMissionLyric(s, song);
    return;
  }
  renderMissionLyric(s, null);

  const pos = s.music_position || "right";
  musicZone.dataset.pos = pos;
  musicZone.classList.toggle("avoid-police", pos === "top" && policeCardActive && (s.police_position || "topLeft") === "topLeft");

  // Bottom lyrics temporarily yield to bottom radio/podcast speech while keeping timeline intact
  const hasRadioSpeech = s.radio_enabled && channels.some((c) => ["radio", "podcast"].includes(c.source_kind || c.channel));
  const preempted = pos === "bottom" && (s.caption_position || "bottom") === "bottom" && hasRadioSpeech;
  musicZone.classList.toggle("preempted", preempted);

  if (hasMusic && song && song.title) {
    musicZone.classList.add("visible");
    $("music-title").textContent = song.title;
    $("music-artist").textContent = song.artist || "";
    const cues = Array.isArray(song.cues) ? song.cues : [];
    const curIdx = typeof song.current_index === "number" ? song.current_index : -1;
    const interlude = curIdx < 0 && cues.length >= 2;
    const edgeCue = curIdx < 0 && cues.length === 1;
    const atOutro = edgeCue && typeof cues[0].end_seconds === "number" && typeof song.position_seconds === "number"
      && cues[0].end_seconds <= song.position_seconds;
    const horizontal = pos === "bottom";

    if (song.instrumental && !cues.length) {
      replaceMarkup($("lyrics-lines"), `<div class="lyric-item neighbor"><div class="lyric-primary">♪ 纯音乐，请欣赏</div></div>`);
    } else {
      replaceMarkup($("lyrics-lines"), cues.map((cue, idx) => {
        let posCls = "neighbor next";
        let isCenter = false;
        let isCurrent = false;
        if (curIdx >= 0) {
          if (cue.index === curIdx) { posCls = "current"; isCenter = true; isCurrent = true; }
          else if (cue.index < curIdx) posCls = "neighbor past";
          else posCls = "neighbor next";
        } else if (interlude) {
          // 89173127: cues is [before, next_center, following?]; keep next centered & dimmed
          if (idx === 0) posCls = "neighbor past";
          else if (idx === 1) { posCls = "center-dim"; isCenter = true; }
          else posCls = "neighbor next";
        } else if (edgeCue) {
          posCls = atOutro ? "neighbor past edge" : "neighbor next edge";
        }

        const { primary, secondary } = pickText(cue.original, cue.translation, "music");
        const showSec = secondary && (!horizontal || isCenter);
        const remSec = (typeof cue.end_seconds === "number" && typeof song.position_seconds === "number")
          ? Math.max(0, cue.end_seconds - Math.max(cue.start_seconds || 0, song.position_seconds))
          : 0;
        const isSide = pos === "right" || pos === "left";
        const longLine = isCurrent && isSide && !s.reduced_motion && remSec >= 2.4
          && (primary.length > 34 || (showSec && secondary.length > 68));
        if (longLine) {
          const delay = Math.max(0.8, remSec * 0.38).toFixed(2);
          const dur = Math.min(remSec * 0.52, 2.8).toFixed(2);
          return `<div class="lyric-item ${posCls} long-scroll" style="--read-delay:${delay}s;--read-dur:${dur}s">
            <div class="lyric-scroll-window"><div class="lyric-scroll-inner"><div class="lyric-primary">${esc(primary)}</div></div></div>
            ${showSec ? `<div class="lyric-secondary">${esc(secondary)}</div>` : ""}
          </div>`;
        }
        return `<div class="lyric-item ${posCls}">
          <div class="lyric-primary">${esc(primary)}</div>
          ${showSec ? `<div class="lyric-secondary">${esc(secondary)}</div>` : ""}
        </div>`;
      }).join(""));
    }
  } else {
    musicZone.classList.remove("visible");
  }
}

function renderCaption(s, channels, hasMusic) {
  const radioItem = s.radio_enabled
    ? channels.find((c) => ["radio", "podcast"].includes(c.source_kind || c.channel))
    : null;
  const npcItem = (s.npc_enabled && !radioItem && !hasMusic)
    ? channels.find((c) => (c.source_kind || c.channel) === "npc")
    : null;
  const fallbackItem = (!radioItem && !npcItem && s.radio_enabled)
    ? channels.find((c) => !["police", "music", "npc"].includes(c.source_kind || c.channel))
    : null;
  const mainItem = radioItem || npcItem || fallbackItem;

  const capZone = $("caption-zone");
  const capPri = $("caption-primary");
  const capSec = $("caption-secondary");
  if (mainItem) {
    const kind = mainItem.source_kind || mainItem.channel || "";
    capZone.dataset.kind = kind;
    const prefix = kind === "radio" ? "电台：" : kind === "podcast" ? "播客：" : kind === "npc" ? "路人：" : "";
    const { primary, secondary } = pickText(mainItem.original, mainItem.translation, kind);
    replaceMarkup(capPri, prefix
      ? `<span class="caption-prefix ${esc(kind)}">${esc(prefix)}</span>${esc(primary)}`
      : esc(primary));
    if (capSec.textContent !== secondary) capSec.textContent = secondary;
  } else {
    delete capZone.dataset.kind;
    replaceMarkup(capPri, "");
    capSec.textContent = "";
  }

  return !!mainItem;
}

function renderStatus() {
  const hdmi = state.hdmi;
  const waiting = hdmi && !hdmi.connected;
  const silent = hdmi && hdmi.connected && hdmi.raw_dbfs < -85;
  $("hdmi-help").textContent = !hdmi
    ? "主机玩家请先在下方「显示器悬浮窗」填写电视 IP，再选「电视 HDMI」。"
    : waiting ? "等待 " + hdmi.ip + " · 请在电视上选择「开启 HDMI 取音和字幕」，电脑端口 " + hdmi.port
    : silent ? "已连接 · 暂无声音，请检查电视是否静音及 HDMI 信号源"
    : "已接收 " + hdmi.ip + " · 原始 " + hdmi.raw_dbfs + " dBFS · 增益 " + hdmi.gain_db + " dB";
  const dot = $("status-dot");
  const lbl = $("status-label");
  const rs = state.resource_status || {};
  dot.className = "dot";

  if (!state.wsConnected) {
    dot.classList.add("error");
    lbl.textContent = "已断开，重连中…";
    $("standby-msg").textContent = "与本地字幕服务断开连接，正在自动重连…";
  } else if (state.paused) {
    dot.classList.add("paused");
    lbl.textContent = "已暂停";
    $("standby-msg").textContent = "识别已暂停 · 点击右上角「继续」恢复监听";
  } else if (state.audio_error) {
    dot.classList.add("error");
    lbl.textContent = "音频异常";
    $("standby-msg").textContent = state.audio_error;
  } else if (!state.demo && (waiting || silent)) {
    dot.classList.add("paused");
    lbl.textContent = waiting ? "等待电视取音" : "HDMI 暂无声音";
    $("standby-msg").textContent = $("hdmi-help").textContent;
  } else if (rs.stage === "error") {
    dot.classList.add("error");
    lbl.textContent = "引擎出错";
    $("standby-msg").textContent = rs.message || "字幕引擎加载失败";
  } else if (rs.stage === "ready" || rs.stage === "partial") {
    dot.classList.add("ready");
    lbl.textContent = state.demo ? "演示模式" : "监听中";
    const dev = state.active_device_name ? `设备：${state.active_device_name}` : "等待音频输入";
    $("standby-msg").textContent = `${rs.message || "字幕库就绪"} · ${dev}`;
  } else {
    lbl.textContent = "加载中…";
    $("standby-msg").textContent = rs.message || "正在加载字幕数据库…";
  }

  $("engine-status-box").textContent = [
    rs.message || "状态未知",
    state.active_device_name ? `当前音频：${state.active_device_name}` : "",
    state.audio_error ? `音频错误：${state.audio_error}` : ""
  ].filter(Boolean).join("\n");

  if ($("lang-pack-hint")) {
    const packs = state.installed_languages || [];
    $("lang-pack-hint").textContent = packs.length
      ? "已检测语言包：" + packs.map((p) => `${p.locale}(${(p.resources || []).length}库)`).join(" · ")
      : "未检测到 GameSub/languages/ 语言包：请手动下载 v1.3.0 pack.<语种>.zip 解压至此目录。";
  }

  $("btn-pause").textContent = state.paused ? "继续" : "暂停";
  $("btn-pause").classList.toggle("active", state.paused);
  $("btn-demo").classList.toggle("active", state.demo);
  $("btn-demo").textContent = state.demo ? "退出演示" : "演示";

  const mcDot = $("mc-dot");
  if (mcDot) {
    mcDot.className = dot.className;
    $("mc-title").textContent = lbl.textContent;
    $("mc-sub").textContent = state.active_device_name || rs.message || "等待音频输入";
    $("mc-btn-pause").textContent = state.paused ? "继续" : "暂停";
    $("mc-btn-pause").classList.toggle("active", state.paused);
  }
}

let tvNetTimer = null;
function showTvDisconnectBadge(disconnected) {
  const badge = $("tv-net-badge");
  if (!badge) return;
  if (tvNetTimer) {
    clearTimeout(tvNetTimer);
    tvNetTimer = null;
  }
  if (!disconnected) {
    badge.classList.remove("visible");
    return;
  }
  badge.classList.add("visible");
  tvNetTimer = setTimeout(() => badge.classList.remove("visible"), 4000);
}

function syncControlsFromSettings() {
  const s = state.settings;
  document.querySelectorAll(".seg[data-seg]").forEach((seg) => {
    const key = seg.dataset.seg;
    const val = String(s[key]);
    seg.querySelectorAll("button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.val === val);
    });
  });
  const profiles = {
    precision: "沿用原引擎的扫描与确认规则。",
    balanced: "实验模式 · 有声音时按需加扫，最快每 250 ms 一次。强匹配经分段复核可提前显示。",
    fast: "实验模式 · 最快每 125 ms 加扫，多声道可补查前置左右声道。CPU 占用和误报风险可能增加。"
  };
  $("profile-hint").textContent = profiles[s.recognition_profile] + " 切档会重新加载字幕库。";
  $("rng-offset").value = String(s.offset_ms || 0);
  $("offset-val").textContent = `${s.offset_ms > 0 ? "+" : ""}${s.offset_ms || 0} ms`;
  if ($("rng-cap-offset")) {
    const cy = Number(s.caption_offset_y || 0);
    $("rng-cap-offset").value = String(cy);
    $("cap-offset-val").textContent = `${cy > 0 ? "+" : ""}${cy} px`;
  }
  syncFontControls();
  $("chk-radio").checked = !!s.radio_enabled;
  $("chk-npc").checked = !!s.npc_enabled;
  $("chk-music").checked = !!s.music_enabled;
  $("chk-police").checked = !!s.police_enabled;
  $("chk-fast-scan").checked = !!s.police_fast_scan;
  if ($("chk-stereo-filter")) $("chk-stereo-filter").checked = s.media_stereo_filter !== false;
  $("chk-reduced-motion").checked = !!s.reduced_motion;
  if ($("inp-tv-ip") && document.activeElement !== $("inp-tv-ip")) {
    $("inp-tv-ip").value = s.tv_ip || "";
  }
  document.querySelectorAll(".mc-chip[data-ch]").forEach((chip) => {
    chip.classList.toggle("active", !!s[chip.dataset.ch]);
  });
}

function matchHistoryFilter(item, filter) {
  if (!filter || filter === "all") return true;
  if (filter === "radio") return item.kind === "radio" || item.kind === "podcast";
  return item.kind === filter;
}

function renderHistoryInto(box, emptyMsg) {
  if (!box) return;
  const filter = state.historyFilter || "all";
  const items = state.history.filter((h) => matchHistoryFilter(h, filter));
  if (!items.length) {
    box.innerHTML = `<div class="status-box" style="text-align:center;padding:20px">${esc(emptyMsg)}</div>`;
    return;
  }
  const kindLabel = { radio: "电台", podcast: "播客", npc: "路人", police: "警频" };
  box.innerHTML = [...items].reverse().map((h) => {
    const tag = kindLabel[h.kind] || h.kind;
    const role = h.kind === "police" && ROLE_LABEL[h.speaker_role] ? ` · ${ROLE_LABEL[h.speaker_role]}` : "";
    const copyText = [h.translation, h.original].filter(Boolean).join("\n");
    return `<div class="hist-item" data-copy="${esc(copyText)}" title="点击复制">
      <div class="hist-meta">
        <span class="hist-tag ${esc(h.kind)}">${esc(tag + role)}</span>
        <span>${esc(h.time)}</span>
      </div>
      ${h.translation ? `<div class="hist-zh">${esc(h.translation)}</div>` : ""}
      ${h.original ? `<div class="hist-en">${esc(h.original)}</div>` : ""}
    </div>`;
  }).join("");
}

function renderHistory() {
  const empty = state.history.length ? "当前频道筛选下暂无记录" : "暂无识别记录，播放游戏音频后会自动记在这里";
  renderHistoryInto($("history-list"), empty);
  renderHistoryInto($("mc-history-list"), empty);
}

function setHistoryFilter(filter) {
  state.historyFilter = filter || "all";
  document.querySelectorAll('.filter-pills[data-filter-group="history"] button').forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.filter === state.historyFilter);
  });
  renderHistory();
}

function bindHistoryCopy(box) {
  if (!box) return;
  box.addEventListener("click", (e) => {
    const card = e.target.closest(".hist-item");
    if (!card || !card.dataset.copy) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(card.dataset.copy).catch(() => {});
    }
    const metaRight = card.querySelector(".hist-meta span:last-child");
    if (metaRight) {
      const prev = metaRight.textContent;
      metaRight.textContent = "已复制";
      setTimeout(() => { metaRight.textContent = prev; }, 900);
    }
  });
}
bindHistoryCopy($("history-list"));
bindHistoryCopy($("mc-history-list"));

function settingsError(message = "") {
  $("settings-error").textContent = message;
  $("settings-error").hidden = !message;
}

async function postJson(path, payload = {}) {
  const response = await fetch(path, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.detail || "操作失败");
  return result;
}

let settingsPending = Promise.resolve();
function patchSettings(patch) {
  const previous = { ...state.settings };
  Object.assign(state.settings, patch);
  syncControlsFromSettings();
  renderAll();
  settingsError();
  settingsPending = settingsPending.then(() => postJson("/api/settings", patch)).catch((err) => {
    for (const key of Object.keys(patch)) {
      if (state.settings[key] === patch[key]) state.settings[key] = previous[key];
    }
    syncControlsFromSettings();
    renderAll();
    settingsError("设置保存失败 · " + err.message);
  });
  return settingsPending;
}

async function loadDevices() {
  try {
    const data = await (await fetch("/api/devices")).json();
    const sel = $("sel-device");
    sel.innerHTML = (data.devices || []).map((d) => {
      const tag = d.index === -2 ? "[局域网]" : d.is_loopback ? "[系统回环]" : "[输入设备]";
      const def = d.is_default ? " ★" : "";
      const info = `${d.sample_rate}Hz/${d.channels}ch`;
      return `<option value="${d.index}">${esc(`${tag} ${d.name} (${info})${def}`)}</option>`;
    }).join("");
    if (data.active_device_index != null) {
      sel.value = String(data.active_device_index);
    }
  } catch (err) {
    settingsError("无法获取音频设备 · " + err.message);
  }
}

function updateMeter(rms, dbfs) {
  const pct = Math.max(0, Math.min(100, ((dbfs + 72) / 72) * 100));
  const dbText = `${Number(dbfs).toFixed(1)} dB`;
  $("mini-meter-fill").style.width = `${pct.toFixed(0)}%`;
  $("lg-meter-fill").style.width = `${pct.toFixed(0)}%`;
  $("meter-db").textContent = dbText;
  if ($("mc-meter-fill")) {
    $("mc-meter-fill").style.width = `${pct.toFixed(0)}%`;
    $("mc-meter-db").textContent = dbText;
  }
  const bars = $("standby-wave").children;
  for (let i = 0; i < bars.length; i++) {
    const weight = 1 - Math.abs(i - 3) * 0.18;
    const h = Math.max(3, Math.min(18, 3 + (pct / 100) * 18 * weight * (0.75 + Math.random() * 0.45)));
    bars[i].style.height = `${h.toFixed(1)}px`;
  }
}

// Drawers
function openDrawer(id) {
  closeDrawers();
  $(id).classList.add("open");
  $("backdrop").classList.add("open");
  document.body.classList.add("ui-active");
  if (id === "drawer-settings") {
    loadDevices();
    if (state.settings.tv_ip) callTvHud("status", true);
  }
  if (id === "drawer-history") renderHistory();
}
function closeDrawers() {
  $("drawer-settings").classList.remove("open");
  $("drawer-history").classList.remove("open");
  $("backdrop").classList.remove("open");
  document.body.classList.remove("ui-active");
}

$("btn-settings").onclick = () => openDrawer("drawer-settings");
$("btn-history").onclick = () => openDrawer("drawer-history");
$("close-settings").onclick = closeDrawers;
$("close-history").onclick = closeDrawers;
$("backdrop").onclick = closeDrawers;

function setDemo(enabled) {
  clearTimeout(demoTimer);
  resetSupportState();
  factSignatures.clear();
  state.demo = enabled;
  if (enabled) {
    demoStartedAt = performance.now();
    const tick = () => {
      renderAll("demo");
      const elapsed = performance.now() - demoStartedAt;
      demoTimer = setTimeout(tick, Math.ceil(500 - elapsed % 500));
    };
    demoTimer = setTimeout(tick, 500);
  }
  renderAll();
}
$("demo-scene").onchange = () => setDemo(true);
$("btn-demo").onclick = () => setDemo(!state.demo);
$("btn-pause").onclick = async () => {
  await fetch("/api/pause", { method: "POST" });
};

function renderTvHudStatus(info) {
  if (!info) return;
  for (const st of [$("tv-hud-state"), $("mc-tv-state")].filter(Boolean)) {
    if (info.running === true) {
      st.textContent = "运行中";
      st.style.color = "var(--ok-green)";
    } else if (info.running === false) {
      st.textContent = "未运行";
      st.style.color = "var(--text-dim)";
    } else if (info.ok === false) {
      st.textContent = "连接失败";
      st.style.color = "var(--alert-red)";
    }
  }
  for (const box of [$("tv-hud-msg"), $("mc-tv-msg")].filter(Boolean)) {
    if (info.message) {
      box.style.display = "block";
      box.textContent = info.message;
    }
  }
}

async function callTvHud(action, silent, scene) {
  const btns = [
    "btn-tv-start", "btn-tv-demo", "btn-tv-reload", "btn-tv-stop", "btn-tv-kill",
    "mc-tv-start", "mc-tv-demo", "mc-tv-reload", "mc-tv-stop"
  ].map((id) => $(id)).filter(Boolean);
  const tvIp = ($("inp-tv-ip")?.value || state.settings.tv_ip || "").trim();
  if (!silent) {
    btns.forEach((b) => { b.disabled = true; });
    renderTvHudStatus({ message: "正在发送指令到显示器…" });
  }
  try {
    const res = await fetch("/api/tv-hud", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, tv_ip: tvIp, scene })
    });
    const data = await res.json();
    if (!silent || data.ok) renderTvHudStatus(data);
  } catch (err) {
    if (!silent) renderTvHudStatus({ ok: false, message: "请求失败，请确认本地字幕服务正在运行" });
  } finally {
    if (!silent) btns.forEach((b) => { b.disabled = false; });
  }
}

$("btn-tv-start").onclick = () => callTvHud("start", false);
$("btn-tv-demo").onclick = () => callTvHud("demo", false, $("btn-tv-scene").value);
$("btn-tv-reload").onclick = () => callTvHud("reload", false);
$("btn-tv-stop").onclick = () => callTvHud("stop", false);
$("btn-tv-kill").onclick = () => callTvHud("kill", false);
if ($("mc-tv-start")) $("mc-tv-start").onclick = () => callTvHud("start", false);
if ($("mc-tv-demo")) $("mc-tv-demo").onclick = () => callTvHud("demo", false, $("mc-tv-scene").value);
if ($("mc-tv-reload")) $("mc-tv-reload").onclick = () => callTvHud("reload", false);
if ($("mc-tv-stop")) $("mc-tv-stop").onclick = () => callTvHud("stop", false);
if ($("mc-btn-pause")) $("mc-btn-pause").onclick = async () => { await fetch("/api/pause", { method: "POST" }); };
if ($("mc-btn-settings")) $("mc-btn-settings").onclick = () => openDrawer("drawer-settings");
document.querySelectorAll(".mc-chip[data-ch]").forEach((chip) => {
  chip.onclick = () => {
    const k = chip.dataset.ch;
    patchSettings({ [k]: !state.settings[k] });
  };
});
document.querySelectorAll('.filter-pills[data-filter-group="history"] button').forEach((btn) => {
  btn.onclick = () => setHistoryFilter(btn.dataset.filter);
});
if ($("rng-cap-offset")) {
  $("rng-cap-offset").oninput = (e) => {
    const v = Number(e.target.value);
    $("cap-offset-val").textContent = `${v > 0 ? "+" : ""}${v} px`;
    document.body.style.setProperty("--caption-offset-y", String(v));
  };
  $("rng-cap-offset").onchange = (e) => patchSettings({ caption_offset_y: Number(e.target.value) });
}
if ($("btn-cap-offset-zero")) $("btn-cap-offset-zero").onclick = () => patchSettings({ caption_offset_y: 0 });
// Keep the thumb under the finger while earlier saves echo over WebSocket.
const fontDraft = new Map();
let fontTimer;
let savingFonts = false;
function fontValue(key) {
  return fontDraft.get(key) ?? state.settings[key] ?? 100;
}
function syncFontControls() {
  for (const [key, { slider, reset, name }] of fontControls) {
    const value = fontValue(key);
    slider.value = String(value);
    slider.setAttribute("aria-valuetext", value + "%");
    slider.style.setProperty("--fill", ((value - 50) / 1.5) + "%");
    reset.textContent = value + "%";
    reset.setAttribute("aria-label", name + " " + value + "%，还原至 100%");
    reset.classList.toggle("modified", value !== 100);
  }
}
async function saveFonts() {
  clearTimeout(fontTimer);
  fontTimer = null;
  if (savingFonts || !fontDraft.size) return;
  savingFonts = true;
  const patch = {};
  for (const [key, value] of fontDraft) patch[key] = value;
  await patchSettings(patch);
  for (const [key, value] of Object.entries(patch)) {
    if (fontDraft.get(key) === value) fontDraft.delete(key);
  }
  savingFonts = false;
  syncFontControls();
  renderAll();
  if (fontDraft.size && !fontTimer) saveFonts();
}
function changeFont(key, value, commit) {
  fontDraft.set(key, value);
  syncFontControls();
  renderAll();
  if (commit) return saveFonts();
  if (!fontTimer) fontTimer = setTimeout(saveFonts, 160);
}
$("reset-fonts").onclick = () => {
  for (const key of fontControls.keys()) fontDraft.set(key, 100);
  return saveFonts();
};
$("jump-fonts").onclick = () => {
  $("font-panel").scrollIntoView({ block: "start" });
  $("font-panel").focus({ preventScroll: true });
};
$("inp-tv-ip").onchange = (e) => patchSettings({ tv_ip: e.target.value.trim() });

$("btn-reset-stream").onclick = async () => {
  await fetch("/api/reset", { method: "POST" });
};
$("btn-clear-history").onclick = async () => {
  await fetch("/api/history/clear", { method: "POST" });
};
$("btn-refresh-dev").onclick = loadDevices;

$("sel-device").onchange = async (e) => {
  const idx = Number(e.target.value);
  if (!isNaN(idx)) {
    const select = e.target;
    select.disabled = true;
    settingsError();
    try {
      await settingsPending;
      await postJson("/api/device", { device_index: idx });
    } catch (err) {
      settingsError(err.message);
      select.value = String(state.active_device_index ?? "");
    } finally {
      select.disabled = false;
    }
  }
};

const NUMERIC_SEG_KEYS = new Set(["police_display_mode"]);
document.querySelectorAll(".seg[data-seg]").forEach((seg) => {
  const key = seg.dataset.seg;
  seg.querySelectorAll("button").forEach((btn) => {
    btn.onclick = () => {
      const raw = btn.dataset.val;
      const val = NUMERIC_SEG_KEYS.has(key) ? Number(raw) : raw;
      if (key === "recognition_profile" && val === state.settings[key]) return;
      patchSettings({ [key]: val });
    };
  });
});

$("rng-offset").oninput = (e) => {
  const v = Number(e.target.value);
  $("offset-val").textContent = `${v > 0 ? "+" : ""}${v} ms`;
};
$("rng-offset").onchange = (e) => patchSettings({ offset_ms: Number(e.target.value) });
$("btn-offset-zero").onclick = () => patchSettings({ offset_ms: 0 });

$("chk-radio").onchange = (e) => patchSettings({ radio_enabled: e.target.checked });
$("chk-npc").onchange = (e) => patchSettings({ npc_enabled: e.target.checked });
$("chk-music").onchange = (e) => patchSettings({ music_enabled: e.target.checked });
$("chk-police").onchange = (e) => patchSettings({ police_enabled: e.target.checked });
$("chk-fast-scan").onchange = (e) => patchSettings({ police_fast_scan: e.target.checked });
if ($("chk-stereo-filter")) $("chk-stereo-filter").onchange = (e) => patchSettings({ media_stereo_filter: e.target.checked });
$("chk-reduced-motion").onchange = (e) => patchSettings({ reduced_motion: e.target.checked });

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeDrawers();
});

// WebSocket connection with auto-reconnect
let ws;
let lastMessageAt = 0;
function clearLiveHud() {
  state.caption = state.music = state.police = null;
  resetSupportState();
  factSignatures.clear();
  updateMeter(0, -96);
  renderAll();
}
function connectWs() {
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const query = urlTheme === "transparent" ? "?meter=0" : "";
  ws = new WebSocket(`${proto}//${location.host}/ws${query}`);
  ws.onopen = () => {
    state.wsConnected = true;
    lastMessageAt = performance.now();
    showTvDisconnectBadge(false);
    renderStatus();
  };
  ws.onclose = () => {
    state.wsConnected = false;
    showTvDisconnectBadge(true);
    clearLiveHud();
    setTimeout(connectWs, 1200);
  };
  ws.onmessage = (ev) => {
    lastMessageAt = performance.now();
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    switch (msg.type) {
      case "init":
        state.hdmi = msg.hdmi || null;
        Object.assign(state.settings, msg.settings || {});
        state.installed_languages = msg.installed_languages || [];
        state.paused = !!msg.paused;
        state.active_device_index = msg.active_device_index;
        state.active_device_name = msg.active_device_name || "";
        state.audio_error = msg.audio_error || "";
        state.resource_status = msg.resource_status || state.resource_status;
        state.caption = msg.caption || null;
        state.music = msg.music || null;
        state.police = msg.police || null;
        state.clock_s = msg.clock_s || 0;
        state.history = msg.history || [];
        syncControlsFromSettings();
        renderAll();
        renderHistory();
        if (window.innerWidth <= 720 && state.settings.tv_ip && (urlTheme || state.settings.theme) !== "transparent") {
          callTvHud("status", true);
        }
        break;
      case "settings":
        Object.assign(state.settings, msg.settings || {});
        syncControlsFromSettings();
        renderAll();
        break;
      case "resource_status":
        state.resource_status = msg.status || state.resource_status;
        renderStatus();
        break;
      case "caption":
        state.caption = msg.caption || null;
        if (msg.clock_s) state.clock_s = msg.clock_s;
        if (Array.isArray(msg.history_added) && msg.history_added.length) {
          state.history.push(...msg.history_added);
          if (state.history.length > 150) state.history = state.history.slice(-150);
          if ($("drawer-history").classList.contains("open") || window.innerWidth <= 720) renderHistory();
        }
        renderAll("caption");
        break;
      case "music":
        state.music = msg.music || null;
        if (msg.clock_s) state.clock_s = msg.clock_s;
        renderAll("music");
        break;
      case "police":
        state.police = msg.status || null;
        if (!state.police) resetSupportState();
        if (msg.clock_s) state.clock_s = msg.clock_s;
        renderAll("police");
        break;
      case "clock":
        if (msg.clock_s) state.clock_s = msg.clock_s;
        if (state.police) renderAll("police");
        break;
      case "clear":
        state.caption = null;
        state.music = null;
        state.police = null;
        resetSupportState();
        factSignatures.clear();
        renderAll();
        break;
      case "paused":
        state.paused = !!msg.paused;
        renderStatus();
        break;
      case "heartbeat":
        if (msg.hdmi || state.hdmi) {
          state.hdmi = msg.hdmi || null;
          renderStatus();
        }
        break;
      case "device_changed":
        state.hdmi = msg.hdmi || null;
        state.active_device_index = msg.device_index;
        state.active_device_name = msg.device_name || "";
        $("sel-device").value = String(msg.device_index);
        state.audio_error = "";
        renderStatus();
        break;
      case "audio_error":
        state.audio_error = msg.message || "";
        renderStatus();
        break;
      case "history_cleared":
        state.history = [];
        renderHistory();
        break;
      case "tv_hud_status":
        renderTvHudStatus(msg.status);
        break;
      case "meter":
        updateMeter(msg.rms || 0, msg.dbfs ?? -96);
        if (msg.clock_s) state.clock_s = msg.clock_s;
        break;
    }
  };
}

setInterval(() => {
  if (state.wsConnected && performance.now() - lastMessageAt > 6500) {
    const stale = ws;
    stale.onmessage = stale.onclose = null;
    stale.close();
    state.wsConnected = false;
    showTvDisconnectBadge(true);
    clearLiveHud();
    connectWs();
  }
}, 1000);

syncControlsFromSettings();
const requestedScene = urlParams.get("scene");
if (demoOptions.some(([id]) => id === requestedScene)) $("demo-scene").value = requestedScene;
setDemo(urlParams.get("demo") === "1");
connectWs();
