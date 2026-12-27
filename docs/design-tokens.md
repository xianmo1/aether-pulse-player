# Aether Pulse Player — 设计令牌总表 (`docs/design-tokens.md`)

> 适用范围：Aether Pulse Player 软件端（`public/`）与官网（`website/`）UI 革新测试版（`ui-revolution-test`）。  
> 对应样式变量文件：`public/design-tokens.css`（一一映射，当前暂未挂载至 `index.html`）。  
> 约束红线：仅规范布局与视觉纪律，不新增功能入口；保留星尘底、极光光晕、液态玻璃（功能层）、封面辉光倒影、粒子歌词光晕及 `prefers-reduced-motion` 降级。

---

## 1. 字阶与行高（Typography Scale）

**来源与口径**：Apple HIG 动态字阶（`apple-design-skill` 量化标准），清除软件现有 21 种散乱字号及 44 处小于 11px 的字值。

* **桌面正文基准**：`13px / 18px`
* **绝对最小字号下限**：`10px`（仅极端空间受限的纯辅助角标兜底，常规最小为 `11px`）
* **禁用区间**：严禁使用 `9px–10.5px` 散值（如 `9px`、`9.5px`、`10.2px`、`10.5px`）

| 令牌名（字号 / 行高） | 字号 | 行高 | 建议字重 | 来源 | 典型用法 |
|---|---:|---:|---:|---|---|
| `--font-large-title` / `--font-lh-large-title` | `34px` | `41px` | `700` | Apple HIG Large Title | 移动端主页面标题、官网小屏主标题 |
| `--font-title-1` / `--font-lh-title-1` | `28px` | `34px` | `700` | Apple HIG Title 1 | 模块一级标题、全屏播放页主歌名 |
| `--font-title-2` / `--font-lh-title-2` | `22px` | `28px` | `600` | Apple HIG Title 2 | 弹窗/抽屉主标题、分组大标题 |
| `--font-title-3` / `--font-lh-title-3` | `20px` | `25px` | `600` | Apple HIG Title 3 | 卡片主标题、封面卡歌名 |
| `--font-headline` / `--font-lh-headline` | `17px` | `22px` | `600` | Apple HIG Headline | 移动端正文强调、重要控件标题 |
| `--font-callout` / `--font-lh-callout` | `16px` | `21px` | `500` | Apple HIG Callout | 官网副标题、引导说明段落 |
| `--font-subhead` / `--font-lh-subhead` | `15px` | `20px` | `500` | Apple HIG Subhead | 次级标题、主按钮文案 |
| `--font-body` / `--font-lh-body` | `13px` | `18px` | `400` | Apple HIG macOS Body | **桌面端默认正文**、列表项、常规按钮 |
| `--font-caption-1` / `--font-lh-caption-1` | `12px` | `16px` | `400` | Apple HIG Caption 1 | 歌手名、时间戳、筛选胶囊、形态网格名称 |
| `--font-caption-2` / `--font-lh-caption-2` | `11px` | `13px` | `500` | Apple HIG Caption 2 | 常规最小辅助信息、音源/音质标签、底部导航文字 |
| `--font-micro-floor` / `--font-lh-micro-floor` | `10px` | `12px` | `500` | HIG 绝对下限兜底 | 仅用于极端紧凑徽标兜底；禁止出现 `9–10.5px` 散值 |

---

## 2. 色彩与对比度（Color & Contrast）

**来源与口径**：WCAG 2.1 AA/AAA + Apple Dark Mode 语义层级。

* **正文对比度**：`≥ 4.5:1`
* **大字（≥18pt / 24px 或 ≥14pt / 18.66px 加粗）**：`≥ 3:1`
* **深色背景小字（11–13px）**：争取 `≥ 7:1`（AAA 级可读性）
* **次级文字基准**：`rgba(235, 235, 245, 0.6)`

