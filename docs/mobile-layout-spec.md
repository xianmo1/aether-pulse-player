# Aether Pulse Player — 手机端布局规格 (`docs/mobile-layout-spec.md`)

> **核心口径**：**手机版不是桌面缩小版。** 移动端（`≤ 768px`，重点覆盖 `430px` / `390px` / `360px`）采用独立的全屏播放页 + 底部 4 Tab 导航 + 形态底部抽屉架构，所有尺寸、热区、字阶与材质均以单手拇指可达性与粒子舞台可读性为核心量化约束。  
> **适用分支**：`ui-revolution-test`（PR #3 批次 3）  
> **令牌来源**：与 `docs/design-tokens.md` 及 `public/design-tokens.css`（`--ap-*`）保持一致；本文档为规格定义，**尚未进行实机浏览器/真机视觉验证**。

---

## 一、全屏播放页（Fullscreen Player Stage）

首页 Tab（`data-ap-mobile-tab="home"`）直接呈现全屏沉浸式播放页，粒子舞台全屏铺底，内容区纵向单列分布于 `100svh - 底部导航高 - safe-area-bottom` 安全区内。

| 模块 | 量化尺寸与布局规则 | 视觉与可读性红线 |
|---|---|---|
| **顶部极简状态栏** | 高度 `44px`，左右内边距 `16px`，`padding-top: env(safe-area-inset-top, 0px)`；最多 2 个操作（左：收起/来源指示，右：更多菜单），触摸热区 `≥ 44px × 44px` | 档位 1 液态玻璃（或透明悬浮），不放桌面端搜索框与版本文字条；版本更新仅用 `8px` 小圆点 `.ap-version-dot` |
| **方形封面区** | 严格 `aspect-ratio: 1 / 1`（`width === height`，误差 `≤ 2%`）；`430px` 屏为 `320px`、`390px` 屏为 `288px`、`360px` 屏为 `256px`；居中对齐，外卡片圆角 `16px`（`--ap-radius-card`），图片内框圆角 `12px`（`--ap-radius-control`） | `object-fit: cover; object-position: center` 完整显示，**严禁硬裁成扁条或半张脸**；保留封面辉光倒影 `box-shadow: 0 16px 40px rgba(124,108,255,0.28), 0 8px 24px rgba(0,0,0,0.48)`；来源/音质徽标置于封面外下方，若叠加在亮色封面角标区必须加 `35%` 暗化衬底 `rgba(8,10,18,0.35)` |
| **歌名与歌手区** | 距封面下方 `16px`（`--ap-space-4`）；歌名 `20px / 25px`（`--ap-font-title-3`，`font-weight: 600`），超长最多 `2` 行省略；歌手与专辑信息 `15px / 20px`（`--ap-font-subhead`），单行省略，间距 `4px` | 歌名用 `--ap-text-primary`（`rgba(248,248,255,0.96)`），歌手用 `--ap-text-secondary`（`rgba(235,235,245,0.60)`），对比度均 `≥ 4.5:1`；右侧收藏按钮热区 `44px × 44px` |
| **粒子歌词区** | 位于歌名下方、进度条上方，固定预留高度 `64px–88px`（2 行安全带），最大宽度 `min(90vw, 360px)`，水平居中 | 读取 `window.AetherLyricsRevolution`：默认粒子浓度降档 `densityScale: 0.68`、笔画留隙 `strokeGapPx: 2.2`、核心亮 `coreAlpha: 0.96` / 边缘淡 `edgeAlpha: 0.22`；单行超过 `12–14` 字自动换行或缩放（`autoScaleMin: 0.76`）；文字区底层加 `35%` 径向暗化衬底防粒子干扰 |
| **进度条区** | 距歌词下方 `12px`（`--ap-space-3`）；**可视轨道高 `4px`**（拖拽激活态 `6px`，圆角 `999px`），**触摸热区高 `44px`**；已播放段使用 `--ap-accent-gradient`，未播放段 `rgba(255,255,255,0.16)`；下方左右时间戳 `11px / 13px`（`--ap-font-caption-2`，`font-variant-numeric: tabular-nums`） | 拖拽手柄直径 `14px`（外发光 `0 0 12px rgba(124,108,255,0.65)`），手指按下时不可触发页面横向回退或滚动 |
| **大控件区** | 水平居中 `flex`，主播放/暂停键 **`56px × 56px`**（圆角 `999px`，`--ap-accent-gradient` + `--ap-accent-glow`）；上一曲 / 下一曲 **`48px × 48px`**；左右辅控（播放模式 / 形态抽屉入口 / 队列）全部 **`≥ 44px × 44px`**；主控件间距 `20px–24px`，辅控间距 `12px–16px` | 全部控件位于单手拇指热区内；所有图标笔画清晰，点击态 `scale(0.95)`（`160ms`） |

