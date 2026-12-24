# 离线资源安装指南与上游版本对齐说明（v2.2.6.1 + 语言包 v1.3.0）

本文档分为两部分：
- **[第一部分：离线识别库与语言包安装指南](#一离线识别库与语言包安装指南面向用户)**（普通用户按步骤照做即可）
- **[第二部分：上游版本对齐细节与回归验证](#二上游版本对齐细节与回归验证面向开发者)**（供开发者查阅已同步特性与验收命令）

### 上游基准版本

| 项目 | 基准版本 | 协议 / 说明 |
| :--- | :--- | :--- |
| **识别引擎与资源库** | [Veyra-LocalizationPlus `v2.2.6.1`](https://github.com/liusihang/Veyra-LocalizationPlus/releases/tag/v2.2.6.1)（提交 `816897cd`） | GPL-3.0-only，提供 GameSub 引擎、原生加速 DLL、指纹库与字体 |
| **独立字幕语言包** | [GTAVI-LocalizationPlus-Translations `v1.3.0`](https://github.com/liusihang/GTAVI-LocalizationPlus-Translations/releases/tag/v1.3.0) | 提供分语种独立字幕库（`zh-Hans`、`zh-Hant`、`ko`、`ru` 等） |

> **兼容性边界**：本版本**不做旧库兼容**（已移除旧单库 `Radio_library_CHS.sqlite` 回退与旧平铺清单自动生成），且**不内置在线下载 / 自动更新功能**。请按下方步骤手动放置离线资源；资源缺失或版本不匹配时，控制台与网页「实时诊断」会给出明确的中文排查提示。

---

## 一、离线识别库与语言包安装指南（面向用户）

### 步骤 1：下载所需离线包

#### 1. 识别库 + 嵌入式运行时 + 原生加速 DLL + 字体（必装）
前往 [Veyra-LocalizationPlus `v2.2.6.1` Release](https://github.com/liusihang/Veyra-LocalizationPlus/releases/tag/v2.2.6.1)，下载 **NVIDIA Full 版**的 3 个分卷（合计约 `4.67 GiB`，体积小于 AMD 版；两者的 `GameSub/` 识别库、DLL 与字体完全一致）：
- `Veyra-LocalizationPlus-2.2.6.1-NVIDIA-Full-Windows-x64.zip.001`
- `Veyra-LocalizationPlus-2.2.6.1-NVIDIA-Full-Windows-x64.zip.002`
- `Veyra-LocalizationPlus-2.2.6.1-NVIDIA-Full-Windows-x64.zip.003`

#### 2. 独立字幕语言包（至少安装 1 个）
前往 [GTAVI-LocalizationPlus-Translations `v1.3.0` Release](https://github.com/liusihang/GTAVI-LocalizationPlus-Translations/releases/tag/v1.3.0)，按需下载：
- **简体中文（推荐）**：`pack.zh-Hans.zip`（覆盖 `radio` / `music` / `npc` / `police_unified` 共 `1,264,310` 条，含 v1.3.0 校订歌词与剧情歌曲）
- **繁體中文**：`pack.zh-Hant.zip`（已完整覆盖全部四库，含 NPC 与警频）
- **其他可选社区包**：`pack.ko.zip`、`pack.ru.zip`

---

### 步骤 2：解压识别库并放置到项目根目录

1. **预留磁盘空间**：首次展开建议预留 **≥ 20 GB** 可用空间。
2. **解压分卷**：将上述 3 个 `.zip.001`–`.zip.003` 放在同一目录，使用 **7-Zip** 打开 `.zip.001` 并解压到一个临时目录，从中找到 `GameSub/` 文件夹。
3. **干净替换（升级用户必读）**：
   - 先停止正在运行的字幕服务；
   - 若项目根目录已有旧版 `GameSub/`，请将其**改名备份**（例如 `GameSub.bak`），**不要新旧目录直接混合覆盖**；
   - 将新版完整的 `GameSub/` 移动到项目根目录。
4. **首次资源准备说明**：
   - 官方 `v2.2.6.1` NVIDIA Full 版已内置 `resources.json` 与展开后的索引，移入后直接运行 `run.py` 即可；
   - 仅当所下包内存在 `GameSub/prepare-needed.txt` 时，`run.py` 启动时会自动调用随包 `prepare_resources` 解压还原索引（仅首次需要）。
   - 升级识别库与语言包**无需重装**电视端 `1.2.0` APK。

---

### 步骤 3：解压字幕语言包到 `GameSub/languages/`

将下载的 `pack.<语种>.zip` 解压至 `GameSub/languages/`，确保保留包内原有的语种目录层级。

- ✅ **正确路径示例**：`GameSub/languages/zh-Hans/radio.sqlite`
- ❌ **常见错误（多套一层目录）**：`GameSub/languages/pack.zh-Hans/zh-Hans/radio.sqlite` 或直接散落在 `GameSub/languages/radio.sqlite`

---

### 步骤 4：目录结构自检

放置完成后，整个项目根目录的结构应如下（请重点确认 **`GameSub/` 与 `run.py` 同级**；不同发行包的四库目录可能位于 `GameSub/recognition/` 或直接位于 `GameSub/` 下，**务必保留包内原版 `resources.json` 及其相对目录结构，不要手动挪动内部子目录**）：

```text
gta6Localization/                       # 项目根目录
├── run.py                              # 服务启动入口
├── pyproject.toml                      # Python 依赖声明
├── src/                                # Web HUD 与 GameSub 识别引擎源码
├── config/                             # 配置模板
├── android-hud/                        # Android TV 悬浮窗客户端源码
├── scripts/                            # 辅助脚本（上游同步 / ADB 遥控）
├── docs/                               # 本文档所在目录
├── tests/                              # 自动化测试
└── GameSub/                            # ◀ 手动放置的离线资源包（与 run.py 同级）
    ├── resources.json                  # v2.2.6.1 识别资源清单（保留包内原件）
    ├── runtime/                        # 嵌入式 Python 3.12 运行时（含 python.exe）
    ├── app/gamesub/
    │   ├── gamesub_compat.dll          # v2.2.6.1 原生加速库（含 gs_packed_probe / gs_time_median21）
    │   └── gs_stream_native.dll
    ├── [recognition/]                  # 视具体包结构，以 resources.json 中路径为准
    │   ├── radio/                      # tracks.sqlite, engine.json, postings.*
    │   ├── music/                      # tracks.sqlite, engine.json, postings.*, mission-lyrics.json
    │   ├── npc/                        # fingerprints.sqlite, conversations.json, engine.json, npc.postings.*
    │   └── police/                     # unified.tracks.sqlite, unified.postings.*, unified.track-postings.*,
    │                                   # unified.dct.templates.*, unified.spectral.templates.*,
    │                                   # unified.engine.json, police-metadata.sqlite, [可选 reset-audio.sqlite]
    ├── languages/                      # ◀ 手动解压的 v1.3.0 独立字幕语言包
    │   ├── zh-Hans/                    # radio.sqlite, music.sqlite, npc.sqlite, police_unified.sqlite
    │   └── zh-Hant/                    # （按需安装）
    └── ui/fonts/                       # 思源黑体、Roboto Condensed 及 5 款电影式剧情歌词字体
```

---

### 步骤 5：常见安装报错与诊断提示对照

启动服务后，可在网页 **设置 → 音频输入源 → 实时诊断** 查看当前资源与原生库状态：

| 报错或诊断提示 | 原因与解决方法 |
| :--- | :--- |
| `缺少 GameSub/resources.json` | 未将 `v2.2.6.1` 的 `GameSub/` 完整放入项目根目录，或解压时多套了一层目录（例如变成了 `GameSub/GameSub/resources.json`）。 |
| `检测到未解包的 v2.2.6.1 压缩资源` | 包内含 `prepare-needed.txt` 且尚未解包。重新运行 `run.py` 自动解包，或手动执行 `GameSub\runtime\python.exe -m gamesub.prepare_resources GameSub`。 |
| `未检测到语言包目录 GameSub/languages/<locale>/` | 尚未安装对应语种的 `v1.3.0` 语言包，或解压后多套了一层目录。核对 `GameSub/languages/zh-Hans/radio.sqlite` 是否存在。 |
| `未找到剧情歌曲识别库 ...mission-lyrics.json` | 缺少剧情歌曲配置文件，普通电台与对话仍可工作，但剧情电影式歌词暂不可用；请确认下载的是完整的 `v2.2.6.1` 资源包。 |
| `旧版 gamesub_compat.dll` 或 `未检测到 gamesub_compat.dll` | 程序已**自动降级**为 Python / SciPy 路径保证可用，但 CPU 占用会偏高。将新版 `v2.2.6.1` 的 `GameSub/app/gamesub/` 完整替换后重启即可启用完整原生加速。 |

---

## 二、上游版本对齐细节与回归验证（面向开发者）

本节记录本项目相对 `Veyra-LocalizationPlus@816897cd` 与 `GTAVI-LocalizationPlus-Translations@v1.3.0` 的已落地对齐项及验证方式。

### 1. 后端识别引擎与桥接（已落地）

- **引擎源码同步（`src/gamesub/`）**
  - 双路警频隔离 `fast` + `rescue` 子进程并分批交付残差（`propose_batches` / `_RESIDUAL`）、时变增益残差减法（`_subtract`）、序贯 V2 交替双说话人验证与 750 ms 检索延迟宽限。
  - 共享 `media_hint` 频谱抑制补搜 NPC、`overlap` STFT 缓存、`confirm_media` 250 ms 提前复核。
- **Native 加速与可选降级（`src/gamesub/native_compat.py`、`src/gta6_loc/worker.py`）**
  - 优先调用新版 `gamesub_compat.dll` 导出的 `gs_packed_probe`、`gs_time_median21`、`gs_npc_open_index`；若环境缺少新导出或无 DLL，自动安全降级至 SciPy `median_filter` 与 Python `_votes`，并通过 `/api/diagnostics` 上报实际状态。
- **独立语言包加载（`src/gta6_loc/worker.py`）**
  - 通过 `--resources GameSub/resources.json --language <locale> --language-root GameSub` 加载 `GameSub/languages/<locale>/<rid>.sqlite`；只读扫描已安装语种并暴露给 `/api/languages` 与 `/api/diagnostics`。
- **三档识别策略协作（`src/gta6_loc/recognition.py`）**
  - `HudStream` 同步向上取整 `focus_interval`（44.1 kHz 帧对齐）。
  - `AdaptiveChannel` 不覆盖上游 `focus_pending` / `media_check`，且 `mission_waiting` 期间不抢占 125 ms 剧情歌曲聚焦扫描。
  - `MediaEngine` 正确透传 `confirm_media()`，避免误回滚 `last_step` 或与上游 250 ms `media_due` 重复扫描。
- **警情过期与剧情会话持久化（`src/gamesub/police_metadata.py`、`src/gta6_loc/worker.py`）**
  - 音频播放时钟连续 `120 s` 无有效活动更新时清空整轮警情并下发 `police_reset`（`idle_timeout`）；位置 `120 s`、载具 `180 s`、外貌与衣物 `300 s` 分项过期；迟到旧播报不复活已过期线索，`lastReport` / 纯字幕不续期。
  - `worker.py` 注入 `GAMESUB_MISSION_SESSION` 会话路径，切换语种或 worker 重启时保留已触发的剧情曲目进度，主进程重置或退出时清理。

### 2. Web HUD 显示与交互对齐（已落地）

复刻上游 `qml/Veyra/overlay` 核心体验（位于 `src/gta6_loc/static/`）：

- **剧情歌曲电影式歌词（`#mission-lyric-zone`）**：`music.lyrics_source === "mission"` 时自动接管并隐藏普通电台歌词栏；覆盖全部 17 首曲目样式（`01`–`17`，含 `8d3d71c4 -> 04` 及 `01a -> 01` 变体映射）、5 款专用 `@font-face`、第 03 首中文竖排、英文大写样式、官方字幕带（`74.8%–86%`）与警情/主字幕避让、150 ms 淡入。
- **电台歌词与间奏保持**：`current_index === -1` 且 `cues.length >= 2` 时将下一句（`cues[1]`）居中暗显；支持前奏/尾奏单句（`edgeCue`）暗显；4 位置布局（`right`/`left`/`top`/`bottom`）、独立字号（`music_scale` 50%–200%）、4 条均衡器与柔边遮罩、底部横排遇电台插播自动暂隐与恢复。
- **警情卡片、支援先行槽与播报动效**：支援/路障 2 秒先行提示槽 + 300 ms 同步交接至主卡支援区（支持同 `assetId` 尾随 5 秒延长与去重）；6 态顶部警星徽标、`unitId` 稳定合并、繁中/多语 `factText` 映射、未知归属统一显示「嫌疑人」、局部事实更新动效、独立警频字号（`police_radio_scale` 50%–200%）及 5 种播报条位置（含 `aboveMinimap` / `belowWanted`）。
- **分频道语言与 NPC 双语样式**：新增 `radio_display_mode` / `npc_display_mode` / `music_display_mode` / `police_language_mode`（`inherit` / `bilingual` / `zh` / `source`）；NPC 对齐白字 `#FAFAFA` + 淡黄前缀 `#F7E6A5` + 纯净描边 + 中文字重 500 + 80% 英文辅助行 `#E5E5E5`。

### 3. 保留的本项目独有能力（零回归基线）

升级对齐全程保持以下扩展能力完全兼容、不受破坏：
- Android TV 无线 HDMI UDP 取音（`src/gta6_loc/hdmi.py`、`android-hud/`）
- 免 ADB 局域网 HTTP + 无线 ADB 电视悬浮窗遥控（`src/gta6_loc/tv_hud.py`）
- 手机竖屏伴侣遥控面板（`#mobile-companion`）
- 三档识别策略（`precision` / `balanced` / `fast`）、实时诊断面板与本地试听校准

### 4. 自动化回归验证命令

同步上游或修改核心代码后，在项目根目录执行以下全套验证：

```powershell
# 1. 上游 v2.2.6.1 专项回归（警情过期、Native 降级、语言包、3 档协作、剧情歌词）
.\.venv\Scripts\python.exe -B -m unittest tests.test_upstream_2261 -v

# 2. 全量 Python 单元测试（含 HDMI、识别策略、运行时、上游回归）
.\.venv\Scripts\python.exe -B -m unittest discover -s tests -v

# 3. 前端 Web HUD 渲染与交互回归（17 曲样式、竖排、避让、间奏、警情交接、分频道语言、诊断面板）
node tests/hud.test.js

# 4. 合成音频端到端冒烟测试（常规三档链路 + HDMI UDP 链路）
.\.venv\Scripts\python.exe -B tests/replay_smoke.py
.\.venv\Scripts\python.exe -B tests/replay_smoke.py --hdmi
```
