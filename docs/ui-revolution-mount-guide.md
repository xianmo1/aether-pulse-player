# UI 革新测试版挂载与验收指南 (`ui-revolution-test`)

## 说明（增量覆盖层路线）

由于当前 GitHub MCP `get_file_contents` 未透传仓库现有大文件正文（仅返回文件 SHA），为避免盲写覆写 `public/index.html`、`public/styles.css`、`website/index.html`、`website/styles.css` 导致既有 25 种粒子形态与 440 项自动化测试受损，本次提交采用**非破坏性独立覆盖层**落盘：

- 软件端样式令牌与布局纪律：`public/ui-revolution.css`
- 软件端收纳/抽屉/粒子歌词参数/移动端导航：`public/js/ui-revolution.js`
- 官网沉浸式叙事与 430/390/360 断点：`website/ui-revolution.css`
- 官网设备识别主按钮与滚动叙事：`website/ui-revolution.js`

## 最小挂载方式（2 行引入）

1. 在 `public/index.html` 的 `</head>` 前与 `</body>` 前分别加入：
   ```html
   <link rel="stylesheet" href="./ui-revolution.css">
   <script src="./js/ui-revolution.js" defer></script>
   ```
2. 在 `website/index.html` 的 `</head>` 前与 `</body>` 前分别加入：
   ```html
   <link rel="stylesheet" href="./ui-revolution.css">
   <script src="./ui-revolution.js" defer></script>
   ```
3. 粒子歌词引擎对接（可选深化）：在 `public/js/lyrics-engine.js` 或 `public/js/particle-engine.js` 读取 `window.AetherLyricsRevolution`（`densityScale`、`strokeGapPx`、`coreAlpha`、`edgeAlpha`、`formatLine()`）。

## 本地验收步骤

1. 在桌面默认窗口及窄窗口（1120px / 920px）打开软件，执行控制台自检：
   ```js
   window.__AETHER_UI_AUDIT__()
   ```
   检查 `sub11pxElements === 0`、`nestedGlassLayers === 0`、`horizontalOverflowPx === 0`。
2. 在 DevTools 切换至 `430px`、`390px`、`360px` 视口检查软件移动端全屏播放页、底部四 Tab 导航、形态底部抽屉。
3. 打开官网，执行：
   ```js
   window.__AETHER_WEB_AUDIT__()
   ```
   检查首屏 `Aether` 斜体衬线背景、居中中文标题、单发光主按钮设备识别、冷暖章节分段与小屏零横向滚动。
