# 升级需求与验收清单（对标 Veyra-LocalizationPlus v2.2.6.1 + 字幕 v1.3.0）

- **上游源码基准**：`https://github.com/liusihang/Veyra-LocalizationPlus` 固定提交 `816897cd`（Release `v2.2.6.1`，GPL-3.0-only）
- **字幕语言包基准**：`https://github.com/liusihang/GTAVI-LocalizationPlus-Translations` Release `v1.3.0`
- **兼容性边界**：**不做旧库兼容**（移除旧清单自动生成与单库 `Radio_library_CHS.sqlite` 回退），用户手动下载并准备 v2.2.6.1 新版识别资源与 v1.3.0 独立语言包；**不提供在线安装/更新入口**，缺库或未解包时提供明确的中文诊断提示与手动安装指引。
- **保留能力（不可破坏）**：Android TV 无线 HDMI UDP 取音（`hdmi.py`）、免 ADB / ADB 电视悬浮窗遥控（`tv_hud.py`、`android-hud/`）、手机伴侣遥控面板（`#mobile-companion`）、三档识别策略（`precision` / `balanced` / `fast`）、实时诊断与音频延迟试听校准。

---

## 一、手动下载与目录安装说明

### 1. 下载清单
1. **识别库 + 运行时 + 新版原生 DLL + 字体（Veyra-LocalizationPlus `v2.2.6.1`）**
   - 页面：`https://github.com/liusihang/Veyra-LocalizationPlus/releases/tag/v2.2.6.1`
   - 推荐下载 NVIDIA 全功能版 3 分卷（4.67 GiB，较 AMD 版体积更小；两者 `GameSub/` 识别与字体一致）：
     - `Veyra-LocalizationPlus-2.2.6.1-NVIDIA-Full-Windows-x64.zip.001`
     - `Veyra-LocalizationPlus-2.2.6.1-NVIDIA-Full-Windows-x64.zip.002`
     - `Veyra-LocalizationPlus-2.2.6.1-NVIDIA-Full-Windows-x64.zip.003`
   - 首次展开（建议预留 ≥ 20 GB 空间）：同一版本三卷放在一起，用 7-Zip 打开 `.zip.001`，先解压到新目录。停止当前字幕服务，将项目原有 `GameSub/` 改名备份，再把新版完整 `GameSub/` 移到项目根目录。不要混合覆盖。本版 NVIDIA Full 已包含 resources.json 和展开的索引，直接启动 run.py 即可。仅当包内存在 prepare-needed.txt 时，启动器才会检查首次解包状态并按需准备资源。

2. **v1.3.0 独立字幕语言包（GTAVI-LocalizationPlus-Translations `v1.3.0`）**
   - 页面：`https://github.com/liusihang/GTAVI-LocalizationPlus-Translations/releases/tag/v1.3.0`
   - 按需下载并解压到 `GameSub/languages/`（保留包内的语种目录）：
     - 简体中文：`pack.zh-Hans.zip`（含 radio / music / npc / police_unified 共 1,264,310 条，含 v1.3.0 校订歌词与剧情歌曲）
     - 繁體中文：`pack.zh-Hant.zip`（已完整覆盖全部四库含 NPC 与警频）
     - 可选社区包：`pack.ko.zip`、`pack.ru.zip`

### 2. 目标目录结构
```text
GameSub/
├── resources.json                  # v2.2.6.1 展开后的清单（保留包内原件）
├── runtime/                        # v2.2.6.1 嵌入式 Python 3.12 运行时
├── app/gamesub/
│   ├── gamesub_compat.dll          # v2.2.6.1 新版原生加速（含 prune_sparse/gs_packed_probe/gs_time_median21）
│   └── gs_stream_native.dll
├── radio/   (tracks.sqlite, engine.json, postings.*)
├── music/   (tracks.sqlite, engine.json, postings.*, mission-lyrics.json)
├── npc/     (fingerprints.sqlite, conversations.json, engine.json, npc.postings.*)
├── police/  (unified.tracks.sqlite, unified.postings.*, unified.track-postings.*,
│             unified.dct.templates.*, unified.spectral.templates.*,
│             unified.engine.json, police-metadata.sqlite, [可选 reset-audio.sqlite])
├── languages/
│   ├── zh-Hans/ (radio.sqlite, music.sqlite, npc.sqlite, police_unified.sqlite)
│   └── zh-Hant/ (radio.sqlite, music.sqlite, npc.sqlite, police_unified.sqlite)
└── ui/fonts/                       # v2.2.6.1 字体（思源黑体、Roboto Condensed 及 5 个电影式歌词字体）
```

---

## 二、核心实施需求（P0 / P1）

### P0：后端识别引擎、性能、Native 降级与警情过期
1. **引擎全量同步（`src/gamesub/` 对标 `816897cd`）**
   - 双路警频及多库提速：统一警频同时隔离 `fast` + `rescue` 子进程并分批交付残差（`propose_batches`/`_RESIDUAL`）、残差时变增益减法（`_subtract`）、序贯 V2 交替双说话人验证与 750ms 检索延迟宽限、共享 `media_hint` 频谱抑制补搜 NPC、`overlap` STFT 缓存、`confirm_media` 250ms 提前复核。
   - **Native 可选降级**：新版 `gamesub_compat.dll` 启用 `gs_packed_probe` 与 `gs_time_median21`；若当前 DLL 缺少新导出或不可用，自动回退至 SciPy `median_filter` 与 Python `_votes`，不崩溃并在诊断接口上报状态。
   - **独立语言包 & 去旧库兼容**：通过 `--resources GameSub/resources.json --language <locale> --language-root GameSub` 加载 `GameSub/languages/<locale>/<rid>.sqlite`；移除单库回退与旧平铺清单自动写入；未解包/缺清单/缺语言包时输出清晰中文指引。
