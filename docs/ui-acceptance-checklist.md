# Aether Pulse Player — UI 革新测试版量化验收清单 (`docs/ui-acceptance-checklist.md`)

> **适用分支**：`ui-revolution-test`（PR #3）  
> **前置条件**：本清单用于覆盖层（`public/design-tokens.css`、`public/ui-revolution.css`、`public/js/ui-revolution.js`、`website/ui-revolution.css`、`website/ui-revolution.js`）**挂载到 `index.html` 之后**在真实浏览器 / Electron 环境下执行。  
> **当前状态**：本文档仅定义验收口径与判定线，**所有项目当前均处于「待实机验证」状态**。

---

## 一、截图验收矩阵（8 个基准视口 + 1 个大屏手机补充）

每项均需在**实际加载播放中曲目（含歌词与封面）**的状态下截取整页与关键交互态截图，按命名规范归档：

### 1. 软件端（`public/`）

| 序号 | 视口分辨率 | 模拟设备 / 场景 | 必截状态 | 命名建议 |
|---|---|---|---|---|
| A1 | `1920×1080` | 桌面宽屏（100% 缩放） | 默认主舞台 + 展开形态抽屉 + 粒子歌词全屏态 | `app-1920x1080-*.png` |
| A2 | `1280×800` | 桌面默认/笔记本窗口 | 默认主舞台（验证顶栏零截断、形态面板 1/3 高、封面卡） | `app-1280x800-*.png` |
| A3 | `390×844` | iPhone 14/15/16 标准屏 | 全屏播放页 + 底部 4 Tab 导航 + 形态 Bottom Sheet 展开 | `app-390x844-*.png` |
| A4 | `360×800` | 紧凑型 Android 手机 | 全屏播放页 + 底部导航 + 封面/歌名/控件极限宽度 | `app-360x800-*.png` |

### 2. 官网（`website/`）

| 序号 | 视口宽度 | 模拟设备 / 场景 | 必截状态 | 命名建议 |
|---|---|---|---|---|
| W1 | `1440px`（高 `900`） | 桌面标准屏 | 首屏（粒子铺底 + `Aether` 衬线水印 + 居中标题 + 主 CTA）+ 功能/下载/更新日志栅格 | `web-1440-*.png` |
| W2 | `768px`（高 `1024`） | 平板竖屏 | 首屏 + 悬浮导航 + 卡片折行与单/双列过渡 | `web-768-*.png` |
| W3 | `390px`（高 `844`） | 标准手机屏（另建议抽测 `430px`） | 首屏安全区 + 主按钮全宽/居中 + 下方单列栅格 | `web-390-*.png`（`web-430-*.png`） |
| W4 | `360px`（高 `800`） | 紧凑型小屏手机 | 首屏标题不折碎 + 悬浮导航不挤爆 + 整页零横向滚动 | `web-360-*.png` |

---

## 二、逐项量化验收标准（通过 / 不通过判定线）

