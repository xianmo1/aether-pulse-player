# AETHER PULSE（星云律动）

> **Apple 风格液态玻璃（Liquid Glass） · 3D 实时星芒粒子舞台 · 动态专辑封面 · 3D 空间浮动歌词 · 多平台聚合音乐播放器**
>
> **产品官网（在线视觉预览 & 全平台加速下载）**：https://xianmo1.github.io/aether-pulse-player/

![Aether Pulse Live Preview](docs/preview.png)

---

## 核心特性（v1.5.0）

### 1. 视觉舞台：Apple 液态玻璃 + 3D 星芒粒子 + 性能三档
- **Apple 风格液态玻璃材质系统**：多层光学折射毛玻璃、顶部菲涅尔高光与凹槽景深结构，内置 `清透 Clear / 标准 Balanced / 雾面 Tinted` 三档预设与磨砂强度、透明度独立实时滑杆。
- **WebGL2 + Canvas2D 实时粒子宇宙**：双 Pass `GLSL 300 es` 渲染管线，支持 **8 种 3D 形态**（`1`–`8` 快捷键或自动巡游）与 Kick/Snare 双频段鼓点律动反馈。
- **三档性能控制与后台省电（v1.4.0）**：支持 `自动 / 奇观 / 均衡 / 省电` 档位实时切换，自动适配 `prefers-reduced-motion`，切后台/熄屏自动暂停 GPU 绘制，兼顾旗舰观感与移动端低发热稳定性。
- **嵌入式动态专辑封面 + 横屏沉浸剧场**：支持桌面端与手机横屏自动隐藏控制栏的宽屏剧场视图。

### 2. 音频基本功与逐字 3D 浮动歌词（v1.4.0 全面补齐）
- **5 段参数均衡器（EQ）**：内置 `原声 / 流行 / 低音 / 人声 / 古典` 5 套预设及 `60Hz / 230Hz / 910Hz / 3.6kHz / 14kHz`（`-12 ~ +12 dB`）实时微调。
- **日常播控增强**：支持 **倍速播放**（`0.75x ~ 2.0x`）、**切歌平滑淡入淡出**（`0 / 1.5 / 3 / 5s`）、**跨音源响度均衡**（WebAudio 动态压缩均衡器）与 **睡眠定时关闭**（`15/30/45/60 分钟` 或 `本曲播完`，到期前平滑淡出）。
- **逐字歌词与桌面悬浮词**：统一解析网易云 `YRC`、QQ 音乐 `QRC`、酷狗 `KRC`（含解密）、标准 `LRC` 及双语翻译；桌面端支持透明置顶、鼠标穿透锁定悬浮歌词窗。

### 3. 本地曲库、局域网扫码同步与多平台聚合（v1.5.0）
- **桌面端本地音乐曲库（v1.5.0）**：支持在「我的 → 本地曲库」添加本机音乐目录递归扫描（MP3 / FLAC / WAV / M4A / OGG），纯 Node 零依赖解析 ID3v2/ID3v1、FLAC STREAMINFO/Vorbis/PICTURE、MP4/M4A 原子标签、内嵌专辑封面与同名 `.lrc` 歌词，支持按全部歌曲、歌手、专辑、文件夹浏览筛选并与在线歌单/收藏混排。
- **跨设备局域网扫码双向同步（v1.5.0）**：同一 Wi-Fi 下无需账号与云端服务器，桌面端生成 5 分钟自动过期的随机令牌二维码通道，手机与电脑一键拉取或推送合并自定义歌单、红心收藏、播放历史与偏好设置（严格排除所有平台账号 Cookie / Token）。
- **多音源聚合与整专/歌单管理**：聚合检索网易云音乐、QQ 音乐、酷狗音乐及公开开放曲库（酷我公开源、Audius 开源音乐），支持整张专辑播放、歌单导入、自定义播放列表与快捷拖拽播放。
- **我喜欢的音乐 + 最近播放历史 + 安全 JSON 备份**：播放栏一键红心收藏，自动记录最近 200 首听歌历史，支持离线导出/合并导入不含凭据的安全 JSON 备份。
- **Wallpaper Engine 桌面壁纸桥（桌面端内置）**：本机服务内置 `/api/wallpaper/*` 实时状态与播控桥接接口，支持与外部动态壁纸同步当前曲目封面、歌词与播放控制。

### 4. 安全与完整性底座（v1.4.0 / v1.5.0）
- **系统级凭据加密存储**：Windows 桌面端接入 `Electron safeStorage`（DPAPI）、macOS 接入钥匙串、Linux 接入密钥环（Secret Service）加密落盘平台登录态；服务端收紧文件权限至 `0600`，账号中心提供「一键清除全部登录态」（保留歌单与历史）。
- **更新包 SHA-256 完整性校验**：每个 Release 均生成 `SHA256SUMS.txt` 并随更新清单分发，Windows / Linux / macOS 与 Android / 鸿蒙客户端通过加速镜像下载完成后必须通过 `SHA-256` 校验才会放行安装；镜像仅作传输通道。
- **自动化测试与 Push/PR CI**：内置 20 项 `node:test` 单元测试（覆盖本地音轨标签/封面/歌词解析、临时局域网双向同步、移动端加密原语、YRC/QRC/KRC/LRC 解析、加密存储与备份、版本比对与 SHA-256 校验）与 GitHub Actions 语法/测试校验流水线。

