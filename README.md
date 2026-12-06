# GTA 6 离线字幕 HUD (`gta6Localization`)

基于 `Veyra-LocalizationPlus` 的 **GameSub** 离线音频指纹技术构建的轻量 Web 字幕端。  
无需 AI 实时机翻、无需显卡（GPU 0%）、无需联网、不读取游戏内存——直接监听 Windows 系统声音或采集卡音频，通过离线声学指纹毫秒级匹配预制字幕库，在 **副屏 / 平板 / 手机浏览器 / OBS** 上呈现贴近游戏原生布局的中文与双语 HUD。

---

## 核心特性

- **四类频道同步识别**：
  - **电台与播客**：底部无底板高对比黑边字幕（霓虹粉前缀）
  - **路人 NPC 对话**：底部逐句字幕（淡暖黄前缀），支持「精准 / 对话补全」双模式
  - **电台歌曲歌词**：右侧 3 行滚动歌词、歌名/歌手与纯音乐提示
  - **警用电台 HUD**：左上角最多 3 条无线电播报（区分调度中心 / 警员 / 空中支援）+ 警方情报卡（目视/追捕状态、嫌疑载具颜色与型号、最后位置/部署点、衣着特征、增援/路障倒计时）
- **原汁原味多声道匹配**：使用 `VASR v2` 协议将 48 kHz 原始多声道浮点 PCM 喂给随包 `GameSub` 引擎（含 `gamesub_compat.dll` / `gs_stream_native.dll` 原生加速），避免单声道混音抵消空间音效。
- **响应式游戏级 Web UI**：
  - 横屏（副屏 / iPad 横屏）：还原游戏内 HUD 安全区排布
  - 竖屏（手机浏览器）：自动切为易读的纵向分区布局
  - 三套背景主题：**深色副屏** / **纯黑 OLED** / **透明 OBS**
  - 内置 **字幕历史回顾** 与 **一键演示模式**（不开游戏也能调样式）

---

## 快速启动

### 1. 直接运行（已完成环境初始化时）

在项目根目录的 PowerShell 中直接执行：

```powershell
.\.venv\Scripts\python.exe run.py
```

或者使用 `uv` 启动：

```powershell
uv run python run.py
```

### 2. 首次部署或重新安装依赖

如果换了电脑或刚 clone 仓库，只需同步一次轻量依赖（不含 Whisper/CUDA 等重型 AI 包），并把 `GameSub` 离线运行库与四库数据放到项目根目录的 `GameSub\` 下：

```powershell
uv sync
```

> 若刚替换了压缩版 `GameSub` 完整包（存在 `GameSub/prepare-needed.txt`），启动 `run.py` 时会自动调用随包 `prepare_resources` 解压还原警频数据库和倒排索引（仅首次需要，需预留约 12 GiB 磁盘空间）。

### 3. 临时更换端口

默认监听 `0.0.0.0:18765`（若被系统保留或占用会自动顺延切换可用端口）。如需手动指定端口（例如 `19000`）：

```powershell
$env:GTA6_LOC_PORT="19000"
.\.venv\Scripts\python.exe run.py
```

---

## 浏览器访问方式

启动后终端会打印本机与局域网地址：

| 使用场景 | 访问地址 | 建议主题 |
| --- | --- | --- |
| 本机 / 副屏浏览器 | `http://127.0.0.1:18765` | 深色 / 纯黑 OLED |
| 手机 / iPad（需同一 Wi-Fi） | `http://<电脑局域网IP>:18765` | 深色 / 纯黑 OLED |
| OBS 浏览器源叠加 | `http://127.0.0.1:18765/?theme=transparent` | 自动透明无边框 |

---

## 界面操作与设置说明

页面平时保持纯净，**鼠标移到右上角（或手机点击右上角按钮）**即可操作：

- **演示**：模拟展示电台、滚动歌词、警频字幕与警方情报卡，方便不开游戏时调试字号和排版。
- **历史**：查看最近 150 条识别到的电台、路人、警频字幕，错过快语速台词可随时翻看。
- **暂停 / 继续**：临时暂停识别并清空当前画面字幕。
- **设置**：
  - **采集设备**：默认优先选中当前 Windows 默认扬声器的 **WASAPI 系统回环（`[系统回环]`）**——无论你是用采集卡软件、Chiaki 串流还是本机播放，只要电脑发出游戏声音就能自动捕获；也可以手动切到采集卡/声卡线路输入，并通过下方的 **实时音频电平条** 确认声音是否正常进入。
  - **字幕语言**：双语（中上英下）/ 优先中文 / 仅原文。
  - **字号大小**：小 / 标准 / 大。
  - **背景模式**：深色 / 纯黑 OLED / 透明 OBS。
  - **字库简繁**：简体中文 / 繁體中文（切换后会自动重启识别子进程重新选库）。
  - **同步微调 (`offset_ms`)**：正值让字幕提前显示，负值延后，可补偿采集卡或串流延迟。
  - **四类频道开关**：独立控制电台与播客、路人 NPC、电台歌词、警用电台显示。
  - **警频界面**：详细情报（含情报卡）/ 简洁播报（仅警频字幕）。
  - **NPC 识别模式**：`精准`（更保守，少误报）/ `补全`（结合对话剧本补全被杂音遮盖的短回复）。
  - **警频快速扫描**：开启响应更快，关闭可进一步降低 CPU 占用。