| 令牌名 | 令牌值 | 来源 | 对比度目标与用法 |
|---|---|---|---|
| `--color-surface-stage` | `#070811` | Aether 粒子舞台深空底色 | 全局舞台画布底色，最大化粒子与辉光层次 |
| `--color-surface-card` | `rgba(18, 20, 34, 0.88)` | Dark Mode 内容层表面 | 封面卡、曲目卡、内容列表底色（**禁止叠加液态玻璃**） |
| `--color-surface-elevated` | `rgba(24, 27, 44, 0.92)` | Dark Mode 抬升层 | 卡片悬浮态、二级分组容器 |
| `--color-text-primary` | `rgba(248, 248, 255, 0.96)` | WCAG AAA 深色主文 | 主标题、歌名、正文（相对 `#070811` 对比度远超 7:1） |
| `--color-text-secondary` | `rgba(235, 235, 245, 0.6)` | Apple Dark Secondary Label | 次级文字、歌手名、元数据、非激活导航项（≥4.5:1） |
| `--color-text-tertiary` | `rgba(235, 235, 245, 0.45)` | Apple Dark Tertiary Label | 仅用于占位提示或禁用态，不用于关键可读正文 |
| `--color-border-subtle` | `rgba(255, 255, 255, 0.11)` | Dark Mode 细分隔线 | 卡片与功能层描边 |
| `--color-border-strong` | `rgba(255, 255, 255, 0.18)` | 交互高亮描边 | 悬浮态、聚焦态边框 |

---

## 3. 触摸与指针目标（Touch & Pointer Targets）

**来源与口径**：Apple HIG iOS / macOS 交互热区规范。

| 令牌名 | 令牌值 | 来源 | 用法 |
|---|---|---|---|
| `--hit-mobile` | `44px` | Apple HIG iOS Touch Target | 移动端（`≤ 768px`）所有按钮、导航 Tab、图标控件的最小宽高 |
| `--hit-desktop` | `28px` | Apple HIG macOS Pointer Target | 桌面端所有按钮、菜单触发器、切换控件的最小宽高 |

---

## 4. 圆角体系与同心公式（Corner Radius & Concentricity）

**来源与口径**：收敛软件现有 22 种散乱圆角为严格四档，并遵循 Apple HIG 同心圆角公式。

### 同心圆角公式
$$R_{\text{inner}} = \max(0,\; R_{\text{outer}} - P_{\text{padding}})$$

* **示例 1**：外层面板 `24px` + 内边距 `12px` → 内嵌控件圆角 `24 - 12 = 12px`（精确命中 `--radius-control`）。
* **示例 2**：外层卡片 `16px` + 内边距 `4px` → 内嵌封面/按钮圆角 `16 - 4 = 12px`。
* **示例 3**：外层面板 `24px` + 内边距 `8px` → 内嵌子卡片圆角 `24 - 8 = 16px`（精确命中 `--radius-card`）。

| 令牌名 | 令牌值 | 来源 | 用法 |
|---|---:|---|---|
| `--radius-control` | `12px` | 四档圆角 · 控件档 | 按钮、输入框、菜单项、封面内框、形态缩略图 |
| `--radius-card` | `16px` | 四档圆角 · 卡片档 | 封面卡、形态网格单项卡片、官网功能/更新卡片 |
| `--radius-panel` | `24px` | 四档圆角 · 面板档 | 形态抽屉、更多菜单浮层、移动端底部弹窗（Bottom Sheet） |
| `--radius-pill` | `999px` | 四档圆角 · 胶囊档 | 顶栏胶囊按钮、当前形态胶囊、音源/音质标签、主下载 CTA |

---

## 5. 间距体系（Spacing Scale）

**来源与口径**：4pt 网格基准（`4 / 8 / 12 / 16 / 24 / 32`）。

| 令牌名 | 令牌值 | 来源 | 用法 |
|---|---:|---|---|
| `--space-1` | `4px` | 4pt Grid ×1 | 图标与文字微距、紧凑标签内距、同心微边距 |
| `--space-2` | `8px` | 4pt Grid ×2 | 控件组间距、列表项内距、按钮横向间隙 |
| `--space-3` | `12px` | 4pt Grid ×3 | 卡片内边距、顶栏模块间距、面板到控件的同心内距 |
| `--space-4` | `16px` | 4pt Grid ×4 | 抽屉/弹窗标准内边距、移动端安全边距、单列卡片间隙 |
| `--space-5` | `24px` | 4pt Grid ×6 | 区块内上下留白、桌面大模块分隔 |
| `--space-6` | `32px` | 4pt Grid ×8 | 章节间距、首屏安全区呼吸留白 |

