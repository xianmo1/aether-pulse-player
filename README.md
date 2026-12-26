# AETHER PULSE（星云律动）

> **Apple 风格液态玻璃（Liquid Glass） · 3D 实时星芒粒子舞台 · 9:16 歌词短视频导出 · 一键全屏壁纸模式 · 多平台聚合音乐播放器**
>
> **产品官网（在线视觉预览 & 全平台加速下载）**：https://xianmo1.github.io/aether-pulse-player/

<table>
  <tr>
    <td width="72%" valign="top">
      <img src="docs/preview.png" alt="Aether Pulse Desktop Liquid Glass Preview" width="100%" />
    </td>
    <td width="28%" valign="top" align="center">
      <img src="docs/preview-lyric-video.gif" alt="Aether Pulse 9:16 Lyric Video Export Preview" width="100%" />
      <br />
      <sub><b>v1.7.0 新增：9:16 歌词短视频实时导出</b></sub>
    </td>
  </tr>
</table>

---

## 核心特性（v1.7.0）

### 1. 视觉产品化：把好看变成可分享的作品（v1.7.0 核心亮点）
- **9:16 歌词短视频一键导出（创作分享工坊）**：实时将 WebGL2 星芒粒子背景 + 嵌入式专辑封面 + 逐字浮动歌词 + WebAudio 实况音轨合成为 15–30 秒竖屏短视频（`720×1280` / `1080×1920`、`30fps`、体积严控 `< 50 MB`、歌词同步误差 `< 100 ms`），支持 MP4/WebM 输出与开关水印，可直接发布抖音 / B站 / 小红书。
- **一键壁纸 / 屏保模式**：顶栏按钮或快捷键 `W` 毫秒级（`< 1s`）进入/退出纯净全屏粒子 + 浮动歌词舞台（`Esc` 退出）；自动启用低功耗帧率限频（`30fps` / 省电 `24fps`）并接入桌面端 `powerSaveBlocker` 与 `powerMonitor`，系统锁屏/休眠自动暂停渲染、唤醒后平滑恢复不崩溃，系统托盘同步提供一键开关。
- **Apple 液态玻璃分享卡片（PNG）**：一键生成 `1080×1520` 液态玻璃排版歌词海报（动态取色背景 + 专辑封面 + 可编辑金句 + 官方 Release 扫码下载二维码），完整打通 **生成预览 → 保存 PNG → 一键复制图片到剪贴板**（桌面端原生 `clipboard.writeImage` + Web 剪贴板）三条链路。
- **Apple 风格液态玻璃 + WebGL2 3D 星芒粒子舞台**：支持 `清透 Clear / 标准 Balanced / 雾面 Tinted` 三档材质与磨砂/透明度独立调节，内置 **8 种 3D 形态**（`1`–`8` 快捷键或自动巡游）、Kick/Snare 鼓点律动反馈与 `自动 / 奇观 / 均衡 / 省电` 性能档位。

### 2. 本地优先留存能力：每日推荐、标准歌单互通与离线缓存（v1.6.0 – v1.7.0）
- **本地每日推荐 / 私人 FM（v1.7.0 · 零账号零上报）**：严格基于本机收听历史、红心收藏、自建歌单与本地曲库在设备端计算歌手偏好，每日生成个性化推荐流与一键「开启私人 FM」连播，不依赖云端账号体系。
- **标准化歌单导入导出（v1.7.0 · `.m3u` / `.m3u8` / `.json`）**：支持导出为通用 `.m3u8`（兼容 VLC / Foobar2000 等播放器并附带无损元信息）与便携 `.json`（`aether-pulse-playlist-v1`，绝不含任何凭据），也支持一键导入外部 `.m3u/.m3u8/.json` 歌单无缝迁移。
- **离线音频缓存与缓存管理（v1.6.0）**：播放完整在线曲目时自动后台缓存（含封面与歌词），断网/飞行模式下依然离线优先直播；在「我的 → 离线缓存」可调节容量上限（`128 MB ~ 4 GB` LRU 自动淘汰）、单曲删除或一键清空。
- **桌面端本地音乐曲库（v1.5.0 / v1.6.0 Fuzz 加固）**：支持在「我的 → 本地曲库」添加本机目录递归扫描（MP3 / FLAC / WAV / M4A / OGG），纯 Node 零依赖解析 ID3v2/ID3v1、FLAC STREAMINFO/Vorbis/PICTURE、MP4/M4A 原子标签、内嵌专辑封面与同名 `.lrc` 歌词。
- **跨设备局域网扫码双向同步（v1.6.0 四项安全加固）**：同一 Wi-Fi 下无需账号与云端服务器，桌面端生成 **16 字节（128 位）随机令牌**且 5 分钟自动过期的局域网通道（无 `CORS *` 通配头、同一 IP 连续 10 次 403 封禁至会话结束、POST 导入前桌面端强制弹窗核对来源 IP 与歌单数量、绝不含账号 Cookie/Token）。