所有设置会自动保存在 `user_settings.json`，下次启动自动生效。

---

## 目录结构

```text
gta6Localization\
├─ src\
│  ├─ gta6_loc\                  # Web HUD 后端与前端源码
│  │  ├─ config.py               # 配置定义与 user_settings.json 持久化
│  │  ├─ audio.py                # Windows WASAPI 回环/输入多声道 float32 采集
│  │  ├─ worker.py               # VASR v2 协议子进程桥接（加载 src/gamesub 与原生 DLL）
│  │  ├─ server.py               # FastAPI + WebSocket 实时广播 + 字体与静态资源托管
│  │  └─ static\
│  │     ├─ index.html           # HUD 页面结构
│  │     ├─ hud.css              # 游戏风响应式样式（双布局警频 + 歌词 + 主字幕）
│  │     └─ app.js               # WebSocket 渲染、警情归并与交互控制逻辑
│  └─ gamesub\                   # 上游 GameSub 核心音频指纹识别引擎源码（GPL-3.0）
├─ config\                       # 标准四库 resources.json / engine.json 配置模板
├─ android-hud\                  # 小米/Android TV 透明悬浮窗空壳 App 源码与构建脚本
├─ scripts\
│  ├─ sync-gamesub.ps1           # 从 Veyra-LocalizationPlus 源码仓一键同步最新 gamesub 模块
│  └─ tv-hud.ps1                 # 一键 ADB 控制显示器悬浮窗（start / demo / reload / stop / status）
├─ run.py                        # 服务启动入口
├─ pyproject.toml                # uv 轻量依赖声明
├─ GameSub\                      # 离线运行库、原生 DLL、四类数据库与字体（不进 Git）
├─ tools\                        # 便携 ADB / 编译工具链（不进 Git）
└─ README.md                     # 本使用文档
```

---

## 小米智能显示器 / Android TV 透明叠加（可选）

`android-hud/` 提供一个极简透明悬浮窗空壳 APK（`com.gta6loc.hud`），直接加载本服务的 `http://<电脑局域网IP>:18765/?theme=transparent`，可将 HUD 直接叠在 PS5 Pro 的 HDMI 画面之上：

- 电脑端一键 ADB 快捷控制（首次需传 `-TvIp <显示器IP>`，或在本地 `user_settings.json` 中写入 `"tv_ip"`）：
  ```powershell
  pwsh -File scripts/tv-hud.ps1 start -TvIp <显示器IP>   # 开启正式实时 HUD
  pwsh -File scripts/tv-hud.ps1 demo  -TvIp <显示器IP>   # 开启演示预览 HUD
  pwsh -File scripts/tv-hud.ps1 reload                   # 刷新显示器上的 HUD（已配 tv_ip 时可省略 -TvIp）
  pwsh -File scripts/tv-hud.ps1 stop                     # 关闭悬浮窗
  ```
- 也可直接用遥控器打开显示器里的「GTA6 字幕 HUD」开关悬浮窗或修改电脑 IP
- 编译 APK：`pwsh -File android-hud/build.ps1`
- 所有字幕样式、双布局切换、同步微调只需在手机或电脑浏览器调整，显示器悬浮层会通过 WebSocket 实时同步

---

## 从上游同步最新识别源码

当同级目录的 `../Veyra-LocalizationPlus` 执行 `git pull` 更新后，运行以下脚本即可把最新 `gamesub` Python 识别模块同步到本项目（自动保留原有数据库与原生 DLL；如上游仓库在其他路径可加 `-RepoDir <路径>`）：

```powershell
pwsh -File scripts/sync-gamesub.ps1
```

---

## 常见问题排查

1. **手机 / 平板打不开 `http://<局域网IP>:18765`？**
   - 确认手机与电脑连接在同一个局域网（非访客 Wi-Fi 隔离）；
   - 在 Windows Defender 防火墙放行 TCP `18765` 端口（管理员 PowerShell）：
     ```powershell
     New-NetFirewallRule -DisplayName "GTA6 Localization Web HUD" -Direction Inbound -Protocol TCP -LocalPort 18765 -Action Allow
     ```

2. **游戏有声音，但右上角电平条不动 / 一直不出字幕？**
   - 打开右上角 **「设置」→「采集设备」**，确认选中的是正在出声的扬声器回环设备（或采集卡对应音频输入），确认电平条随游戏声音跳动；
   - 确认顶部状态为 **「监听中」** 且四类资源已加载完成（首次启动载入四类数据库约需 5～15 秒）。

3. **字幕比声音慢或快了一点？**
   - 打开 **「设置」** 拖动 **同步微调** 滑块（正值提前，负值延后），调好后立即生效并自动保存。

4. **后续如何更新 GameSub 数据库或代码包？**
   - 停止当前服务，将新版本的完整 `GameSub` 文件夹整体替换（不要新旧混盖），然后重新运行 `run.py` 即可自动完成首次资源准备与加载。
