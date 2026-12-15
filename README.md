# AETHER PULSE（星云律动）

> **Apple 风格液态玻璃（Liquid Glass） · 89K+ 通透星芒粒子 · 嵌入式动态专辑封面 · 3D 空间浮动歌词 · 网易云音乐 & QQ音乐 & 酷狗音乐三平台桌面播放器**

![Aether Pulse Live Preview](docs/preview.png)

## 核心亮点

### 1. Apple 风格液态玻璃材质系统（Liquid Glass）
- 参考 iOS 26 / macOS Tahoe 液态玻璃设计语言，全界面采用多层光学折射毛玻璃、顶部菲涅尔高光边缘与凹槽景深结构。
- 内置 **3 档液态玻璃预设**（`清透 Clear` / `标准 Balanced` / `雾面 Tinted`）以及独立的 **玻璃强度（磨砂模糊 & 折射高光）** 与 **玻璃透明度** 实时滑杆，即时生效并自动持久化。

### 2. Apple Music 风格全出血嵌入式动态专辑封面
- 专辑封面深度嵌入液态玻璃凹槽底座，采用无边框全出血构图与底部渐融毛玻璃过渡（Progressive Frosted Melt）。
- 内置实时动态封面引擎：慢速 Ken-Burns 呼吸飘移、流光焦散扫过、鼓点水波涟漪与微缩实时音频律动 EQ；同时在底部播放栏内嵌动态微缩封面。

### 3. 89K+ 通透星芒粒子引擎 & 柔滑鼓点律动（WebGL2 + Canvas2D）
- 双 Pass `GLSL 300 es` 渲染管线，暗夜深空星云基底搭配高锐度点光源星芒微粒（无刺眼频闪），支持 **8 种 3D 宇宙形态**实时平滑变形（`1`–`8` 快捷键 / 自动巡游）：
  `1 液态环` · `2 丝绸系` · `3 流体双螺旋` · `4 极光声海` · `5 光影折跃` · `6 引力透镜` · `7 流光星翼` · `8 琉璃花雨`
- 双频段频谱通量（Kick / Snare）鼓点检测驱动柔滑流体膨胀、同心折射水波与底部连续流体地平线声波，支持鼠标 3D 引力漩涡与点击涟漪。

### 4. 3D 空间浮动歌词 & 桌面原生透明置顶悬浮词
- 统一解析网易云 `YRC` 逐字、QQ音乐 `QRC` 逐字、**酷狗音乐 `KRC` 逐字（内置 XOR+zlib 解密）**、标准 `LRC` 及双语翻译，支持 **3D 星海浮空 / 引力环绕 / 极简焦点** 三种模式与点击跳转。
- **Windows 桌面版专属**：原生透明无边框置顶悬浮歌词窗，支持自由拖动、字号调节、切歌控制与一键**鼠标穿透锁定**（托盘菜单随时解锁）。

### 5. 网易云音乐 & QQ音乐 & 酷狗音乐三平台关联 + 播放栏 5 档音质切换
- **三平台聚合搜索 & 热门榜单**：一键检索网易云、QQ音乐、酷狗音乐曲库，内置三平台榜单（含酷狗 TOP500 / 飙升榜），支持粘贴任意歌单链接/ID 导入。
- **三平台账号关联中心**：支持网易云 App 扫码 / Cookie、QQ 扫码 / QQ 号 & Cookie、酷狗 App 扫码 / UserID & Token 绑定，并均支持接入外部自建 API 服务。
- **播放栏实时音质切换**：支持 `超清母带 / 环绕` · `Hi-Res` · `SQ 无损 FLAC` · `HQ 极高 320k` · `标准 128k` 五档切换，自动向下兼容并在原播放进度无缝续播。
- **三平台智能音源互补 + 本地拖拽**：单平台版权/VIP 受限时自动尝试另两个平台音源无缝续播；支持直接拖拽本地 `.mp3 / .flac / .wav` 与 `.lrc` 文件播放。

---

## 下载桌面安装版与 iOS 适配版

### Windows x64 桌面安装版
前往 **[Releases](../../releases)** 下载最新安装包：
- **`Aether-Pulse-Setup-1.0.0.exe`**：Windows 安装向导版（支持自定义安装目录、桌面与开始菜单快捷方式、系统托盘与全局媒体键）
- **`Aether-Pulse-Portable-1.0.0.exe`**：Windows 免安装绿色便携版

### macOS 原生桌面版（Apple Silicon M1–M4 & Intel）
前往 **[Releases](../../releases)** 下载 macOS 安装包（原生红黄绿交通灯融入液态玻璃顶栏、`under-window` 磨砂透底、菜单栏托盘、Dock 唤起、全屏悬浮歌词与本地独立三平台音乐网关）：
- **Apple Silicon（M1 / M2 / M3 / M4）**：`Aether-Pulse-1.0.0-mac-arm64.dmg`（或 `.zip`）
- **Intel Mac**：`Aether-Pulse-1.0.0-mac-x64.dmg`（或 `.zip`）
- 首次打开若 macOS 提示“无法验证开发者”，将应用拖入「应用程序」后在终端执行 `xattr -cr "/Applications/Aether Pulse.app"` 即可正常启动。