### 3. 音频基本功与逐字 3D 浮动歌词
- **5 段参数均衡器（EQ）与日常播控**：内置 `原声 / 流行 / 低音 / 人声 / 古典` 预设及 5 频段 `-12 ~ +12 dB` 微调，支持 **倍速播放**（`0.75x ~ 2.0x`）、**切歌平滑淡入淡出**（`0 / 1.5 / 3 / 5s`）、**跨音源响度均衡** 与 **睡眠定时关闭**。
- **逐字歌词与桌面悬浮词**：统一解析网易云 `YRC`、QQ 音乐 `QRC`、酷狗 `KRC`（含解密）、标准 `LRC` 及双语翻译；桌面端支持透明置顶、鼠标穿透锁定悬浮歌词窗。
- **多音源聚合与整专/歌单管理**：聚合检索网易云音乐、QQ 音乐、酷狗音乐及公开开放曲库（酷我公开源、Audius 开源音乐），支持整张专辑播放、歌单导入与自定义播放列表。
- **Wallpaper Engine 桌面壁纸桥（桌面端内置）**：本机服务内置 `/api/wallpaper/*` 实时状态与播控桥接接口，支持与外部动态壁纸同步当前曲目封面、歌词与播放控制。

### 4. 发布安全、隐私诊断与自动化测试底座（v1.4.0 – v1.7.0）
- **默认关闭的脱敏崩溃诊断（v1.7.0）**：在侧边视觉面板提供显式开关（**默认严格关闭**，零静默后台上报）；仅当用户主动开启并点击上报按钮时，才会打开已自动脱敏用户目录与凭据字段的 GitHub Issue 预填页面。
- **Android 持久化签名与 CI 强校验（v1.6.0）**：CI 强制验证 4 项签名 Secret，确保后续版本固定密钥签名可无损覆盖升级。
- **系统级凭据加密存储 & SHA-256 完整性校验**：桌面端通过 Windows DPAPI / macOS 钥匙串 / Linux 密钥环加密落盘登录态；所有 Release 安装包均附带 `SHA256SUMS.txt`，软件内更新下载完成后必须通过 SHA-256 校验才放行安装。
- **自动化测试与 Push/PR CI**：内置 **38 项** `node:test` 单元测试（覆盖 9:16 歌词视频码率预算与分享卡片、M3U/JSON 歌单互转、本地每日推荐算法、脱敏崩溃诊断、Android 签名强校验、局域网四项加固、离线缓存、本地标签 Fuzz、加解密一致性、逐字歌词解析、加密存储与 SHA-256 校验）。

---

## 全平台下载与支持分层

