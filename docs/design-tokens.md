# Aether Pulse Player — 设计令牌规范总表 (`docs/design-tokens.md`)

> **定位**：Aether Pulse Player UI 革新测试版（`ui-revolution-test`）的**单一事实来源（Single Source of Truth）**设计令牌规范。  
> **配套变量文件**：`public/design-tokens.css`（全部采用 `--ap-*` 命名空间，与 PR #3 现有 `public/ui-revolution.css` 对齐不冲突）。  
> **当前状态**：本批仅交付规范文档与独立变量文件，**暂未挂载到 `public/index.html` / `website/index.html`**，亦未修改任何现有大文件或覆盖层文件。

---

## 一、量化令牌总表

### 1. 苹果 HIG 字阶（Typography Scale）

清除软件现有 21 种散乱字号及 44 处 `< 11px` 小字；桌面正文锁定 **`13px`**，绝对最小兜底 **`10px`**，**严禁 `9–10.5px` 散值**。

| 令牌名（字号 / 行高 / 字重） | 字号 | 行高 | 字重 | 用途 |
|---|---:|---:|---:|---|
| `--ap-font-large-title` / `--ap-lh-large-title` / `--ap-fw-large-title` | `34px` | `41px` | `700` | 移动端主页面大标题、官网小屏主标题 |
| `--ap-font-title-1` / `--ap-lh-title-1` / `--ap-fw-title-1` | `28px` | `34px` | `700` | 模块一级标题、全屏播放页主歌名 |
| `--ap-font-title-2` / `--ap-lh-title-2` / `--ap-fw-title-2` | `22px` | `28px` | `600` | 形态抽屉主标题、分组大标题 |
| `--ap-font-title-3` / `--ap-lh-title-3` / `--ap-fw-title-3` | `20px` | `25px` | `600` | 卡片主标题、封面卡歌名 |
| `--ap-font-headline` / `--ap-lh-headline` / `--ap-fw-headline` | `17px` | `22px` | `600` | 移动端正文强调、关键控件标题 |
| `--ap-font-callout` / `--ap-lh-callout` / `--ap-fw-callout` | `16px` | `21px` | `500` | 官网副标题、引导说明文案 |
| `--ap-font-subhead` / `--ap-lh-subhead` / `--ap-fw-subhead` | `15px` | `20px` | `500` | 次级标题、主 CTA 按钮文案 |
| `--ap-font-body` / `--ap-lh-body` / `--ap-fw-body` | `13px` | `18px` | `400` | **桌面端默认正文**、曲目列表、常规按钮与菜单项 |
| `--ap-font-caption-1` / `--ap-lh-caption-1` / `--ap-fw-caption-1` | `12px` | `16px` | `400` | 歌手名、时间戳、筛选胶囊、形态缩略图名称 |
| `--ap-font-caption-2` / `--ap-lh-caption-2` / `--ap-fw-caption-2` | `11px` | `13px` | `500` | 常规最小可读标签、音源/音质徽标、移动端底部导航文字 |
| `--ap-font-micro` / `--ap-lh-micro` / `--ap-fw-micro` | `10px` | `12px` | `500` | 极端紧凑角标绝对下限兜底（仅兜底，常规优先用 `11px`） |

---

### 2. 对比度与文本层级（Color & Contrast）

* **量化红线**：正文 `≥ 4.5:1`、大字（`≥ 24px` 或 `≥ 18.66px` 加粗）`≥ 3:1`、深色背景小字（`11–13px`）争取 `≥ 7:1`（AAA）。
* **次级文字基准**：锚定 Apple Dark Mode `rgba(235, 235, 245, 0.6)` 档。

| 令牌名 | 具体值 | 相对 `#070811` 对比度口径 | 用途与边界 |
|---|---|---|---|
| `--ap-text-primary` | `rgba(248, 248, 255, 0.96)` | `~17.8:1`（远超 7:1） | 主标题、歌名、正文、高亮激活态文字 |
| `--ap-text-secondary` | `rgba(235, 235, 245, 0.60)` | `~7.0:1`（满足 ≥4.5:1 且逼近 7:1） | 次级文字、歌手名、元数据、非激活导航项 |
| `--ap-text-tertiary` | `rgba(235, 235, 245, 0.45)` | 辅助提示档 | **仅用于**输入框占位符、禁用态或极低权重分隔说明，**不得用于正文** |
| `--ap-surface-stage` | `#070811` | 粒子舞台深空基准底 | 全局舞台背景 |
| `--ap-surface-card` | `rgba(18, 20, 34, 0.88)` | 内容层实底 | 封面卡、曲目项、内容卡片（不用玻璃） |
| `--ap-surface-elevated` | `rgba(24, 27, 44, 0.92)` | 内容层抬升底 | 悬浮态卡片、二级容器 |