### Android & 鸿蒙（HarmonyOS）适配版
前往 **[Releases](../../releases)** 下载安装包：
- **Android 8+ & 鸿蒙 HarmonyOS 2 / 3 / 4（一步直装）**：下载 **`Aether-Pulse-Android-HarmonyOS-1.0.0.apk`** 直接安装到手机（已签名、沉浸式全面屏、自适应桌面图标、锁屏/通知栏播控、返回键退后台不中断音乐、自动补全网关 `http://`）。
- **纯血鸿蒙 HarmonyOS NEXT（鸿蒙 5.0+ / API 12+）**：仓库内置完整 Stage Model ArkTS 原生工程 [`harmonyos/`](harmonyos/)（支持 `ArkWeb`、`audioPlayback` 后台播放与 `AvoidArea` 沉浸安全区），运行 `npm run harmony:sync` 同步前端资源后用 **DevEco Studio** 打开即可一键真机运行或打包 `.hap`（也可下载 Release 中的 `Aether-Pulse-HarmonyOS-NEXT-Project-1.0.0.zip`）。

### iOS / iPadOS 适配版（原生 Capacitor Xcode 工程 + iOS PWA）
本仓库已完整适配 iOS 端（灵动岛 / 底部安全区、纵向全出血动态专辑封面 + 3D 浮动歌词、触控滑动切歌、滑出式 Apple 液态玻璃底栏、锁屏与灵动岛 `MediaSession`、`AVAudioSession` 后台锁屏播放、远程/局域网网关配置）：

1. **零门槛即刻在 iPhone 上使用（无需开发者账号，推荐）**：
   - 在电脑执行 `npm run start:lan` 启动局域网网关（监听 `0.0.0.0:3920`）；
   - iPhone 与电脑连接同一 Wi-Fi，用 Safari 打开 `http://<你的电脑局域网IP>:3920`，点击底部 **分享 → 添加到主屏幕**，即可获得全屏无地址栏的液态玻璃 iOS 客户端体验。
2. **原生 iOS `.ipa` 侧载安装（AltStore / SideStore / TrollStore）**：
   - 推送 `ios-v*` 标签或在 GitHub Actions 运行 `Build iOS IPA & TestFlight`，自动在 `macos-latest` 编译出原生 `Aether-Pulse-iOS-unsigned.ipa`（内置 `ios/App/App.xcodeproj` 与 `1024px` App Store 合规图标），下载后可通过 AltStore / SideStore / Sideloadly 安装到 iPhone。
   - 在 iOS 原生 App 内打开顶部 **「三平台账号」→「iOS / 远程音乐网关地址」** 填入局域网电脑或云端网关地址即可畅听网易云 / QQ / 酷狗（不填网关也可离线畅玩内置实时合成器演示曲与 iOS 文件 App 导入的本地音频/歌词）。
3. **自动发布到你自己的 Apple TestFlight（需 Apple Developer Program 账号）**：
   - 在本 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中添加以下 7 个签名与 App Store Connect 密钥后，推送 `ios-v*` 标签或手动运行 `Build iOS IPA & TestFlight` 即可自动签名并上传至你的 TestFlight：
     - `APPLE_TEAM_ID`（Apple 开发者 Team ID）
     - `APPLE_DIST_CERT_P12`（Apple Distribution `.p12` 证书的 Base64）
     - `APPLE_DIST_CERT_PASSWORD`（`.p12` 证书密码）
     - `APPLE_PROVISIONING_PROFILE`（对应 `com.aetherpulse.ios` 的 App Store `.mobileprovision` 的 Base64）
     - `ASC_KEY_ID`、`ASC_ISSUER_ID`、`ASC_API_KEY_P8`（App Store Connect API Key 的 ID、Issuer ID 与 `.p8` 文件 Base64）

### 一键部署到云平台
- **Render（免费方案，自动识别 `render.yaml` + `Dockerfile`）**：  
  👉 [点击一键部署到 Render](https://render.com/deploy?repo=https://github.com/xianmo1/aether-pulse-player)
- **Zeabur / Railway**：直接导入本 GitHub 仓库，平台会自动识别根目录 `Dockerfile` 并启用 `AETHER_MULTI_USER=true` 多用户隔离与 `/api/health` 健康检查。
- **自有云服务器（Docker Compose 一键运行）**：
  ```bash
  git clone https://github.com/xianmo1/aether-pulse-player.git
  cd aether-pulse-player
  docker compose up -d
  ```
- **将你的公网 HTTPS 网关直接内置进下一版 iOS IPA**：  
  部署完成后拿到公网地址（如 `https://aether-pulse-xxxx.onrender.com`），在 GitHub 仓库 **Settings → Secrets and variables → Actions → Variables** 中新建变量 `AETHER_PUBLIC_GATEWAY` 填入该地址（或在 Actions 运行 `Build iOS IPA & TestFlight` 时填入 `public_gateway_url`），编译出的 `Aether-Pulse-iOS-unsigned.ipa` / TestFlight 包即**开箱自动连接你的公网多用户网关，别人装完不用手动填地址**。

## 从源码运行与打包

```bash
# 安装依赖
npm install

# 启动桌面端（Electron 开发模式）
npm run desktop

# 仅启动本机单用户 Web 端（http://127.0.0.1:3920）
npm start

# 启动局域网单用户网关（http://0.0.0.0:3920）
npm run start:lan

# 启动公网多用户隔离模式（HOST=0.0.0.0 AETHER_MULTI_USER=true）
npm run start:public

# 打包 Windows NSIS 安装版与便携版
npm run build:win
```

## 快捷键
- `Space`：播放 / 暂停
- `1` ~ `8`：平滑变形切换 8 种粒子宇宙
- `←` / `→`：快退 / 快进 5 秒
- `Z`：沉浸模式

## 开源协议
[MIT License](LICENSE)
