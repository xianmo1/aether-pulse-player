# UI 革新挂载与同步指南 (`ui-revolution-test`)

## 当前已生效挂载架构

所有 UI 革新令牌与覆盖层均已在主入口直接挂载（无需手动粘贴引入）。

### 1. 播放器端（`public/index.html`）
- 样式入口：
  - `/design-tokens.css`（Apple HIG 设计令牌与 `10/14/22/999px` 四档圆角）
  - `/styles.css`（基础样式）
  - `ui-revolution.css`（布局纪律、液态玻璃收束、对比度与移动端自适应）
- 脚本入口：
  - `/js/app.js`（ES Module 主逻辑）
  - `js/ui-revolution.js`（ES Module UI 革新运行时，联动 `topbar-overflow.js`、`morph-catalog.js`、`cover-layout.js`、`mobile-layout.js`）

### 2. 纯血鸿蒙 HarmonyOS NEXT（`harmonyos/entry/src/main/resources/rawfile/public/`）
- 资源同步命令：`npm run harmony:sync`（调用 `scripts/sync-harmony.mjs`）
- 同步规则：完整镜像 `public/` 至 `rawfile/public/`，并将 `index.html` 中所有根相对路径改写为 `./` 相对路径以适配 ArkWeb `rawfile://` 加载：
  - `href="/manifest.webmanifest"` → `href="./manifest.webmanifest"`
  - `href="/icons/` → `href="./icons/`
  - `href="/design-tokens.css"` → `href="./design-tokens.css"`
  - `href="/styles.css"` → `href="./styles.css"`
  - `href="/ui-revolution.css"` → `href="./ui-revolution.css"`
  - `src="/js/` → `src="./js/`

### 3. 官网端（`website/index.html` + `website/sw.js`）
- 入口挂载（统一带 `?v=2.10.0` 缓存破除参数）：
  - `<link rel="stylesheet" href="./styles.css?v=2.10.0" />`
  - `<link rel="stylesheet" href="./ui-revolution.css?v=2.10.0" />`
  - `<script type="module" src="./main.js?v=2.10.0"></script>`
  - `<script src="./ui-revolution.js?v=2.10.0"></script>`
- PWA 离线预缓存：`website/sw.js` 的 `CORE_SHELL` 已纳入 `./ui-revolution.css?v=2.10.0` 与 `./ui-revolution.js?v=2.10.0`（匹配 `CACHE_NAME = 'aether-pulse-web-v2.10.0'`，运行时支持 `ignoreSearch: true` 离线回退）。

## 校验命令与控制台自检

```bash
# 1. 语法与自动化测试
npm run check
npm test

# 2. 同步前端资源到纯血鸿蒙 rawfile（修改 public/ 后必跑）
npm run harmony:sync
```

- 浏览器控制台自检：
  - 播放器端：`window.__AETHER_UI_AUDIT__()`（检查 `sub11pxElements === 0`、`nestedGlassLayers === 0`、`horizontalOverflowPx === 0`、`topbarOverflowPx === 0`、`coverWellAspectRatio === 1`）
  - 官网端：`window.__AETHER_WEB_AUDIT__()`（检查 `horizontalOverflowPx === 0`、`heroCtaAboveFold === true`、`navOverlapsHero === false`、`heroOverlapsDock === false`）