---

### 3. 触摸与指针目标（Hit Targets）

| 令牌名 | 具体值 | 适用范围 |
|---|---|---|
| `--ap-hit-mobile` | `44px` | 移动端（`≤ 768px`）所有按钮、底部导航 Tab、图标触发器最小宽高（`≥ 44px × 44px`） |
| `--ap-hit-desktop` | `28px` | 桌面端所有按钮、菜单触发器、切换控件最小宽高（`≥ 28px × 28px`） |

---

### 4. 圆角四档（Corner Radius）

收敛软件现有 22 种圆角至严格四档，遵循同心圆角纪律 `R_inner = max(0, R_outer - P)`：

| 令牌名 | 具体值 | 用途 |
|---|---:|---|
| `--ap-radius-control` | `12px` | 控件档：按钮、输入框、菜单项、封面内框、形态缩略图 |
| `--ap-radius-card` | `16px` | 卡片档：封面卡、形态网格单项卡片、官网功能/更新卡片 |
| `--ap-radius-panel` | `24px` | 面板档：形态抽屉、「更多」浮层、移动端底部抽屉（Bottom Sheet） |
| `--ap-radius-pill` | `999px` | 胶囊档：顶栏胶囊、当前形态胶囊、音源/音质标签、主下载 CTA |

---

### 5. 液态玻璃两档（Liquid Glass — 仅功能层）

**硬性纪律**：只做功能层（顶栏、播放条、抽屉、移动端底部导航），**内容层禁用、绝不叠玻璃**；文字/标签覆盖亮色封面或高亮粒子区时，必须加 `35%` 暗化衬底（`--ap-scrim-bright: rgba(8, 10, 18, 0.35)`）。

| 档位 | 适用组件 | `blur` 令牌与值 | 背景色令牌与值 | 边框令牌与值 | 阴影令牌与值 |
|---|---|---|---|---|---|
| **档位 1：常驻功能条** | 顶栏、底部播放条、移动端底部导航、官网悬浮导航 | `--ap-glass-bar-blur`: `saturate(180%) blur(20px)` | `--ap-glass-bar-bg`: `rgba(14, 16, 28, 0.62)` | `--ap-glass-bar-border`: `1px solid rgba(255, 255, 255, 0.12)` | `--ap-glass-bar-shadow`: `0 8px 28px rgba(0, 0, 0, 0.36)` |
| **档位 2：浮层与抽屉** | 形态抽屉、「更多」菜单浮层、移动端 Bottom Sheet | `--ap-glass-drawer-blur`: `saturate(190%) blur(28px)` | `--ap-glass-drawer-bg`: `rgba(12, 14, 26, 0.78)` | `--ap-glass-drawer-border`: `1px solid rgba(255, 255, 255, 0.16)` | `--ap-glass-drawer-shadow`: `0 24px 64px rgba(0, 0, 0, 0.55)` |
| **亮内容暗化衬底** | 亮封面上的音质/来源标签、粒子上文字安全区底 | 无模糊 | `--ap-scrim-bright`: `rgba(8, 10, 18, 0.35)` | `1px solid var(--ap-border-subtle)` | 按需 |

---

### 6. 间距体系（Spacing Scale）

严格 4pt 网格：`4 / 8 / 12 / 16 / 24 / 32`。

| 令牌名 | 具体值 | 典型用法 |
|---|---:|---|
| `--ap-space-1` | `4px` | 图标与文字微距、紧凑标签内距 |
| `--ap-space-2` | `8px` | 控件组间隙、按钮行内间距、紧凑列表内距 |
| `--ap-space-3` | `12px` | 卡片内边距、顶栏模块间距、面板到控件同心内距（`24 - 12 = 12`） |
| `--ap-space-4` | `16px` | 抽屉标准内边距、移动端页面安全边距、单列卡片垂直间隙 |
| `--ap-space-5` | `24px` | 区块上下留白、桌面大模块分隔 |
| `--ap-space-6` | `32px` | 章节间距、首屏安全区呼吸留白 |

---

### 7. 品牌强调渐变（Accent Gradient）

| 令牌名 | 具体值 |
|---|---|
| `--ap-accent-purple` | `#7c6cff` |
| `--ap-accent-pink` | `#ff5c8a` |
| `--ap-accent-orange` | `#ffb35c` |
| `--ap-accent-gradient` | `linear-gradient(135deg, #7c6cff 0%, #ff5c8a 52%, #ffb35c 100%)` |
| `--ap-accent-glow` | `0 8px 28px rgba(124, 108, 255, 0.36), 0 2px 12px rgba(255, 92, 138, 0.24)` |