---

## 二、底部导航（Bottom Navigation）

固定贴底于视口底部，作为移动端主路由骨架，桌面端隐藏（`display: none`），移动端（`≤ 768px`）显示。

* **4 个固定 Tab**：**首页**（全屏播放页）、**曲库**（本地/歌单/最近）、**搜索**（音源检索）、**我的**（设置/缓存/音频工具）。
* **网格与尺寸**：
  * `display: grid; grid-template-columns: repeat(4, minmax(0, 1fr))`
  * 内容区高度 `64px`，总高度 `calc(64px + env(safe-area-inset-bottom, 0px))`
  * 底部内边距 `padding-bottom: env(safe-area-inset-bottom, 0px)`；`body` 同步设置 `padding-bottom: calc(64px + env(safe-area-inset-bottom, 0px))`，严禁底栏遮挡播放控件或列表最后一行
* **触摸与字阶**：
  * 每个 Tab 按钮热区 `min-width: 44px; min-height: 44px`（实际占满 1/4 宽度 × `56px` 高）
  * 图标 `22px × 22px`，文字 `11px / 13px`（`--ap-font-caption-2`），图标与文字间距 `4px`
  * 激活态：文字 `--ap-text-primary`，浅紫高亮背景 `rgba(124,108,255,0.16)`，圆角 `12px`（`--ap-radius-control`）；未激活态：`--ap-text-secondary`（`rgba(235,235,245,0.60)`）
* **材质**：档位 1 液态玻璃（`--ap-glass-bar-bg: rgba(14,16,28,0.62)`、`--ap-glass-bar-blur: saturate(180%) blur(20px)`），顶边 `1px solid rgba(255,255,255,0.12)`。

---

## 三、形态底部抽屉（Morph Bottom Sheet）

点击播放页「形态」入口时从屏幕底部平滑拉起，允许用户在不离开粒子舞台的前提下直观选形态与调浓度。

* **高度约束（硬指标）**：
  * **默认展开总高度 `≤ 35vh`**（含头部拖拽条、浓度滑杆与安全区），确保屏幕上方至少保留 `65vh` 粒子舞台实时预览切换效果；内容超出 `35vh` 时在网格区内部纵向滚动（`overflow-y: auto; -webkit-overflow-scrolling: touch`）
* **头部与浓度滑杆**：
  * 顶部拖拽指示条：`36px × 4px`（圆角 `999px`，`rgba(255,255,255,0.28)`），外围关闭/拖拽热区高 `44px`
  * 头部右侧「收起」按钮热区 `≥ 44px × 44px`
  * **粒子浓度滑杆**：置顶固定在网格上方，行高 `44px`（可视轨道高 `4px`、手柄 `20px`、触摸热区 `44px`），数值区间 `0.30–1.00`（默认 `0.68`），右侧实时显示百分比（`13px / 18px`，`tabular-nums`）
