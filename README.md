# GTA 6 离线字幕 HUD (`gta6Localization`)

**不改游戏、不挑硬件、不损原生画质**——为 GTA 6 补全官方缺失的 **电台、路人 NPC、歌曲歌词与警情 HUD** 中文 / 双语字幕。

基于 [Veyra-LocalizationPlus](https://github.com/liusihang/Veyra-LocalizationPlus) 的离线声学指纹引擎打造，将字幕渲染与重型视频播放器彻底解耦：**PS5 / 主机可继续 HDMI 直连电视享受满血画质**，只需一台普通 Windows 电脑（无需独立显卡，甚至无需采集卡）监听音频，即可毫秒级匹配离线字幕，并实时投送到 **电视透明悬浮窗、手机 / 平板、电脑副屏或 OBS 直播画面**。

| 核心特性 | 说明 |
| :--- | :--- |
| **零显卡 · 纯离线** | 采用本地声学指纹匹配（非语音转写 / 大模型机翻），**GPU 0%** 占用，断网可用 |
| **原生画质 · 零侵入** | 仅监听音频信号，不读取或注入游戏内存；PS5 直连电视保留完整 4K / HDR / 120Hz 与零中转延迟 |
| **四类频道深度适配** | 电台播客、路人 NPC（精准 / 补全双模式）、电台与 17 首电影式剧情歌词、警频播报与动态警方情报卡 |
| **多端联动 · 灵活遥控** | 副屏、手机竖屏伴侣、OBS 透明源、Android TV 悬浮窗实时同步，支持免 ADB 局域网遥控 |
| **主机免采集卡闭环** | 配套 Android TV 客户端（v1.2.0+）支持局域网无线抓取电视 HDMI 音频，识别后直接叠回游戏主画面 |

> **快速导航**：[两种接入方案](#两种接入方案与前置准备) · [特别鸣谢与版本对齐](#特别鸣谢与上游版本对齐) · [核心功能介绍](#核心功能介绍) · [快速开始](#快速开始) · [主机与电视悬浮窗指南](#主机与电视悬浮窗指南) · [调优与实时诊断](#调优与实时诊断) · [常见问题](#常见问题) · [离线评测与开发维护](#离线评测与开发维护)

---

## 两种接入方案与前置准备

无论采用哪种方式，**Windows 电脑始终是唯一的离线识别大脑**，区别仅在于「游戏声音怎么送到电脑」以及「字幕显示在哪块屏幕上」：

```text
【方案一：PC 端直接抓音】
PS5 / 主机 ──(采集卡 / 音频线 / 串流)──▶ PC（WASAPI 抓音 + 识别）──▶ 副屏 / 手机 / iPad / OBS / 电视悬浮窗

【方案二：电视 APK 无线取音 + 叠字幕】
PS5 ──(HDMI直连)──▶ Android TV (APK 1.2.0+) ──(局域网 UDP 推音)──▶ PC（识别）
                         ▲                                             │
                         └──────────(局域网 WebSocket 推回字幕)─────────┘
                            直接以透明悬浮窗叠在 PS5 画面上（手机/电脑可同步遥控）
```

| 维度 | 方案一：PC 直接抓音 | 方案二：电视 APK 无线取音 + 叠字幕 |
| :--- | :--- | :--- |
| **适用场景** | 桌面显示器游玩（含显示器 3.5 mm 耳机口直连电脑）、已有采集卡 / 音频分离器、使用 Chiaki 等串流软件、OBS 直播叠加，或电视不支持 HDMI 取音权限 | 客厅 PS5 / 主机 HDMI 直连安卓电视、不想添置采集卡与布线、希望字幕直接叠在电视主画面上 |
| **前置硬件与环境** | ① **Windows 10/11 电脑**（运行识别服务）<br>② **音频引入方式**（任选其一）：<br>　- 显示器 3.5 mm 耳机口通过 **公对公 3.5 mm 音频线** 直连电脑主板蓝色 **Line-In 线性输入口**（或 USB 声卡输入，低成本方案）<br>　- 采集卡 / HDMI 音频分离器 / Chiaki 串流（PC 本机游玩则直接抓系统回环，无需额外硬件）<br>③ **显示终端**：副屏、手机、平板、OBS，或电视悬浮窗（此时 APK 仅做显示） | ① **Windows 10/11 电脑**（与电视处于同一局域网）<br>② **受支持的 Android TV / 智能显示器**（须同时支持系统悬浮窗 + 第三方应用读取 HDMI 音频）<br>③ 在电视安装最新客户端（[直接下载 `gta6-hud-overlay.apk`](https://github.com/hu19940121/gta6Localization/releases/latest/download/gta6-hud-overlay.apk) 或前往 [Releases](https://github.com/hu19940121/gta6Localization/releases)） |
| **核心优势** | 稳定、不挑电视型号；采集卡 / 系统回环可保留原生 5.1 / 7.1 多声道，识别与立体声过滤效果最好 | 零采集卡、零额外布线，PS5 直连电视即可在主画面直接叠字幕，体验最接近原生 |
| **主要限制** | PS5 直连电视或显示器时，需通过 3.5 mm 音频线、采集卡或串流把声音引给电脑 | 强依赖电视系统权限（已在 TCL 55T7K Android 11 实测通过）；仅 2.0 立体声，且电视不能静音 |

> 两种方案共用同一套 PC 端程序与离线资源包，随时可在网页 **设置 → 音频输入源** 一键切换。

---

## 特别鸣谢与上游版本对齐

### 特别鸣谢

本项目的核心离线声学指纹识别引擎、指纹数据库、字体资源及多语种字幕数据，均深度受益于以下开源项目及其作者与社区翻译贡献者的无私工作，在此致以最诚挚的感谢：

- **[Veyra-LocalizationPlus](https://github.com/liusihang/Veyra-LocalizationPlus)**（GPL-3.0）：提供核心 **GameSub** 离线声学指纹识别引擎、原生 C/C++ 加速库、四类离线指纹库与电影式歌词字体。
- **[GTAVI-LocalizationPlus-Translations](https://github.com/liusihang/GTAVI-LocalizationPlus-Translations)**：提供高质量、持续校订的独立多语种字幕语言包（简体中文、繁體中文及社区多语种包）。

本项目遵循与上游一致的 **GNU GPL-3.0** 开源协议（详见 [LICENSE](LICENSE)），并保留上游源码的版权与许可声明。

### 版本对齐状态总览

| 组件 | 本项目基准 | 上游对应版本 | 对齐状态 |
| :--- | :--- | :--- | :--- |
| **本项目 Web HUD** | `v0.4.0` | — | 本仓库独立维护 |
| **Android TV 客户端** | `v1.2.0` (`com.gta6loc.hud`) | — | 本仓库独立维护 |
| **核心识别引擎 (`src/gamesub/`)** | 完整同步 | [Veyra-LocalizationPlus `v2.2.6.1`](https://github.com/liusihang/Veyra-LocalizationPlus/releases/tag/v2.2.6.1)（固定提交 `816897cd`） | **已完整对齐** |
| **字幕语言包结构 (`GameSub/languages/`)** | 独立多语种包 | [GTAVI-LocalizationPlus-Translations `v1.4.0`](https://github.com/liusihang/GTAVI-LocalizationPlus-Translations/releases/tag/v1.4.0) | **已完整对齐** |

### 对齐细节与本项目差异说明

更细粒度的升级验收清单可查阅 [docs/upstream-2.2.6.1.md](docs/upstream-2.2.6.1.md)。

> 识别库继续使用 v2.2.6.1 完整包。Web HUD 已移植 [v2.2.6.2 补丁](https://github.com/liusihang/Veyra-LocalizationPlus/releases/tag/v2.2.6.2) 的剧情歌词右对齐、对白避让和音频确认超时保护，无需安装桌面版补丁。

#### 1. 已与上游 `v2.2.6.1` + `v1.4.0` 完整对齐的能力
- **识别引擎与性能**：同步双路警频（`fast` + `rescue` 独立子进程）与残差分批交付、时变增益残差减法、序贯 V2 交替双说话人验证与 750 ms 宽限、共享 `media_hint` 频谱抑制补搜 NPC、`overlap` STFT 缓存、`confirm_media` 250 ms 提前复核。
- **原生加速与安全降级**：完整支持新版 `gamesub_compat.dll`（`gs_packed_probe` / `gs_time_median21` / `gs_npc_open_index`）与 `gs_stream_native.dll`；若环境缺少新导出或无 DLL，**自动降级**至 SciPy / Python 路径运行不崩溃，并在诊断面板明确展示状态。
- **警情状态与分项过期**：音频播放时钟连续 120 秒无有效警情更新自动清空整轮追捕；位置（120 秒）、载具（180 秒）、外貌与衣物（300 秒）独立过期，迟到旧播报不复活已过期线索；支持 `unitId` 稳定合并与双语字段。
- **剧情歌曲与 HUD 体验对齐**：完整复刻 `qml/Veyra/overlay` 核心体验——17 首剧情曲目专属电影式歌词排版（含 5 个专用字体、第 03 首中文竖排、官方字幕带与警情卡避让、切语种/重启保留已触发曲目进度）；电台歌词间奏居中暗显与 4 位置布局；警情支援/路障 2 秒先行提示槽与 300 ms 交接、6 态警星徽标；分频道独立语言模式与 NPC 双语样式。

#### 2. 本项目独有的扩展能力
- **全平台 Web HUD + 手机伴侣模式**：无需在游戏主机上安装桌面端，浏览器即开即用，横屏自动呈现游戏安全区布局，竖屏自动切换为便于阅读与遥控的伴侣界面。
- **Android TV 透明叠加 + 无线 HDMI 取音**：通过局域网 UDP 接收电视 HDMI 音频（无需采集卡），并把透明 HUD 直接叠在 PS5 画面之上；日常控制支持免 ADB 局域网 HTTP 直连（18766 端口）。
- **三档识别策略（`precision` / `balanced` / `fast`）**：在遵循上游引擎规则的基础上，提供可选的高频加扫、同窗双段复核与多声道前置声道补查策略。
- **实时诊断与离线回放评测**：内置 Web 实时诊断面板、音频试听校准工具，以及面向真实多声道 WAV 录音的量化延迟/误报评测套件（`gta6_loc.replay`）。

#### 3. 刻意保持的边界与不兼容项
- **不做旧库兼容**：已移除早期单库（如 `Radio_library_CHS.sqlite`）及旧平铺清单自动生成回退，请统一使用 `v2.2.6.1` 识别库 + `v1.4.0` 独立语言包。
- **不内置在线下载 / 自动更新器**：程序保持完全离线、只读检测资源状态；缺库、未解包或缺少语言包时，将在控制台和诊断面板给出清晰的中文手动安装指引。

---

## 核心功能介绍

### 1. 四类频道同步识别与原生感 HUD

- **电台与播客（`radio`）**：高对比黑边无底板字幕（霓虹粉前缀），支持车外环境外放电台过滤。
- **路人 NPC 对话（`npc`）**：白字黑边搭配淡暖黄前缀，支持 **精准**（低误报）与 **补全**（结合对话剧本补齐被杂音遮盖的短回复）双模式。
- **电台歌词与剧情电影式歌词（`music`）**：
  - 普通电台歌曲：支持左 / 右 / 顶 / 底 4 种布局、3 行滚动、间奏下一句居中暗显、均衡器动效，底部横排与电台插播重叠时自动暂隐。
  - 剧情歌曲：当识别到剧情曲目时自动接管显示，内置 **17 首曲目专属字体与电影式排版**，自动避让游戏官方字幕区与警情卡。
- **警用电台与警方情报 HUD（`police_unified`）**：
  - 支持「详细情报（含情报卡）」与「简洁播报（仅警频字幕）」两种视图，情报卡（左上 / 右下）与播报条（5 种位置，含小地图上方 / 通缉星下方）可独立摆位。
  - 顶部 6 态警星徽标 + 动态聚合嫌疑载具颜色型号、衣着外貌、最后目击位置、支援与路障倒计时（含 2 秒先行提示槽）。

### 2. 个性化显示、交互与遥控

页面平时保持纯净无遮挡，**将鼠标移至右上角（或手机点击右上角菜单）**即可展开控制栏，所有设置自动持久化至根目录的 `user_settings.json`：

- **分频道语言显示**：支持全局设置「双语（中上英下）/ 仅中文 / 仅原文」，也可对电台、路人、歌词、警频**分别独立覆盖**；支持一键切换已安装的 `GameSub/languages/` 语言包（如简体中文 `zh-Hans`、繁體中文 `zh-Hant`、`ko`、`ru` 等）。
- **六项独立字号调节**：点击设置顶部「**Aa 字号**」，可在 `50% – 200%` 范围内分别调节电台、路人、电台歌词、剧情歌词、警频播报、情报卡字号，拖动即刻预览，点击百分比还原单项。
- **主题与防遮挡**：内置 **深色副屏 / 纯黑 OLED / 透明 OBS** 三套主题、三档底色对比度、顶部/底部主字幕切换及 `-40 ~ +180 px` 垂直偏移微调（用于精准避让游戏官方字幕），并支持「减少界面动效」。
- **字幕历史与暂停**：记录最近 **150 条**电台、路人与警频字幕（支持按频道筛选），错过快语速台词可随时回看；支持一键暂停识别并清屏。
- **一键演示模式**：无需打开游戏即可调样式，支持单独循环「警情追逐 / 电台播报 / 路人对话 / 电台歌词 / 17 款剧情歌词」或「全部轮播（103 秒一轮）」，并可从手机/电脑直接推送演示到电视悬浮窗。

### 3. 双模式多声道音频采集

- **Windows 本机 / 采集卡输入（WASAPI）**：通过 `VASR v2` 协议将 48 kHz 原始多声道浮点 PCM（最高支持 7.1）直接喂给识别引擎，避免单声道混音破坏空间声道。默认自动选中当前系统扬声器的 **`[系统回环]`**，也支持随时切换至采集卡或声卡线路输入。
- **Android TV 无线 HDMI 取音**：选择「`[局域网] 电视 HDMI`」即可通过 UDP 接收电视端发来的 48 kHz 立体声 PCM16 音频流（详见[主机与电视悬浮窗指南](#主机与电视悬浮窗指南)）。

### 4. 三档识别策略

在 **设置 → 音频输入源 → 识别策略** 中选择（所有终端共享同一引擎，切换会清屏并重载字幕库；与 NPC 精准/补全、警频快速扫描、车外立体声过滤互不冲突）：

| 档位 | 调度行为 | 适用建议 |
| :--- | :--- | :--- |
| **精准**（默认） | 严格沿用上游原始匹配规则与扫描间隔 | 建立性能基准、追求最低 CPU 开销或最稳妥表现 |
| **均衡**（实验） | 有声音且未稳定锁定时，电台与歌曲最快每 `250 ms` 加扫；近期已有声学匹配的精准 NPC 对话也可加扫；支持强候选同窗双段复核提前确认 | 希望首句字幕更早出现时的首选 |
| **极速**（实验） | 加扫间隔最短 `125 ms`；多声道媒体常规混音未命中且无歧义时，限频补查前置左右声道 | CPU 性能充裕时与均衡档对照使用 |

> 说明：扫描间隔为调度目标，引擎在静音、已有待处理窗口或负载过高时会自动跳过额外查询，且不全局降低票数与确认门槛；若实时诊断显示丢帧、窗口替换明显增多或出现误报，退回「精准」即可。

---

## 快速开始

### 1. 运行环境与克隆项目

- **操作系统**：Windows 10 / 11（64 位，核心音频回环依赖 `pyaudiowpatch` 与 Windows 原生加速 DLL）
- **Python 环境**：Python `3.11` 或 `3.12`，推荐使用 [`uv`](https://docs.astral.sh/uv/) 管理依赖
- **磁盘空间**：离线识别库与索引展开后约需预留 **15–20 GB** 空间

先将本仓库克隆到本地（或直接在 GitHub 页面点击 **Code → Download ZIP** 下载并解压）：

```powershell
git clone https://github.com/hu19940121/gta6Localization.git
cd gta6Localization
```

### 2. 准备离线识别库与字幕语言包

本仓库仅含程序源码，**不含大体积指纹数据库与字体**。请按以下步骤手动放置（详细下载地址与校验清单见 [docs/upstream-2.2.6.1.md](docs/upstream-2.2.6.1.md)）：

1. **下载识别库与运行时**：前往 [Veyra-LocalizationPlus `v2.2.6.1` Release](https://github.com/liusihang/Veyra-LocalizationPlus/releases/tag/v2.2.6.1) 下载完整分卷包（推荐 NVIDIA Full 版，体积更小且 `GameSub/` 与 AMD 版一致），解压后将其中的 `GameSub/` 文件夹完整移至本项目根目录。
   > 若是从旧版本升级，请先停止服务并将旧 `GameSub/` 改名备份后再放入新版，**切勿新旧混盖**。
2. **下载字幕语言包**：前往 [GTAVI-LocalizationPlus-Translations `v1.4.0` Release](https://github.com/liusihang/GTAVI-LocalizationPlus-Translations/releases/tag/v1.4.0) 按需下载语言包（如 `pack.zh-Hans.zip`、`pack.zh-Hant.zip`、`pack.ko.zip`、`pack.ru.zip`），保留包内语种目录解压至 `GameSub/languages/`。

放置完成后的项目根目录结构应如下（重点确认 **`GameSub/` 与 `run.py` 处于同一级目录**）：

```text
gta6Localization/                   # 项目根目录
├─ run.py                           # 服务启动入口
├─ pyproject.toml                   # Python 依赖声明
├─ src/                             # Web HUD 与 GameSub 识别引擎源码
├─ config/                          # 配置模板
├─ android-hud/                     # Android TV 悬浮窗客户端源码
├─ scripts/                         # 辅助脚本（上游同步 / ADB 遥控）
├─ docs/                            # 详细安装与对齐文档
├─ tests/                           # 自动化测试
└─ GameSub/                         # ◀ 手动放置的离线资源包（与 run.py 同级）
   ├─ resources.json                # v2.2.6.1 四库资源清单（保留包内原件）
   ├─ runtime/                      # 嵌入式 Python 3.12 运行时
   ├─ app/gamesub/
   │  ├─ gamesub_compat.dll         # 原生加速库（含 gs_packed_probe / gs_time_median21）
   │  └─ gs_stream_native.dll
   ├─ [recognition/]                # 视发行包结构，以 resources.json 路径为准，勿手动挪动
   │  ├─ radio/                     # 电台指纹库与倒排索引
   │  ├─ music/                     # 歌曲指纹库与 mission-lyrics.json
   │  ├─ npc/                       # NPC 指纹库与 conversations.json
   │  └─ police/                    # 统一警频库、模板与元数据
   ├─ languages/                    # ◀ 手动解压的 v1.4.0 独立字幕语言包
   │  ├─ zh-Hans/                   # radio.sqlite / music.sqlite / npc.sqlite / police_unified.sqlite
   │  └─ zh-Hant/                   # （按需安装）
   └─ ui/fonts/                     # 思源黑体、Roboto Condensed 及 5 款剧情歌词字体
```

### 3. 安装依赖并启动

在项目根目录打开 PowerShell：

```powershell
# 首次部署同步轻量依赖（无需 CUDA / PyTorch 等重型包）
uv sync

# 启动服务（任选其一）
uv run python run.py
# 或直接调用虚拟环境 Python
.\.venv\Scripts\python.exe run.py
```

- **首次资源准备**：若放入的是压缩版识别包（目录中存在 `GameSub/prepare-needed.txt`），启动 `run.py` 时会自动调用随包 `prepare_resources` 解压还原索引（仅首次需要，需预留约 12 GiB 空间）。
- **自定义端口**：默认监听 `0.0.0.0:18765`（若端口被系统保留或占用将自动顺延）。如需指定端口或监听地址：
  ```powershell
  $env:GTA6_LOC_PORT="19000"
  .\.venv\Scripts\python.exe run.py
  ```

### 4. 打开 Web HUD

启动后终端会打印本机与局域网地址：

| 使用场景 | 访问地址 | 推荐主题 |
| :--- | :--- | :--- |
| 本机 / 电脑副屏 | `http://127.0.0.1:18765` | 深色 / 纯黑 OLED |
| 手机 / iPad（同一 Wi-Fi） | `http://<电脑局域网IP>:18765` | 深色 / 纯黑 OLED（竖屏自动切伴侣模式） |
| OBS 浏览器源叠加 | `http://127.0.0.1:18765/?theme=transparent` | 自动透明无边框 |

---

## 主机与电视悬浮窗指南

配套应用 `gta6-hud-overlay.apk`（包名 `com.gta6loc.hud`，当前版本 **1.2.0**）可将透明 Web HUD 直接叠在 PS5 / 主机的 HDMI 画面之上，并支持直接通过局域网向电脑推送电视 HDMI 音频。

- **下载预编译 APK（推荐）**：
  - 📥 **[点此直接下载最新版 `gta6-hud-overlay.apk`](https://github.com/hu19940121/gta6Localization/releases/latest/download/gta6-hud-overlay.apk)**（自动指向最新 Release）
  - 📋 查看历史版本与 `SHA256SUMS.txt` 校验值：前往本仓库 **[Releases 页面](https://github.com/hu19940121/gta6Localization/releases)**（无需在本机安装 Android SDK；如需本地自编译，见下文[离线评测与开发维护](#3-上游源码同步与-android-apk-编译)）。

> **兼容性说明**：无线 HDMI 取音已在 **TCL 55T7K（国行 Android 11）+ PS5 Pro 直连 HDMI 1** 实测通过。其他品牌电视需同时支持 **系统悬浮窗** 与 **第三方应用读取 HDMI 输入音频**（仅能安装 APK 不代表系统开放了这两项权限）。

### 场景 A：PS5 无线 HDMI 取音 + 透明悬浮窗（免采集卡，APK 1.2.0+）

1. **同一局域网启动电脑端**：运行 `run.py`，记下终端显示的电脑局域网 IP 和实际端口（默认 TCP `18765` 负责网页与字幕推送，UDP 同端口接收音频）。
2. **电脑端配置设备**：打开电脑网页 HUD，进入 **设置 → 显示器悬浮窗** 填写**电视局域网 IPv4**，再到 **音频输入源 → 采集设备** 选择 **`[局域网] 电视 HDMI`**（设置自动保存，原有 Windows 设备可随时切回）。
3. **安装 APK 并授悬浮窗权限**：下载最新版 [`gta6-hud-overlay.apk`](https://github.com/hu19940121/gta6Localization/releases/latest/download/gta6-hud-overlay.apk) 安装到电视并允许悬浮窗权限。若电视系统隐藏了悬浮窗权限页，可在已授权 ADB 的电脑上执行一次：
   ```powershell
   adb -s <电视IP>:5555 shell appops set com.gta6loc.hud SYSTEM_ALERT_WINDOW allow
   ```
   > 授权完成后，日常取音与遥控**不再需要 ADB**。
4. **电视端手动开启**：在电视打开「**GTA6 字幕 HUD**」，核对地址为 `http://<电脑IPv4>:<端口>/?theme=transparent`，点击「**开启 HDMI 取音和字幕**」并允许录音权限，切回 PS5 的 HDMI 信号源即可。应用会校验音频路由为 HDMI，拒绝回退至麦克风；开机或远程开启悬浮窗不会擅自启动取音。
5. **结束传输**：打开电视应用点击「**停止 HDMI 取音（保留字幕）**」或「**彻底退出服务**」。仅隐藏字幕或暂停识别不会停止音频推流。

**音频规格与隐私说明**：电视端仅在手动启动后发送 `48 kHz` 立体声 PCM16（UDP 每包 `5 ms`），电脑接收端按来源 IPv4 与会话号筛选、预留约 `10 ms` 抗乱序、缺包静音补齐、每 `20 ms` 转为 float32 送入引擎，并带最高约 `24 dB` 自动低电平增益与防削波限幅。音频全程仅在内存中处理、**不写入任何文件**。局域网 UDP 传输未加密，请仅在可信家庭局域网内使用，切勿将端口映射到公网。

### 场景 B：远程遥控电视悬浮窗（仅显示控制）

- **手机 / 电脑网页一键遥控（推荐，免 ADB）**：只要电视端服务已启动，在网页 **设置 → 显示器悬浮窗** 中填写电视 IP，即可通过局域网 HTTP（端口 `18766`）毫秒级切换「实时字幕 / 演示预览 / 刷新 / 隐藏 / 彻底退出」；所有字号、布局、语言与同步设置都会通过 WebSocket 实时同步到电视。若 `18766` 未响应，服务端会自动回退尝试无线 ADB 唤醒。
- **PowerShell ADB 脚本控制**（首次需传 `-TvIp`，保存后可省略）：
  ```powershell
  pwsh -File scripts/tv-hud.ps1 start  -TvIp <显示器IP>   # 开启正式实时 HUD
  pwsh -File scripts/tv-hud.ps1 demo   -TvIp <显示器IP>   # 开启演示预览 HUD
  pwsh -File scripts/tv-hud.ps1 reload                    # 刷新悬浮窗页面
  pwsh -File scripts/tv-hud.ps1 stop                      # 关闭悬浮窗
  pwsh -File scripts/tv-hud.ps1 status                    # 查看运行状态
  ```

---

## 调优与实时诊断

### 1. 字幕同步微调与试听校准

进入 **设置 → 显示与主题 → 同步微调**（支持 `-5000 ms ~ +5000 ms`，**正值让字幕提前显示，负值延后**）：
- 点击「**试听校准**」，对比本浏览器发出的短音与文字亮起时机，偏慢点「提前 50 ms」，偏快点「延后 50 ms」。
- 校准值**按采集设备类型与名称独立保存**，切换采集卡、系统回环或电视 HDMI 时自动套用各自偏移。
- 注意：试听仅反映当前浏览器的本地延迟，电视画面、采集卡及首句识别耗时请结合实际游戏对白微调；正偏移用于对齐已匹配内容的后续时间轴，无法让尚未识别出的首句凭空提前。

### 2. 实时诊断面板

遇到延迟、漏字或无字幕时，展开 **设置 → 音频输入源 → 实时诊断**（展开时每秒刷新，支持一键「重连音频 / 重启引擎 / 导出日志」；导出的 JSON 含最近 80 条运行事件与计数，不含音频和字幕历史）：

| 诊断项 | 排查参考 |
| :--- | :--- |
| **采集格式、实时电平** | 先确认设备确实收到了游戏声音（最佳识别区间 `-25 ~ -12 dB`）；若混有语音聊天或背景音乐，建议改用独立音频通道或采集卡。 |
| **Native 加速状态** | 查看 `gamesub_compat.dll` 是否激活 `gs_packed_probe` / `gs_time_median21` 或处于 Python 降级状态。 |
| **采集排队 / 丢弃 / 修复** | 反映音频采集流排队延迟与累计丢包/修复数；电视 HDMI 模式下还会展示收包、缺包、迟到包、原始电平与自动增益。 |
| **待确认音频 / 引擎前丢弃** | 引擎超过 3 秒无确认会自动触发恢复；若引擎前持续丢帧（48 kHz 下 960 帧 = 20 ms），说明 CPU 过载，建议降回「精准」档或关闭警频快速扫描。 |
| **最近字幕音频年龄** | 服务收到字幕时距引擎标记音频时间的差值（含匹配窗口与调度，不等同于台词首字延迟）。 |
| **自动容错机制** | 采集端缓存最多 12 块（约 20 ms/块）保留最新数据，断流约每 10 秒重试；识别子进程异常退出或阻塞会在 120 秒内自动重启最多 3 次；WebSocket 心跳 2 秒，连续 7 秒无响应自动重连并恢复快照。 |

---

## 常见问题

1. **手机 / 平板打不开 `http://<局域网IP>:18765`？**
   - 确认手机与电脑在同一局域网且路由器未开启 AP 隔离（非访客 Wi-Fi）。
   - 在管理员 PowerShell 中放行 Windows 防火墙端口（如使用电视无线 HDMI 取音，需同时放行 UDP）：
     ```powershell
     New-NetFirewallRule -DisplayName "GTA6 Localization Web HUD (TCP)" -Direction Inbound -Protocol TCP -LocalPort 18765 -Action Allow
     New-NetFirewallRule -DisplayName "GTA6 Localization HDMI Audio (UDP)" -Direction Inbound -Protocol UDP -LocalPort 18765 -Action Allow
     ```

2. **游戏有声但电平条不动，或一直不出字幕？**
   - 在 **设置 → 音频输入源** 核对所选设备是否为正在发声的扬声器回环或采集卡输入，确认实时电平随游戏声音跳动。
   - 检查状态栏是否为「监听中」且四库已加载（首次启动加载四类数据库约需 5–15 秒），并确认对应的频道开关已打开。

3. **电视无线 HDMI 取音显示「等待电视取音」或「HDMI 暂无声音」？**
   - 「等待电视取音」：核对两端局域网 IP、电脑实际端口及 UDP 入站防火墙规则。网络中断约 3 秒后电视会释放录音设备并尝试重连约 1 分钟，超时需在电视端重新开启。
   - 「HDMI 暂无声音」：检查主机有声输出、电视是否静音或开启耳机分流（实测部分电视静音会导致 HDMI 采样全部归零）。

4. **如何更新到新版 GameSub 资源或字幕语言包？**
   - 停止服务后，整体替换 `GameSub/`（或 `GameSub/languages/<语种>/`），**不要把新旧文件混合覆盖**，然后重启 `run.py`。仅升级识别库与语言包无需重装电视 1.2.0 APK。

---

## 离线评测与开发维护

### 1. 使用真实录音评测三档识别策略

可用 1–8 声道 WAV 录音在本地原速离线回放评测（不播放声音、不采集设备、不修改 `user_settings.json`；建议先停止日常服务避免抢占 CPU）：

```powershell
# 无标注：仅记录引擎输出的起始时间、频道、录音 ID 与统计
.\.venv\Scripts\python.exe -m gta6_loc.replay .\sample.wav --profile precision --output .\trace.json

# 有标注：默认依次在独立进程中横向评测 precision / balanced / fast 三档
.\.venv\Scripts\python.exe -m gta6_loc.replay .\sample.wav --labels .\truth.json --output .\comparison.json
```

`--profile` 支持 `precision`、`balanced`、`fast` 或 `all`（输出路径须为新文件）。标注文件 `truth.json` 示例（单位：秒，区间左闭右开，纯负样本用 `[]`）：

```json
[
  {"start": 0.8, "end": 5.2, "channel": "radio", "audio_id": "example-a"},
  {"start": 3.0, "end": 4.6, "channel": "npc", "audio_id": "example-b"}
]
```

主要指标：`median_ms` / `p95_ms` / `first_ms`（标注起点到首次命中正确录音 ID 的耗时）、`misses`（漏识别）、`false_per_minute`（每分钟误报次数）、`late_onsets`（尾声 1 秒内补命中）、`worker_cpu_s`、`worst_feed_delay_ms`、`dropped_frames`。

### 2. 自动化测试与合成冒烟测试

```powershell
# Python 单元测试（覆盖上游 v2.2.6.1 特性、Native 降级、识别策略、HDMI 与运行时）
.\.venv\Scripts\python.exe -B -m unittest discover -s tests -v

# 前端 HUD 渲染与交互测试（Node 内置测试工具 + 模拟 DOM）
node tests/hud.test.js

# 临时合成 WAV + 指纹库冒烟测试（全三档流程 & HDMI UDP 接收链路）
.\.venv\Scripts\python.exe -B tests/replay_smoke.py
.\.venv\Scripts\python.exe -B tests/replay_smoke.py 11025
.\.venv\Scripts\python.exe -B tests/replay_smoke.py --hdmi
```

### 3. 上游源码同步与 Android APK 编译

- **GitHub Actions 云端自动打包（推荐）**：仓库已内置 [`.github/workflows/build-android-hud.yml`](.github/workflows/build-android-hud.yml)。修改 `android-hud/` 并推送到 `main`、或在 GitHub **Actions** 页面手动点 `Run workflow` 时，会自动打包 `gta6-hud-overlay.apk` 与 `SHA256SUMS.txt` 并**自动发布/更新对应版本的 GitHub Release（`apk-v<版本号>`）**；手动发布新 Release 时也会自动附带最新 APK。
  > 如需后续版本在电视上直接**覆盖安装且保留悬浮窗权限**，建议在仓库 `Settings → Secrets and variables → Actions` 配置固定签名 Secret：`ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASS`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASS`（未配置时自动使用临时调试签名）。

```powershell
# 从同级目录的 ../Veyra-LocalizationPlus 同步最新 gamesub Python 模块（保留本地数据库与 DLL）
pwsh -File scripts/sync-gamesub.ps1
# 如上游仓库在其他路径：pwsh -File scripts/sync-gamesub.ps1 -RepoDir <路径>

# 本地编译并签名 Android TV 悬浮窗 APK（需在 tools/ 就绪便携 JDK 17 与 Android SDK 34）
pwsh -File android-hud/build.ps1
```

### 4. 项目目录结构

```text
gta6Localization/
├─ .github/workflows/            # GitHub Actions 自动构建 Android TV APK 工作流
├─ src/
│  ├─ gta6_loc/                  # 本项目 Web HUD 后端、采集与前端源码
│  │  ├─ config.py               # 配置模型与 user_settings.json 持久化
│  │  ├─ audio.py                # Windows WASAPI 多声道 float32 采集
│  │  ├─ hdmi.py                 # 电视无线 HDMI UDP 接收、抗抖动与自动增益
│  │  ├─ worker.py               # VASR v2 子进程桥接、DLL 探测与语言包检查
│  │  ├─ recognition.py          # 三档识别策略增强（加扫、双段复核、前置声道补查）
│  │  ├─ replay.py               # WAV 离线回放与延迟/误报量化评测
│  │  ├─ tv_hud.py               # 免 ADB 局域网 HTTP + 无线 ADB 电视遥控
│  │  ├─ server.py               # FastAPI + WebSocket 实时广播与诊断接口
│  │  └─ static/                 # 纯原生 HTML/CSS/JS 前端（HUD + 伴侣遥控 + 诊断校准）
│  └─ gamesub/                   # 上游 Veyra-LocalizationPlus GameSub 识别引擎源码（GPL-3.0）
├─ android-hud/                  # Android TV 透明悬浮窗 + 无线 HDMI 取音 App 源码与构建脚本
├─ config/                       # 四库 resources.json / engine.json 配置模板
├─ docs/                         # 上游 v2.2.6.1 对标需求与验收文档
├─ scripts/                      # sync-gamesub.ps1（上游同步）与 tv-hud.ps1（ADB 遥控）
├─ tests/                        # Python 单元测试、Node 前端测试与合成冒烟测试
├─ run.py                        # 服务启动入口
├─ pyproject.toml                # 项目依赖声明
├─ GameSub/                      # [不进 Git] 离线指纹库、原生 DLL、语言包与字体
└─ tools/                        # [不进 Git] 便携 ADB / Android 编译工具链
```

---

## 开源协议

本项目基于 [GNU General Public License v3.0 (GPL-3.0)](LICENSE) 协议开源。

---

## 写在最后

如今的 AI 工具已经非常强大，如果你在部署环境、排查报错、适配自家电视/采集卡，或想做自定义魔改时遇到任何不明白的地方，**建议先直接把项目代码或报错信息发给 AI 咨询**，绝大多数问题都能立刻得到针对性解答。

开发者业余精力有限，难以逐一回复和排查所有硬件环境问题。本项目更多是**抛砖引玉**，希望能为大家提供一套可用的思路与基础框架，欢迎自由探索、改进与分享。
