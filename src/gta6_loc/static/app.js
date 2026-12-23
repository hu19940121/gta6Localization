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

const SVG_ICONS = {
  visualEye: (c) => `<svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="${c}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 9Q9 2.2 16.5 9Q9 15.8 1.5 9Z"/><circle cx="9" cy="9" r="2.6" fill="${c}" stroke="none"/></svg>`,
  lostEye: (c) => `<svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="${c}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 9Q9 2.2 16.5 9Q9 15.8 1.5 9Z"/><circle cx="9" cy="9" r="2.2"/><path d="M3 15L15 3"/></svg>`,
  reportedDoc: (c) => `<svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="${c}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="2.2" y="3" width="13.6" height="12" rx="1.2"/><path d="M5.2 6.6H12.8M5.2 10.4H10.8"/></svg>`,
  respondingDot: (c) => `<svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="${c}" stroke-width="1.65"><circle cx="9" cy="9" r="5.5"/><circle cx="9" cy="9" r="2" fill="${c}" stroke="none"/></svg>`,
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

const SUPPORT_UNITS = new Set(["空中单位", "特警", "战术单位", "国安局", "军方", "坦克", "路障", "警犬", "水上单位", "海岸警卫队"]);
function visibleSupportUnit(item) {
  return !!(item && SUPPORT_UNITS.has(item.unit));
}
function supportPhase(stage, unit, direction) {
  const s = String(stage || "");
  if (direction === "outbound" && s !== "withdrawn" && s !== "unavailable") return "outbound_order";
  if (unit === "路障" && (s === "deploying" || s === "on_scene")) return "on_scene";
  switch (s) {
    case "requested": case "ordered": case "authorized": case "dispatched": case "expected": return "pending";
    case "en_route": case "arriving": return "incoming";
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
  // Stable age bands keep clock ticks from repainting the entire card.
  const age = factAgeSec(updatedAt, nowS);
  const color = VEHICLE_PAINT[String(colorKey || "").toLowerCase()];
  const ink = typeof color === "string" ? color : "#edf2fa";
  return age > 45 ? ink + "B8" : age > 20 ? ink + "DB" : ink;
}

const state = {
  wsConnected: false,
  paused: false,
  demo: false,
  settings: {
    display_mode: "bilingual",
    size_preset: 1,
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
    caption_scale: 100,
    hud_contrast: "standard",
    recognition_profile: "precision",
    npc_mode: "precision",
    police_fast_scan: true,
    media_stereo_filter: true,
    reduced_motion: false,
    tv_ip: ""
  },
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
const $ = (id) => document.getElementById(id);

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

function applyThemeAndSize() {
  const theme = urlTheme || state.settings.theme || "dark";
  document.body.dataset.theme = theme;
  document.body.dataset.size = String(state.settings.size_preset ?? 1);
  document.body.dataset.contrast = state.settings.hud_contrast || "standard";
  document.body.dataset.captionPos = state.settings.caption_position || "bottom";
  document.body.style.setProperty("--caption-offset-y", String(Number(state.settings.caption_offset_y || 0)));
  document.body.style.setProperty("--caption-scale", String((Number(state.settings.caption_scale || 100)) / 100));
  document.body.classList.toggle("reduced-motion", !!state.settings.reduced_motion);
  $("hud").style.transform = "";
}

function pickText(original, translation) {
  const mode = state.settings.display_mode || "bilingual";
  const orig = (original || "").trim();
  const tr = (translation || "").trim();
  if (mode === "source") return { primary: orig || tr, secondary: "" };
  if (mode === "zh") return { primary: tr || orig, secondary: "" };
  if (tr && orig && tr !== orig) return { primary: tr, secondary: orig };
  return { primary: tr || orig, secondary: "" };
}

// Start times are relative to entering demo mode, independent of the live
// audio clock. The same utterance keeps its identity while newer ones arrive.
const demoRadio = [
  [0, "dispatcher", "各单位注意，华盛顿海滩接到报案，涉及一辆红色跑车。", "All units, a red sports car was reported at Washington Beach."],
  [1.5, "officer", "收到，正在赶往现场。", "Copy, we're on our way."],
  [4, "air_unit", "看到那辆车了，就在海滨大道。", "We've spotted the car on Ocean Drive."],
  [7, "dispatcher", "收到，已更新车辆和人员信息。", "Copy. Vehicle and occupant descriptions updated."],
  [10, "officer", "调度中心，已找到车主，正在核实情况。", "Dispatch, we've located the owner. Checking the report now."],
  [13, "dispatcher", "收到，确认是误报，各单位恢复巡逻。", "Copy. False alarm confirmed. Resume patrol."]
];

function getDemoPayload() {
  const elapsed = (performance.now() - demoStartedAt) / 1000;
  const cycle = 18;
  const t = elapsed % cycle;
  const start = 1; // The status renderer reserves zero for an unknown clock.
  const now = start + t;
  const lines = demoRadio.filter(([at]) => at <= t && t - at < 7)
    .slice(-3).reverse().map(([at, speaker_role, translation, original]) => ({
      source_kind: "police", speaker_role, translation, original,
      presentation_id: `demo-${Math.floor(elapsed / cycle)}-${at}`
    }));
  return {
    clock_s: now,
    caption: {
      source_kind: "mixed",
      channels: [
        {
          source_kind: "radio",
          original: "Welcome back to Vice City FM, traffic is backed up all the way down Ocean Beach!",
          translation: "欢迎回到罪恶都市调频，海滨大道一路堵得水泄不通！"
        },
        ...lines
      ]
    },
    music: {
      visible: true,
      title: "Love Is A Long Road",
      artist: "Tom Petty",
      instrumental: false,
      current_index: 1,
      cues: [
        { index: 0, original: "There was a girl I knew", translation: "我曾认识一个女孩" },
        { index: 1, original: "She said she cared about me", translation: "她说她在乎我" },
        { index: 2, original: "She tried to make my world", translation: "她试着让我的世界" }
      ]
    },
    police: {
      action: t < 4 ? { state: "reported", label: "接到报案", updatedAt: start }
        : t < 13 ? { state: "responding", label: "已发现车辆 · 核实中", updatedAt: start + 4 }
        : { state: "inactive", label: "警情解除", updatedAt: start + 13 },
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
        ? [{ unit: "空中单位", stage: "on_scene", updatedAt: start + 5 }]
        : [],
      majorEvent: t >= 7 && t < 13 ? { label: "车辆和人员信息已更新", updatedAt: start + 7 } : null
    }
  };
}

let policeVisible = false;
let mainVisible = false;
const previousMarkup = new WeakMap();
function replaceMarkup(node, html) {
  if (previousMarkup.get(node) === html) return;
  previousMarkup.set(node, html);
  node.innerHTML = html;
}

function renderAll(change = "all") {
  // Keep live messages in state for instant resume, without replaying the demo.
  if (state.demo && change !== "all" && change !== "demo") return;
  if (change === "all") applyThemeAndSize();

  const src = state.demo ? getDemoPayload() : {
    caption: state.caption,
    music: state.music,
    police: state.police,
    clock_s: state.clock_s
  };

  const s = state.settings;
  const cap = src.caption;
  const channels = (cap && Array.isArray(cap.channels) && cap.channels.length)
    ? cap.channels
    : (cap && (cap.original || cap.translation) ? [cap] : []);

  const song = s.music_enabled ? src.music : null;
  const hasMusic = !!(song && song.title);
  if (change === "all" || change === "music") $("police-zone").classList.toggle("with-music", hasMusic);
  if (change !== "music") policeVisible = renderPolice(s, src, channels, change);
  if (change === "all" || change === "music") renderMusic(song, hasMusic);
  if (change !== "police" && change !== "demo") mainVisible = renderCaption(s, channels, hasMusic);
  $("standby").classList.toggle("hidden", mainVisible || hasMusic || policeVisible);
  if (change === "all") renderStatus();
}

// The worker sends the newest utterance first. Keep its DOM identity across
// caption snapshots, including changes to language or the expiry timestamp.
const radioNodes = new Map();
const radioMotion = new WeakMap();
const departingLines = new Map();

// Take outgoing lines out of layout immediately so incoming speech never waits
// for a fade. Keep the last painted position even mid-slide or when detached.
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
    const { primary, secondary } = pickText(line.original, line.translation);
    return { key, role, primary, secondary };
  });
  const changed = rows.length !== list.children.length ||
    rows.some(({ key }, i) => list.children[i] !== radioNodes.get(key));
  const motion = animate && changed && list.animate;
  const bottom = (list.dataset.detached || $("police-zone").dataset.pos) === "bottomRight";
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

  // Read final positions as a batch before starting any new transforms.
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
      duration: 200, easing: "cubic-bezier(.22,.75,.24,1)"
    });
  }
}