**使用纪律**：仅用于**主下载 CTA、当前激活形态胶囊、版本更新小圆点、关键进度高亮**；**禁止**大面积平铺在卡片背景、整栏背景或长段文字上，避免与粒子舞台抢戏。

---

### 8. `prefers-reduced-motion` 降级口径

* 常规态：`--ap-motion-fast: 160ms`、`--ap-motion-base: 280ms`、`--ap-motion-ease: cubic-bezier(0.22, 1, 0.36, 1)`。
* 当系统或浏览器启用 `@media (prefers-reduced-motion: reduce)` 时：
  1. `--ap-motion-fast` 与 `--ap-motion-base` 自动降级为 `0.01ms`；
  2. 禁用大幅位移/缩放动画，官网滚动叙事区块直接显隐（`opacity: 1; transform: none`）；
  3. 粒子舞台保留静态或极低频呼吸态，避免眩晕。

---

## 二、使用说明与架构关系

### 1. 如何引入（挂载阶段使用，本批不改 HTML）

在后续挂载阶段，`public/design-tokens.css` 须置于基础样式与覆盖层样式**之前**引入，确保所有样式均可消费 `--ap-*` 变量：

```html
<link rel="stylesheet" href="/design-tokens.css" />
<link rel="stylesheet" href="/styles.css" />
<link rel="stylesheet" href="/ui-revolution.css" />
```

### 2. 与现有 `public/ui-revolution.css` 的关系

* **单一事实来源**：`public/design-tokens.css` 是唯一权威的令牌定义源；变量前缀与 `public/ui-revolution.css` 同为 `--ap-*`，零冲突。
* **本批边界**：本批**不修改** `public/ui-revolution.css` 或 `website/ui-revolution.css`；后续批次再将覆盖层中的重复 `:root` 声明精简为直接引用 `public/design-tokens.css`。

### 3. 禁止用法（红线清单）

* **禁止**书写硬编码散乱字号（尤其是 `9px`、`9.5px`、`10.2px`、`10.5px`）或未归档圆角（如 `6px`、`10px`、`14px`、`18px`）。
* **禁止**在内容卡片、曲目列表项或官网介绍卡片上添加 `backdrop-filter`，**禁止**在玻璃顶栏/抽屉内再嵌套玻璃子元素。
* **禁止**用 `--ap-accent-gradient` 大面积铺底，或用 `--ap-text-tertiary` 承载正文与核心元信息。
* **禁止**绕过 `--ap-hit-mobile`（`44px`）与 `--ap-hit-desktop`（`28px`）放置过小的纯图标按钮。

---

## 三、量化验收方法（挂载后本地执行）

> 注：本批尚未挂载到 HTML，亦未进行浏览器视觉渲染验证；以下为挂载后在浏览器 / Electron DevTools 中的标准核对步骤。

1. **字阶核对**：
   * 在控制台运行 `window.__AETHER_UI_AUDIT__()`，断言 `sub11pxElements === 0`，且 `distinctFontSizes` 全部落在 `[34, 28, 22, 20, 17, 16, 15, 13, 12, 11]`（极端兜底仅允许 `10`，严禁 `9–10.5`）。
2. **对比度核对**：
   * 使用 Chrome DevTools Elements → Computed / Contrast Picker 抽检主文、次级文字及亮封面标签：确认正文 `≥ 4.5:1`、大字 `≥ 3:1`、深色小字争取 `≥ 7:1`、亮封面标签具备 `rgba(8, 10, 18, 0.35)` 衬底。
3. **触摸与指针目标核对**：
   * 分别在桌面默认窗（`1280×800`）与手机视口（`390×844` / `360×800`）运行 `window.__AETHER_UI_AUDIT__()` 与 `window.__AETHER_WEB_AUDIT__()`，断言 `undersizedTouchTargets === 0`（桌面 `≥ 28px`、移动 `≥ 44px`）。
4. **圆角与玻璃核对**：
   * 抽查可见卡片/控件/抽屉的 Computed `border-radius`，确认全部属于 `12px / 16px / 24px / 999px` 四档；核对 `nestedGlassLayers === 0` 且内容层 `backdrop-filter: none`。
5. **减弱动态效果核对**：
   * 在 DevTools Rendering 中勾选 `Emulate CSS media feature prefers-reduced-motion: reduce`，确认 `--ap-motion-fast` 与 `--ap-motion-base` 计算值为 `0.01ms` 且页面无卡在隐藏态的元素。