* **缩略图三列网格**：
  * `display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px`（`--ap-space-2`）
  * 单项卡片：圆角 `16px`（`--ap-radius-card`），内边距 `8px`（`--ap-space-2`），底色 `--ap-surface-card`（**禁止叠玻璃**，`backdrop-filter: none`），最小点击高度 `≥ 44px`
  * 缩略图：`aspect-ratio: 1 / 1`，圆角 `12px`（`--ap-radius-control`，同心或收敛档），下方形态名 `12px / 16px`（`--ap-font-caption-1`）单行居中省略
  * 激活态边框：`1px solid #ff5c8a` + `--ap-accent-glow`
* **面板圆角与安全区**：
  * 顶左/顶右圆角 `24px`（`--ap-radius-panel`），底部 `0`，底部内边距 `calc(16px + env(safe-area-inset-bottom, 0px))`
  * 材质：档位 2 液态玻璃（`--ap-glass-drawer-bg: rgba(12,14,26,0.78)`、`--ap-glass-drawer-blur: saturate(190%) blur(28px)`），顶边 `1px solid rgba(255,255,255,0.16)`

---

## 四、移动端苹果 HIG 量化纪律

### 1. 字阶（iOS HIG 移动档）

严禁 `9–10.5px` 散值，移动端最低可读字号锁定 `11px`：

| 层级 | 字号 / 行高 | 字重 | 对应令牌 | 移动端场景 |
|---|---:|---:|---|---|
| **大标题** | `34px / 41px` | `700` | `--ap-font-large-title` | 曲库 / 搜索 / 我的二级页大标题 |
| **模块标题** | `20px / 25px` | `600` | `--ap-font-title-3` | 全屏播放页歌名、抽屉主标题 |
| **正文（移动基准）** | **`17px / 22px`** | `500–600` | `--ap-font-headline` | 列表主歌名、表单输入、主按钮文案 |
| **次级文字** | **`15px / 20px`** | `400–500` | `--ap-font-subhead` | 歌手名、副标题、提示段落 |
| **脚注** | **`13px / 18px`** | `400` | `--ap-font-body` | 专辑元信息、浓度数值、抽屉分组标题 |
| **最小辅助** | **`11px / 13px`** | `500` | `--ap-font-caption-2` | 底部导航文字、时间戳、音源/音质徽标 |

### 2. 对比度、圆角与液态玻璃

* **对比度**：正文与操作文案 `≥ 4.5:1`，大字（`≥ 24px` 或 `≥ 19px` 加粗）`≥ 3.0:1`，深色背景 `11–13px` 小字争取 `≥ 7.0:1`；次级文字固定 `rgba(235,235,245,0.60)`。
* **圆角四档**：`12px` 控件 / `16px` 卡片 / `24px` 面板 / `999px` 胶囊；嵌套元素遵守同心公式 `R_inner = max(0, R_outer - P)`（例如 `24px` 抽屉 + `12px` 内边距 → `12px` 控件）。
* **液态玻璃只做功能层**：仅底部导航（档位 1）、形态底部抽屉与浮层菜单（档位 2）使用 `backdrop-filter`；封面卡、歌单列表项、抽屉内部缩略图卡片**一律禁用 `backdrop-filter`（`none`）**，杜绝玻璃套玻璃（`nestedGlassLayers === 0`）；亮内容覆字加 `35%` 暗化衬底 `rgba(8,10,18,0.35)`。

---

## 五、`430px` / `390px` / `360px` 三档宽度逐档排布规则

三档均强制 `html, body { max-width: 100%; overflow-x: clip; }`、所有 Flex/Grid 子项设 `min-width: 0`，确保 `document.documentElement.scrollWidth - window.innerWidth === 0`（零横向滚动）。