2. **三档识别策略适配（`src/gta6_loc/recognition.py`）**
   - `HudStream` 同步向上取整 `focus_interval`（44.1 kHz 对齐）。
   - `AdaptiveChannel` 不覆盖上游 `focus_pending` / `media_check`，且 `mission_waiting` 时不抢占 125ms 剧情歌曲聚焦扫描。
   - `MediaEngine` 正确透传 `confirm_media()`，不误回滚 `last_step` 且不与上游 250ms `media_due` 双重扫描。
3. **警情过期（后端 + 桥接）**
   - 音频播放时钟连续 120s 无有效活动更新时清空整轮警情并下发 `police_reset`（`idle_timeout`）；位置 120s、载具 180s、外貌与衣物 300s 分项过期；迟到旧播报不复活已过期线索；`lastReport`/纯字幕不续期。
   - `worker.py` 注入 `GAMESUB_MISSION_SESSION` 会话路径，使切语种或 worker 重启保留已触发的剧情曲目 cue，主进程重置/退出时清除。

### P1：Web HUD 显示升级（复刻 `qml/Veyra/overlay` 核心体验）
4. **剧情歌曲同步电影式歌词（`#mission-lyric-zone`）**
   - `music.lyrics_source === "mission"` 时自动接管并隐藏普通电台歌词栏。
   - 完整实现 17 首剧情曲目样式（`01`–`17`，含 `8d3d71c4 -> 04` 及 `01a -> 01` 变体映射）、5 个专用 `@font-face`、第 03 首中文竖排（逐字换行）、`cond` 英文大写、官方字幕带（74.8%–86%）与警情/主字幕碰撞避让、150ms 空白淡入。
5. **电台歌词布局与间奏保持**
   - 间奏保持：`current_index === -1` 且 `cues.length >= 2` 时将下一句（`cues[1]`）居中暗显；前奏/尾奏单句（`edgeCue`）暗显；不高亮、不提前启动续读。
   - 4 位置布局（`right`/`left`/`top`/`bottom`）+ 独立歌词字号（`music_scale` 50%～200%）+ 4 条均衡器 + 柔边遮罩 + 长句续读；底部横排与电台插播重叠时暂隐并在插播结束后恢复。
6. **警情卡片/支援提示槽与播报动效**
   - 新增支援/路障 2s 先行提示槽 + 300ms 同步交接至主卡支援区，支持同一 `assetId` 字幕尾随 5s 延长及字幕去重；保留 `majorEvent` 重点提示。
   - 警星 6 态顶部徽标（接到报案/响应/追捕/失去目视交替/区域警戒实空心/未激活）、`unitId` 稳定合并、繁中/多语 `factText` 映射、未知归属统一标题“嫌疑人”、局部事实更新 150ms 上浮 + 900ms 高光、点→线→面展开/收起、独立警频字号（`police_radio_scale` 50%～200%）及 4 位置（含 `aboveMinimap`/`belowWanted`）。
7. **NPC 双语与分频道独立语言模式**
   - 新增分频道语言设置（`radio_display_mode` / `npc_display_mode` / `music_display_mode` / `police_language_mode`，支持 `inherit` / `bilingual` / `zh` / `source`）。
   - NPC 样式对齐：白字 `#FAFAFA` + 淡黄前缀 `#F7E6A5` + 纯净描边（无柔影）+ 中文字重 500 + 80% 英文辅助行 `#E5E5E5`。
8. **诊断与只读语言包检测**
   - `/api/languages` 与 `/api/diagnostics` 展示已安装语言包、四库修订号、Native 加速状态（`gs_packed_probe`/`gs_time_median21` 是否激活或降级）及缺失资源手动安装提示。

---

## 三、验收清单

- [ ] **上游同步完整性**：`src/gamesub/` 与 `Veyra-LocalizationPlus@816897cd` 对齐，保留 GPL-3.0 声明与来源说明，无旧单库/平铺回退，无在线下载/安装接口。
- [ ] **Native 降级**：在模拟旧 DLL（缺 `gs_packed_probe`/`gs_time_median21`）与无 DLL 环境下均可安全降级且单测通过。
- [ ] **警情过期**：单测验证 120s 静音整轮清空、120/180/300s 分项过期、迟到旧播报不复活、`unitId` 合并与 `*En` 输出。
- [ ] **3 档兼容**：`precision`/`balanced`/`fast` 与 `mission_waiting`、`focus_pending`、`confirm_media` 协作无冲突。
- [ ] **剧情歌词与合成回放**：离线合成回放验证 `MissionLyrics` 触发、输出 `lyrics_source="mission"`；前端测试验证 17 曲样式、第 03 首竖排、官方字幕带/警情卡避让。
- [ ] **电台/警情/NPC 前端**：Node 测试覆盖间奏居中暗显、4 位置与底栏插播暂隐、支援 2s→300ms 交接与警星徽标、分频道语言、NPC 样式、诊断面板 Native 状态。
- [ ] **保留项零回归**：`tests/test_hdmi.py`、`tests/test_runtime.py`、`tests/test_recognition.py`、`tests/hud.test.js` 全绿；`hdmi.py`、`tv_hud.py`、`android-hud/`、`GameSub/`、`user_settings.json` 未被改动。