| # | 验收项 | 检查方法 | 通过线（PASS） | 不通过线（FAIL） |
|---|---|---|---|---|
| 1 | **零截断零溢出** | 遍历全部 8 个矩阵视口，滚动整页并检查 `documentElement.scrollWidth - innerWidth` 与按钮/标题边界 | `horizontalOverflowPx === 0`；无任何按钮文字、图标、卡片边框被父容器 `overflow: hidden` 裁掉半截 | `horizontalOverflowPx > 0`；或任意可见按钮/标签/标题出现半字截断、超出容器边界 |
| 2 | **触摸与指针目标** | 在桌面（`1920`/`1280`/`1440`）与移动（`390`/`360`/`430`）视口执行自检钩子并抽检图标按钮 `getBoundingClientRect()` | 移动端所有可点控件 `width >= 44px` 且 `height >= 44px`；桌面端 `width >= 28px` 且 `height >= 28px`；`undersizedTouchTargets === 0` | `undersizedTouchTargets > 0`；或存在任意高频按钮移动端 `< 44px`、桌面端 `< 28px` |
| 3 | **对比度** | Chrome DevTools Elements → Contrast Ratio 抽检主文、次级文、按钮文字及亮封面上的标签 | 常规正文（`≤17px`）`≥ 4.5:1`；大字（`≥24px` 或 `≥18.66px` 加粗）`≥ 3.0:1`；深色背景小字（`11–13px`）争取 `≥ 7.0:1`；次级文字采用 `rgba(235,235,245,0.6)` 档 | 任意正文 `< 4.5:1` 或大字 `< 3.0:1`；亮封面/高密粒子上文字无暗化衬底导致辨认困难 |
| 4 | **苹果字阶归档（清 `9–10.5px`）** | 执行 `window.__AETHER_UI_AUDIT__()` 检查 `distinctFontSizes` 与 `sub11pxElements` | `sub11pxElements === 0`；所有可见元素字号严格落入 `{34, 28, 22, 20, 17, 16, 15, 13, 12, 11}`（极端角标兜底仅允许 `10`，严禁 `9–10.5px` 散值）；桌面正文为 `13px` | `sub11pxElements > 0`；或存在 `9px`、`9.5px`、`10.2px`、`10.5px` 等未归档散值 |
| 5 | **圆角四档 + 液态玻璃纪律** | 抽检控件/卡片/面板/胶囊的 `border-radius`；检查 `nestedGlassLayers` 与内容卡片 `backdrop-filter` | 可见元素圆角严格归入 `12px / 16px / 24px / 999px`（或 `0`）；`nestedGlassLayers === 0`；内容卡片/列表 `backdrop-filter: none`；亮内容浮标带 `rgba(8,10,18,0.35)` 暗化衬底 | 出现四档以外的散乱圆角；内容卡片加了模糊玻璃；出现玻璃套玻璃（`nestedGlassLayers > 0`） |
| 6 | **封面卡完整不裁** | 播放人像专辑封面曲目，测量封面容器宽高比、按钮换行与标签位置 | 封面容器 `Math.abs(width / height - 1) <= 0.02`（完整 `1:1` 方形，不硬裁成扁条/半张脸）；底部操作按钮完整可见（`flex-wrap: wrap` 零溢出）；来源/音质标签不遮挡人脸或具备 `35%` 暗化衬底；保留封面辉光倒影 | 封面比例失真（宽高比偏离 `1:1` 超过 `2%`）；底部按钮被裁切或重叠；标签生硬压在亮部无法看清 |
| 7 | **粒子歌词默认与全屏可读** | 分别在默认窗口与全屏态播放中英文长句（`≥16` 字）歌词，核对 `window.AetherLyricsRevolution` 与画面可读性 | 默认与全屏态下 1 秒内一眼可读；粒子密度已降档（`densityScale <= 0.75`）、笔画间保留间隙（`strokeGapPx >= 2`）、核心亮边缘淡；超过 `14` 字长句自动换行或平滑缩放，不贴边、不糊成光团 | 笔画粘连成块难以辨认；长句冲出画布边界或单行过小；默认态与全屏态任一场景看不清字形 |
| 8 | **顶栏默认窗口零截断** | 在 `1280×800` 默认窗口打开软件，并拖动缩窄至 `1120px` 与 `920px` | 默认窗口只留核心区（Logo / 来源切换 / 搜索 / 更多菜单），所有可见按钮 `scrollWidth <= clientWidth` 且无换行错位；版本提示为小圆点（`.ap-version-dot`）不占文字宽度；缩窄窗口低频项自动收纳进「更多」菜单，零溢出 | 默认窗口顶栏即出现截断、横向滚动条或按钮挤出视口；版本文字长条占用顶栏；缩窄后按钮重叠 |
| 9 | **形态抽屉高度约 `1/3`** | 在 `1280×800` 与 `1920×1080` 下测量左侧形态面板折叠态高度与抽屉展开态 | 默认形态面板高度 `<= 35%` 视口高度（`<= 0.35 * innerHeight`，目标约 `33vh`），仅露当前形态 + 最近使用/预设；点击「全部形态」后弹出分组缩略图网格抽屉，可正常切换全部 25 种形态 | 形态面板默认铺满整高（`> 40%` 视口高度）；或收起后丢失任意原有形态入口 |
| 10 | **手机底部导航与安全区** | 在 `390×844` 与 `360×800`（开启 iOS 安全区模拟）下检查软件移动端布局 | 首页为独立全屏播放页（方形封面 + 歌名 + 粒子歌词 + 进度 + 大控件），非桌面等比缩小；底部固定 4 Tab 导航（首页/曲库/搜索/我的），单 Tab 高度 `≥ 44px` 且底部含 `env(safe-area-inset-bottom)` 留白；形态选择以 Bottom Sheet 从底部拉起且不被底栏遮挡 | 仍显示桌面多栏挤压布局；底栏缺失或遮挡播放控件/歌词；无底部安全区留白导致贴底误触 |
| 11 | **官网 `430/390/360` 单列与沉浸式首屏** | 在 `1440`、`768`、`430`、`390`、`360` 视口检查官网首屏与下方章节 | 首屏具备全屏粒子铺底 + 半透明斜体衬线 `Aether` 水印 + 居中中文大标题 + 单个按设备识别的发光主下载按钮 + 极简胶囊导航；标题/按钮区有暗化安全区；首屏之后功能/下载/更新日志回到规整栅格；`430/390/360` 全部单列（`grid-template-columns: 1fr`）且 `horizontalOverflowPx === 0` | 首屏元素互相遮挡或缺失核心叙事层；小屏出现多列挤压或 `horizontalOverflowPx > 0`；主按钮在 `390/360` 下溢出版心 |
| 12 | **`prefers-reduced-motion` 降级** | DevTools Rendering 启用 `prefers-reduced-motion: reduce` 后刷新软件与官网 | 所有 CSS 过渡/动画时长降至 `<= 0.01ms`；官网所有 `.ap-reveal` 滚动叙事区块立即可见（`opacity: 1`、`transform: none`），无元素卡死在透明隐藏态；页面功能完整可用 | 仍存在剧烈位移动画；或开启减弱动态后滚动章节卡在 `opacity: 0` 不可见 |