---

## 6. 液态玻璃（Liquid Glass — 两档，仅功能层）

**来源与口径**：Apple Liquid Glass 分层纪律——**只做功能层，内容层不用、绝不叠玻璃**。

* **允许使用玻璃的组件**：顶栏、底部播放条、底部导航栏、形态抽屉、「更多」浮层。
* **禁止使用玻璃的区域**：封面卡主体、歌单/队列列表项、官网功能/下载卡片；禁止在玻璃容器内再嵌套带 `backdrop-filter` 的子元素。
* **亮内容保护**：当文字或标签覆盖在亮色封面或高亮粒子区上时，必须叠加 `35%` 暗化衬底（`--glass-scrim-bright`）。

| 令牌名 | 令牌值 | 来源 | 用法 |
|---|---|---|---|
| `--glass-bar-bg` | `rgba(14, 16, 28, 0.62)` | 液态玻璃 · 档位 1（常驻条） | 顶栏、底部播放条、移动端底部导航、官网悬浮导航背景 |
| `--glass-bar-blur` | `saturate(180%) blur(20px)` | 液态玻璃 · 档位 1（常驻条） | 常驻功能条 `backdrop-filter` |
| `--glass-bar-border` | `rgba(255, 255, 255, 0.12)` | 液态玻璃 · 档位 1（常驻条） | 常驻功能条高光细边 |
| `--glass-drawer-bg` | `rgba(12, 14, 26, 0.78)` | 液态玻璃 · 档位 2（抽屉/浮层） | 形态抽屉、更多菜单浮层、移动端 Bottom Sheet 背景 |
| `--glass-drawer-blur` | `saturate(190%) blur(28px)` | 液态玻璃 · 档位 2（抽屉/浮层） | 抽屉/浮层 `backdrop-filter`（更高遮蔽度保可读） |
| `--glass-drawer-border` | `rgba(255, 255, 255, 0.16)` | 液态玻璃 · 档位 2（抽屉/浮层） | 抽屉/浮层边缘反射线 |
| `--glass-scrim-bright` | `rgba(8, 10, 18, 0.35)` | 亮内容 35% 暗化衬底 | 亮色封面标签衬底、官网文字安全区基础暗化层 |

---

## 7. 品牌强调渐变与动效（Accent Gradient & Motion）

**来源与口径**：Aether Pulse 核心视觉识别（紫 → 粉 → 橙三段能量渐变）。

| 令牌名 | 令牌值 | 来源 | 用法 |
|---|---|---|---|
| `--accent-purple` | `#7c6cff` | 品牌主色 · 紫 | 选中态边框、主辉光起色、音频脉冲主色 |
| `--accent-pink` | `#ff5c8a` | 品牌过渡色 · 粉 | 渐变中段、版本小圆点光晕、激活高亮 |
| `--accent-orange` | `#ffb35c` | 品牌暖色 · 橙 | 渐变尾段、官网暖色章节呼应 |
| `--accent-gradient` | `linear-gradient(135deg, #7c6cff 0%, #ff5c8a 52%, #ffb35c 100%)` | 品牌主渐变 | 主下载 CTA、当前形态激活胶囊、版本提示小圆点 |
| `--accent-glow` | `0 8px 28px rgba(124, 108, 255, 0.36), 0 2px 12px rgba(255, 92, 138, 0.24)` | 品牌辉光 | 主按钮与核心激活态外发光 |
| `--motion-fast` / `--motion-base` | `160ms` / `280ms` | 微交互节奏 | 控件悬浮、抽屉开合；在 `prefers-reduced-motion: reduce` 下统一降级为 `0.01ms` |