| 量化指标 | `430px` 档（大屏旗舰，如 iPhone Pro Max） | `390px` 档（标准主流，如 iPhone 14/15/16） | `360px` 档（紧凑 Android 小屏） |
|---|---|---|---|
| **页面左右安全边距** | `20px`（可用宽 `390px`） | `16px`（可用宽 `358px`） | `12px`（可用宽 `336px`） |
| **方形封面尺寸（1:1）** | `320px × 320px` | `288px × 288px` | `256px × 256px` |
| **歌名 / 歌手字号** | `22px / 15px` | `20px / 15px` | `20px / 15px`（限 1 行防挤占） |
| **粒子歌词区高度 / 换行列宽** | 高 `84px` / 每行上限 `14` 字 | 高 `72px` / 每行上限 `13` 字 | 高 `64px` / 每行上限 `12` 字 |
| **主播放键 / 上下曲 / 辅控** | `56px` / `48px` / `44px`，主间距 `24px` | `56px` / `48px` / `44px`，主间距 `20px` | `52px` / `44px` / `44px`，主间距 `12px` |
| **底部导航高度与 Tab 宽度** | `64px + safe-area`，单 Tab `107.5px` | `64px + safe-area`，单 Tab `97.5px` | `60px + safe-area`，单 Tab `90px` |
| **形态抽屉三列缩略图** | 内边距 `16px`，格隙 `8px`，单卡约 `127px` | 内边距 `16px`，格隙 `8px`，单卡约 `114px` | 内边距 `12px`，格隙 `8px`，单卡约 `106px` |
| **横向溢出容忍值** | `0px` | `0px` | `0px` |

---

## 六、`prefers-reduced-motion` 粒子静态化规则

当系统开启减弱动态效果（`@media (prefers-reduced-motion: reduce)`）时，移动端除常规 CSS 动效降级外，还须对粒子舞台执行静态化策略：

1. **CSS 动画降级**：`--ap-motion-fast` 与 `--ap-motion-base` 降至 `0.01ms`；底部抽屉改为直接显隐（无弹簧滑动），所有按钮缩放/脉冲光晕停止。
2. **粒子舞台静态化**：
   * 粒子引擎将速度系数置 `0`（`velocityScale = 0`）、关闭镜头自动漂移与高频音频抖动，仅渲染**当前形态的静态星尘构图帧**（或每切换曲目/形态时重绘 1 帧后暂停 `requestAnimationFrame` 循环）。
   * 粒子歌词关闭飞散/聚合过渡，改为直接淡切或静态高对比文字渲染，确保零眩晕风险与更低移动端功耗。

---

## 七、横屏规则（Landscape：`orientation: landscape` 且 `max-height: 500px`）

手机横屏时视口高度骤降（典型 `844×390` 或 `800×360`），严禁继续使用竖屏单列导致封面与控件被截断：

* **主体双栏布局**：切换为左右两栏 `display: grid; grid-template-columns: 42% 58%; gap: 16px`，水平方向预留 `padding-left: max(16px, env(safe-area-inset-left))` 与 `padding-right: max(16px, env(safe-area-inset-right))` 避开刘海/灵动岛。
  * **左栏（42%）**：方形封面缩放至 `min(58vh, 210px)`（严格维持 `1:1`）+ 下方紧凑歌名（`17px`）与歌手（`13px`）。
  * **右栏（58%）**：上方粒子歌词区（高 `56px–72px`）+ 中部进度条（热区 `44px`）+ 下方大控件（主播放键 `48px`、上下曲与辅控 `44px`）。
* **导航栏适配**：底部 4 Tab 压缩为总高 `48px + env(safe-area-inset-bottom)`（图标与文字横排，`min-height: 44px`），或切换为右侧 `56px` 宽竖向窄栏，避免侵占纵向舞台空间。
* **形态抽屉适配**：横屏下改为**右侧滑出抽屉**（宽 `min(340px, 46vw)`、高 `100svh`、左侧圆角 `24px`），网格保持 3 列、浓度滑杆置顶，左侧仍保留 `≥ 54vw` 实时预览舞台。