---

## 三、自检钩子预期输出与判定方法

### 1. 软件端：`window.__AETHER_UI_AUDIT__()`

**执行方式**：挂载覆盖层后，在软件窗口打开 DevTools Console，分别在 `1280×800`（桌面）与 `390×844` / `360×800`（移动）视口下运行：

```js
window.__AETHER_UI_AUDIT__()
```

**预期通过输出示例（桌面 `1280×800`）**：

```json
{
  "viewport": "1280x800",
  "distinctFontSizes": [28, 22, 20, 17, 15, 13, 12, 11],
  "sub11pxElements": 0,
  "undersizedTouchTargets": 0,
  "nestedGlassLayers": 0,
  "horizontalOverflowPx": 0,
  "higFontTarget": [34, 28, 22, 20, 17, 16, 15, 13, 12, 11],
  "higRadiusTarget": [0, 12, 16, 24, 999]
}
```

**逐字段判定方法**：

| 字段 | 判定公式（PASS） | 失败排查方向（FAIL） |
|---|---|---|
| `sub11pxElements` | `=== 0` | 检查 `public/styles.css` 中是否有 `!important` 覆盖了小于 `11px` 的旧字号 |
| `distinctFontSizes` | 每项均属于 `higFontTarget`（极端兜底仅允许 `10`，严禁 `9–10.5`） | 定位非标字号元素并映射至最近的 `--ap-font-*` 变量 |
| `undersizedTouchTargets` | `=== 0`（桌面 `>=28px` / 移动 `>=44px`） | 检查自定义 `<div>` / `<span>` 伪按钮或固定宽高图标按钮 |
| `nestedGlassLayers` | `=== 0` | 检查抽屉/顶栏内部子元素是否残留 `backdrop-filter`，强制置 `none` |
| `horizontalOverflowPx` | `=== 0` | 检查宽表格、长歌名未截断（缺 `min-width: 0`）或固定像素宽度容器 |

---

### 2. 官网：`window.__AETHER_WEB_AUDIT__()`

**执行方式**：挂载覆盖层后，在官网页面打开 DevTools Console，分别在 `1440`、`768`、`430`、`390`、`360` 视口下运行：

```js
window.__AETHER_WEB_AUDIT__()
```

**预期通过输出示例（移动 `390×844`）**：

```json
{
  "viewport": "390x844",
  "detectedPlatform": {
    "id": "ios",
    "label": "获取 iOS 版"
  },
  "horizontalOverflowPx": 0,
  "undersizedTouchTargets": 0,
  "hasHeroWatermark": true
}
```

**逐字段判定方法**：

| 字段 | 判定公式（PASS） | 失败排查方向（FAIL） |
|---|---|---|
| `horizontalOverflowPx` | `=== 0` | 检查超大 `Aether` 水印父容器是否漏加 `overflow: hidden` 或卡片固定最小宽度 |
| `undersizedTouchTargets` | `=== 0`（`<=768px` 强制 `>=44px`） | 检查悬浮导航小胶囊、下载卡片按钮、页脚链接热区高度 |
| `hasHeroWatermark` | `=== true` | 检查 `website/ui-revolution.js` 是否命中首屏容器（`#hero` / `.hero` / `main > section:first-of-type`） |
| `detectedPlatform.id` | 与当前 UA 平台一致（`ios` / `harmonyos` / `android` / `macos` / `windows` / `desktop`） | 检查主下载 CTA 是否正确绑定 `.ap-hero-primary-cta` 与文案更新 |

---

## 四、验收结论记录表（实机执行后填写）

| 检查阶段 | 状态 | 执行人 / 日期 | 备注 |
|---|---|---|---|
| 软件 4 视口截图 + `__AETHER_UI_AUDIT__()` | `[ ] 待验证` | — | 挂载后在 Electron / 浏览器执行 |
| 官网 4+1 视口截图 + `__AETHER_WEB_AUDIT__()` | `[ ] 待验证` | — | 挂载后在桌面与移动端仿真执行 |
| 既有 154 suites / 440 tests 回归 | `[ ] 待验证` | — | `npm test` 需全绿 |