// Collapse the panel's footprint, including the gap, without scaling its text.
// A new report can reverse an unfinished close and reuse the same panel.
const panelMotions = new WeakMap();
function showPolicePanel(panel, visible, animate, clear) {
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
  ], { duration: 190, easing: "ease-in-out", direction: visible ? "normal" : "reverse" });
  const motion = { animation, visible };
  panelMotions.set(panel, motion);
  animation.onfinish = () => {
    if (panelMotions.get(panel) !== motion) return;
    panelMotions.delete(panel);
    if (!motion.visible) hide();
  };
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

  if (change !== "police") moveRadioLines(policeList, policeLines, animate, change === "all");

  const pStatus = s.police_enabled && s.police_display_mode === 1 ? src.police : null;
  let hasPoliceCard = false;
  let hasMajorEvent = false;

  if (pStatus && Object.keys(pStatus).length > 0) {
    const nowS = src.clock_s || 0;
    const STATUS_IDLE_SEC = 30;
    const stopAt = (pStatus.search && pStatus.search.state === "standdown" && typeof pStatus.search.updatedAt === "number")
      ? pStatus.search.updatedAt : -1;
    // Mirror official PoliceChannelOverlay.qml latestStatusUpdate() across all confirmed fact fields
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
    const accentColor = "currentColor";
    const headIcon = wantedState === "inactive" ? SVG_ICONS.respondingDot(accentColor)
      : (wantedHeat || vState === "reported" || (wantedState === "reported" && !visual)) ? SVG_ICONS.reportedDoc(accentColor)
      : (vState === "visual" || vState === "regained") ? SVG_ICONS.visualEye(accentColor)
      : vState === "lost" ? SVG_ICONS.lostEye(accentColor)
      : SVG_ICONS.respondingDot(accentColor);

    // Mobility & Location rows (direct sight suppresses known-location history, preserves deploymentLocation)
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
      const mobText = mob.description || mob.model || mob.vehicleClass || (airborne ? "空中移动" : mob.mode === "foot" ? "徒步" : "未知车辆");
      const ink = factInk(mob.updatedAt, nowS, mob.colorKey);
      factRows.push(`<div class="pc-row"><span class="pc-k">${mobLabel}</span><span class="pc-glyph">${mobGlyph}</span><span class="pc-v" style="color:${ink}">${esc(mobText)}</span><span></span></div>`);
    }
    if (loc && loc.place) {
      const locTitle = loc.kind === "deployment" ? "部署点" : "最后位置";
      const ink = factInk(loc.updatedAt, nowS, null);
      const srcTag = sourceLabel(loc.source);
      factRows.push(`<div class="pc-row"><span class="pc-k">${locTitle}</span><span class="pc-glyph">${SVG_ICONS.pin}</span><span class="pc-v" style="color:${ink}">${esc(loc.place)}</span>${srcTag ? `<span class="pc-src-badge">${esc(srcTag)}</span>` : "<span></span>"}</div>`);
    }

    // Appearance + Clothing (aligned with cd5995ed: inputPeople, short names, dyeMarked highlight)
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
        return people.length > 1 ? "嫌疑人" : "";
      };
      const colsHtml = people.map((p) => {
        const title = subjectTitle(p);
        const dyeMarked = p.dyeMarked === true || String(p.marking || "").includes("染料");
        const titleStyle = dyeMarked ? ' style="color:#ff4fd8"' : "";
        const lines = [];
        const descText = String(p.description || p.marking || "").trim() || ((p.known === true || p.identityConfirmed === true) && !(p.rows || []).length ? "已知外貌" : "");
        if (descText) lines.push(`<div class="pc-garment" style="color:${factInk(p.updatedAt, nowS, null)}">${esc(descText)}</div>`);
        for (const g of (p.rows || [])) {
          const gText = g.type || g.description;
          const gInk = factInk(g.updatedAt, nowS, g.colorKey);
          lines.push(`<div class="pc-garment" style="color:${gInk}">${esc(gText)}</div>`);
        }
        return `<div class="pc-person">${title ? `<div class="pc-person-title"${titleStyle}>${esc(title)}</div>` : ""}${lines.join("")}</div>`;
      }).join("");
      appHtml = `<div class="pc-app-sec">
        <div class="pc-app-head">
          <span class="pc-app-title">外观特征</span>
          ${identityInHeader ? `<span class="pc-id-badge">警方已确认身份</span>` : ""}
          ${threat ? `<span class="pc-threat ${threat.certainty === "confirmed" ? "confirmed" : ""}">${esc(threat.label)}</span>` : ""}
        </div>
        ${colsHtml ? `<div class="pc-people">${colsHtml}</div>` : ""}
      </div>`;
    }

    // Deployments (whitelisted support units, 20s auto-retire, includes plans & notices)
    const depRanks = { on_scene: 0, incoming: 1, deploying: 1, pending: 2, reported: 3, unavailable: 4, outbound_order: 5, leaving: 5, withdrawn: 6 };
    const hasCoreFacts = !!(visual || search || wantedStyle || actionObj || mob || loc || people.length || threat);
    const rawDeps = [
      ...(Array.isArray(pStatus.deployments) ? pStatus.deployments : []),
      ...(Array.isArray(pStatus.deploymentPlans) ? pStatus.deploymentPlans.map((d) => ({ ...d, noticeOnly: true })) : []),
      ...(pStatus.deploymentNotice ? [{ ...pStatus.deploymentNotice, noticeOnly: true }] : [])
    ];
    const seenDepUnits = new Set();
    const activeDeps = rawDeps
      .filter((d) => {
        if (!visibleSupportUnit(d) || !d.stage || d.stage === "reported" || !factEligible(d)) return false;
        const age = factAgeSec(d.updatedAt, nowS);
        const keep = !hasCoreFacts || age < 0 || age <= 20 || (d.assetId && policeAudioIds.has(d.assetId));
        if (!keep) return false;
        const key = `${d.unit}:${d.noticeOnly ? "n" : "d"}`;
        if (seenDepUnits.has(key)) return false;
        seenDepUnits.add(key);
        return true;
      })
      .sort((a, b) => (depRanks[supportPhase(a.stage, a.unit, a.direction)] ?? 99) - (depRanks[supportPhase(b.stage, b.unit, b.direction)] ?? 99));

    const depsHtml = activeDeps.length
      ? `<div class="pc-deploys ${activeDeps.length === 1 ? "single" : ""}">${activeDeps.map((d) => {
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

    // Transient Major Event Banner (6.5s lifetime)
    const major = pStatus.majorEvent && pStatus.majorEvent.label ? pStatus.majorEvent : null;
    if (major) {
      const mAge = factAgeSec(major.updatedAt, nowS);
      if (mAge >= 0 && mAge <= 6.5) {
        hasMajorEvent = true;
        const pct = Math.max(0, Math.min(100, (1 - mAge / 6.5) * 100));
        if ($("pm-label").textContent !== major.label) {
          $("pm-label").textContent = major.label;
        }
        $("pm-bar").style.transform = "scaleX(" + pct / 100 + ")";
      }
    }

    if (hasCoreFacts || depsHtml) {
      hasPoliceCard = true;
      policeCard.dataset.wanted = wantedState;
      policeCard.classList.toggle("resting", !policeLines.length && !hasMajorEvent);
      replaceMarkup($("pc-icon"), headIcon);
      if ($("pc-headline").textContent !== headline) $("pc-headline").textContent = headline;
      if ($("pc-age").textContent !== headAge.text) $("pc-age").textContent = headAge.text;
      updatePoliceDetails(policeCard, `
        ${search && visual && !mergeSearch ? `<div class="pc-search-sub">${esc(searchLabel)}</div>` : ""}
        ${factRows.length ? `<div class="pc-facts">${factRows.join("")}</div>` : ""}
        ${appHtml}
        ${depsHtml}
      `.trim(), animate);
    }
  }
  const slide = animate && change !== "all";
  showPolicePanel(policeCard, hasPoliceCard, slide, () => {
    updatePoliceDetails(policeCard, "", false);
    $("pc-headline").textContent = "";
    $("pc-age").textContent = "";
  });
  showPolicePanel(policeMajor, hasMajorEvent, slide, () => { $("pm-label").textContent = ""; });

  return !!(policeLines.length || hasPoliceCard || hasMajorEvent);
}

function renderMusic(song, hasMusic) {
  const musicZone = $("music-zone");
  if (hasMusic) {
    musicZone.classList.add("visible");
    $("music-title").textContent = song.title;
    $("music-artist").textContent = song.artist || "";
    const cues = Array.isArray(song.cues) ? song.cues : [];
    const curIdx = typeof song.current_index === "number" ? song.current_index : -1;
    if (song.instrumental && !cues.length) {
      replaceMarkup($("lyrics-lines"), `<div class="lyric-item neighbor"><div class="lyric-primary">♪ 纯音乐，请欣赏</div></div>`);
    } else {
      replaceMarkup($("lyrics-lines"), cues.map((cue) => {
        const isCur = cue.index === curIdx;
        const posCls = isCur ? "current" : (curIdx >= 0 && cue.index < curIdx ? "neighbor past" : "neighbor next");
        const { primary, secondary } = pickText(cue.original, cue.translation);
        return `<div class="lyric-item ${posCls}">
          <div class="lyric-primary">${esc(primary)}</div>
          ${secondary ? `<div class="lyric-secondary">${esc(secondary)}</div>` : ""}
        </div>`;
      }).join(""));
    }
  } else {
    musicZone.classList.remove("visible");
  }

}

function renderCaption(s, channels, hasMusic) {
  // 3. Main Bottom Caption (Radio / Podcast > NPC; Radio/Music hides NPC per HUD contract)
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

  const capPri = $("caption-primary");
  const capSec = $("caption-secondary");
  if (mainItem) {
    const kind = mainItem.source_kind || mainItem.channel || "";
    const prefix = kind === "radio" ? "电台：" : kind === "podcast" ? "播客：" : kind === "npc" ? "路人：" : "";
    const { primary, secondary } = pickText(mainItem.original, mainItem.translation);
    replaceMarkup(capPri, prefix
      ? `<span class="caption-prefix ${esc(kind)}">${esc(prefix)}</span>${esc(primary)}`
      : esc(primary));
    if (capSec.textContent !== secondary) capSec.textContent = secondary;
  } else {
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

  $("btn-pause").textContent = state.paused ? "继续" : "暂停";
  $("btn-pause").classList.toggle("active", state.paused);
  $("btn-demo").classList.toggle("active", state.demo);
  $("btn-demo").textContent = state.demo ? "退出演示" : "演示";

  // Sync mobile companion header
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
  if ($("rng-cap-scale")) {
    const cs = Number(s.caption_scale || 100);
    $("rng-cap-scale").value = String(cs);
    $("cap-scale-val").textContent = `${cs}%`;
  }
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
  state.demo = enabled;
  if (enabled) {
    demoStartedAt = performance.now();
    // Align half-second cues to the click, not the socket heartbeat.
    const tick = () => {
      renderAll("demo");
      const elapsed = performance.now() - demoStartedAt;
      demoTimer = setTimeout(tick, Math.ceil(500 - elapsed % 500));
    };
    demoTimer = setTimeout(tick, 500);
  }
  renderAll();
}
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

async function callTvHud(action, silent) {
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
      body: JSON.stringify({ action, tv_ip: tvIp })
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
$("btn-tv-demo").onclick = () => callTvHud("demo", false);
$("btn-tv-reload").onclick = () => callTvHud("reload", false);
$("btn-tv-stop").onclick = () => callTvHud("stop", false);
$("btn-tv-kill").onclick = () => callTvHud("kill", false);
if ($("mc-tv-start")) $("mc-tv-start").onclick = () => callTvHud("start", false);
if ($("mc-tv-demo")) $("mc-tv-demo").onclick = () => callTvHud("demo", false);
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
if ($("rng-cap-scale")) {
  $("rng-cap-scale").oninput = (e) => {
    const v = Number(e.target.value);
    $("cap-scale-val").textContent = `${v}%`;
    document.body.style.setProperty("--caption-scale", String(v / 100));
  };
  $("rng-cap-scale").onchange = (e) => patchSettings({ caption_scale: Number(e.target.value) });
}
if ($("btn-cap-scale-reset")) $("btn-cap-scale-reset").onclick = () => patchSettings({ caption_scale: 100 });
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

document.querySelectorAll(".seg[data-seg]").forEach((seg) => {
  const key = seg.dataset.seg;
  seg.querySelectorAll("button").forEach((btn) => {
    btn.onclick = () => {
      const raw = btn.dataset.val;
      const val = (key === "size_preset" || key === "police_display_mode") ? Number(raw) : raw;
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
    // A lost Wi-Fi link can leave a TCP connection half-open for a long time.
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
setDemo(urlParams.get("demo") === "1");
connectWs();