---

## 全平台下载与支持分层

前往 **[Releases](../../releases)** 或 **[产品官网（含国内加速测速）](https://xianmo1.github.io/aether-pulse-player/)** 下载最新 `v1.5.0` 安装包。

> **关于代码签名的诚实说明**：本项目为个人维护的免费开源软件，现阶段未购入商业 Windows 代码签名证书或 Apple Developer Program 年费账号，因此 Windows 首次安装可能触发 SmartScreen 提醒、macOS 需解除隔离属性、iOS 需通过侧载安装。所有安装包均由 GitHub Actions 从本仓库公开源码直接构建并附带 `SHA256SUMS.txt` 供核验。

### 主力维护平台（每版完整回归验证）

| 平台 | 安装包文件（v1.5.0） | 核心特性与安装说明 |
| --- | --- | --- |
| **Windows x64** | `Aether-Pulse-Setup-1.5.0.exe`（安装版）<br>`Aether-Pulse-Portable-1.5.0.exe`（便携版） | 内置本地曲库扫描、局域网扫码同步、桌面悬浮词、系统托盘、全局媒体键、DPAPI 凭据加密、SHA-256 校验软件内自动更新。若弹出 SmartScreen 提示，点击「更多信息 → 仍要运行」。 |
| **Android 8+ & 鸿蒙 2 / 3 / 4** | `Aether-Pulse-Android-HarmonyOS-1.5.0.apk` | 零服务器直连互联网、原生前台媒体保活服务（锁屏/通知栏/蓝牙车机控制 + AudioFocus 音频焦点）、4×2 液态玻璃桌面小组件、局域网双向同步、横屏沉浸、SHA-256 校验软件内更新。 |

### 社区实验档（CI 持续自动构建）

| 平台 | 安装包文件（v1.5.0） | 说明 |
| --- | --- | --- |
| **Linux x64（AppImage）** | `Aether-Pulse-1.5.0-linux-x86_64.AppImage` | 新增原生 Linux x64 AppImage（含本地曲库、局域网同步与密钥环加密），下载后执行 `chmod +x Aether-Pulse-1.5.0-linux-x86_64.AppImage` 即可运行。 |
| **iOS / iPadOS** | `Aether-Pulse-iOS-1.5.0-unsigned.ipa` | 零服务器直连、原生 `MPNowPlayingInfoCenter` 锁屏/灵动岛/AirPods/CarPlay 控制、iOS 16+ 硬件横屏沉浸、局域网双向同步。通过 **SideStore / AltStore / Sideloadly / TrollStore** 侧载安装。 |
| **macOS（Apple Silicon / Intel）** | `Aether-Pulse-1.5.0-mac-arm64.dmg` / `.zip`<br>`Aether-Pulse-1.5.0-mac-x64.dmg` / `.zip` | 原生交通灯融合顶栏、本地曲库、局域网同步与钥匙串凭据加密。首次打开若提示无法验证开发者，在终端执行：`xattr -cr "/Applications/Aether Pulse.app"`。 |
| **纯血鸿蒙 HarmonyOS NEXT (5.0+)** | `Aether-Pulse-HarmonyOS-NEXT-Project-1.5.0.zip` | 完整 Stage Model ArkTS 原生工程（[`harmonyos/`](harmonyos/)），解压后使用 **DevEco Studio** 运行或打包 `.hap`。 |

---

## 云端自部署（Docker / Render / Zeabur / Railway）

支持 `AETHER_MULTI_USER=true` 多用户隔离模式（每个浏览器会话按哈希隔离存储，30 天自动清理过期会话）：

```bash
git clone https://github.com/xianmo1/aether-pulse-player.git
cd aether-pulse-player
docker compose up -d
```

- **Render 一键部署**：https://render.com/deploy?repo=https://github.com/xianmo1/aether-pulse-player

---

## 本地开发、测试与打包

```bash
# 安装依赖
npm install

# 语法检查与单元测试（node:test）
npm run check
npm test

# 启动桌面端（Electron 开发模式）
npm run desktop

# 启动本机 Web 端（http://127.0.0.1:3920）
npm start

# 同步前端资源至纯血鸿蒙工程
npm run harmony:sync

# 打包 Windows / Linux 安装包
npm run build:win
npm run build:linux
```

## 快捷键
- `Space`：播放 / 暂停
- `1` ~ `8`：平滑变形切换 8 种粒子宇宙
- `←` / `→`：快退 / 快进 5 秒
- `Z`：沉浸模式

## 更新日志与反馈
- 完整版本变更见 [CHANGELOG.md](CHANGELOG.md)
- 欢迎通过 GitHub Issues 提交 Bug 报告或功能建议（请附带设备型号、系统版本与安装包版本号）。

## 开源协议
[MIT License](LICENSE)