前往 **[Releases](../../releases)** 或 **[产品官网（含国内加速测速）](https://xianmo1.github.io/aether-pulse-player/)** 下载最新 `v1.7.0` 安装包。

> **关于代码签名的诚实说明**：本项目为个人维护的免费开源软件，现阶段未购入商业 Windows 代码签名证书或 Apple Developer Program 年费账号，因此 Windows 首次安装可能触发 SmartScreen 提醒、macOS 需解除隔离属性、iOS 需通过侧载安装。所有安装包均由 GitHub Actions 从本仓库公开源码直接构建并附带 `SHA256SUMS.txt` 供核验。

### 主力维护平台（每版完整回归验证）

| 平台 | 安装包文件（v1.7.0） | 核心特性与安装说明 |
| --- | --- | --- |
| **Windows x64** | `Aether-Pulse-Setup-1.7.0.exe`（安装版）<br>`Aether-Pulse-Portable-1.7.0.exe`（便携版） | 9:16 歌词短视频导出、一键壁纸/屏保模式、液态玻璃分享卡片 PNG、本地每日推荐/FM、M3U/JSON 歌单互转、离线缓存、本地曲库、局域网加固同步、DPAPI 凭据加密与 SHA-256 校验更新。若弹出 SmartScreen 提示，点击「更多信息 → 仍要运行」。 |
| **Android 8+ & 鸿蒙 2 / 3 / 4** | `Aether-Pulse-Android-HarmonyOS-1.7.0.apk` | 零服务器直连、分享卡片 PNG、本地每日推荐/FM、M3U/JSON 歌单导入导出、离线音频缓存、原生前台媒体保活服务、4×2 液态玻璃桌面小组件、固定持久化签名密钥与 SHA-256 校验更新。 |

### 社区实验档（CI 持续自动构建）

| 平台 | 安装包文件（v1.7.0） | 说明 |
| --- | --- | --- |
| **Linux x64（AppImage）** | `Aether-Pulse-1.7.0-linux-x86_64.AppImage` | 原生 Linux x64 AppImage（含 9:16 歌词短视频导出、壁纸模式、分享卡片、离线缓存与本地曲库），执行 `chmod +x Aether-Pulse-1.7.0-linux-x86_64.AppImage` 后即可运行。 |
| **iOS / iPadOS** | `Aether-Pulse-iOS-1.7.0-unsigned.ipa` | 零服务器直连、分享卡片、本地每日推荐、离线音频缓存、原生 `MPNowPlayingInfoCenter` 锁屏/灵动岛控制。通过 **SideStore / AltStore / Sideloadly / TrollStore** 侧载安装。 |
| **macOS（Apple Silicon / Intel）** | `Aether-Pulse-1.7.0-mac-arm64.dmg` / `.zip`<br>`Aether-Pulse-1.7.0-mac-x64.dmg` / `.zip` | 原生交通灯融合顶栏、歌词短视频导出、壁纸模式、分享卡片、本地曲库与钥匙串凭据加密。首次打开若提示无法验证开发者，执行：`xattr -cr "/Applications/Aether Pulse.app"`。 |
| **纯血鸿蒙 HarmonyOS NEXT (5.0+)** | `Aether-Pulse-HarmonyOS-NEXT-Project-1.7.0.zip` | 完整 Stage Model ArkTS 原生工程（[`harmonyos/`](harmonyos/)），解压后使用 **DevEco Studio** 运行或打包 `.hap`。 |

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
- `W`：一键进入 / 退出全屏壁纸 / 屏保模式（`Esc` 退出）
- `Z`：沉浸模式

## 更新日志与问题反馈
- 完整版本变更见 [CHANGELOG.md](CHANGELOG.md)
- **反馈请带版本号 + 平台 + 复现步骤**：提交 [GitHub Issue](../../issues/new/choose) 时请至少附上：
  1. **软件版本号**（如 `v1.7.0`）与具体安装包类型（如 Windows 安装版 / Android APK / Linux AppImage）；
  2. **设备型号与系统版本**（如 Windows 11 24H2 / HarmonyOS 4.2 / Ubuntu 24.04）；
  3. **最小复现步骤与报错截图/日志**（也可在侧边面板主动开启「本地崩溃诊断」后一键生成脱敏 Issue 链接；无具体描述的空白 Issue 将直接关闭）。

## 开源协议
[MIT License](LICENSE)
