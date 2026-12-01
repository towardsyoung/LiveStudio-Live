# LiveStudio Live 前端与 UI 规范

> 本文档为本仓库的权威 UI/UX 与前端工程约定。任何 AI 或开发者修改 `index.html`、`style.css`、`app.js`、`interaction.js`、`audience.js` 或 `recorder.js` 时，必须严格遵守以下规则。

---

## 1. 技术栈与核心约束

- **零构建原生架构**：前端采用原生 HTML5 / CSS3 / Vanilla ES6+，禁止引入前端框架、预处理器或打包工具；新增样式和逻辑直接沿用现有文件结构，严禁添加前端构建步骤。
- **禁止全局通配符重置**：不要编写 `* { ... }` 全局重置样式，使用元素类型选择器集中管理（参见 `style.css` 顶部重置段）。
- **保持工作台单一入口文件**：静态前端资源白名单在 `server/index.mjs` 的 `frontend` 集合中显式声明；若新增顶级前端文件，必须同步评估服务端路由白名单与测试覆盖。

---

## 2. 不可破坏的功能与录制红线

1. **严禁修改 `#room` 直播间内部布局与比例**
   - `recorder.js` 通过 `getBoundingClientRect()` 与 `getComputedStyle()` 在 `720×1280` Canvas 上逐节点合成直播间画面和音频；`app.js` 的「竖屏输出」弹窗同样依赖 `#video` 与固定比例输出。
   - `style.css` 中 `Livestream Room Inner Viewport (Preserved for 720x1280 Canvas Recorder!)` 区块（`.room` 及其子元素）为受保护样式，**未经专门录制回归验收禁止改动**。
2. **保护关键 DOM ID 与直接文本节点**
   - `app.js` 和 `interaction.js` 通过 `$('id')` 直接访问控件。重构任何区域布局时，必须完整保留既有元素的 `id`、`data-*` 属性与表单属性。
   - `#live-mode`、`#live-state` 等状态胶囊会由 `interaction.js` 直接覆写 `textContent`；其状态指示圆点必须通过 CSS `::before` 绘制，**禁止在标签内部嵌套子元素**。
3. **图标契约**
   - 所有 `[data-icon]` 或 `icon(name)` 调用必须在 `app.js` 顶部的 `paths` 映射表中具备有效 SVG path 字符串，避免出现运行时 `<path> attribute d: "undefined"` 报错。

---

## 3. 视觉基调与 CSS Tokens

产品视觉定位为 **专业直播导播控制室（Broadcast Studio Workbench）**，以低噪点、高信息辨识度和双主题一致性为原则：

- **统一引用 `:root` 设计令牌，禁止散落硬编码色值**：
  - 表面层级：`--bg-page`（画布底色，亮 `#eef2f5` / 暗 `#0a0e12`）、`--bg-surface`（卡片主体，亮 `#ffffff` / 暗 `#131920`）、`--bg-subtle`（内嵌槽/悬停，亮 `#f7f9fb` / 暗 `#182028`）、`--bg-muted`（次级底/禁用态，亮 `#e9eff4` / 暗 `#1f2934`）、`--bg-stage`（监视器舞台暗底）。
  - 品牌与语义色：`--accent`（导播青绿，亮 `#0c866e` / 暗 `#2fd4b1`）、`--accent-soft`、`--accent-text`、`--danger`、`--warning`。
  - 边框与圆角：`--border`、`--border-strong`；`--radius-sm`（7px）、`--radius-md`（10px）、`--radius-lg`（14px）。
- **双主题适配**：同时维护 `@media (prefers-color-scheme: dark)` 降级与 `light-dark()`，并保持 `:root:has(> head > meta[name="color-scheme"][content="..."])` 手动主题切换联动。
- **混色色彩空间**：动态派生半透明边框、微背景或悬停态时，必须使用 `color-mix(in oklab, ...)`，避免使用 `in srgb` 或 `in oklch`（后者在低彩度中性色混合时容易出现色相偏移）。

---

## 4. 布局秩序与响应式规范

1. **顶部导航栏（`.topbar`，固定高度 `56px`）**
   - 保持单行紧凑：左侧品牌标识、中部 4 个主视图标签、右侧全局状态与全局操作（服务状态胶囊、主题切换、`竖屏输出`）。
   - **禁止向顶栏堆砌局部视图入口或冗余按钮**；所有视图在 `1440×900` 与 `1024×768` 视口下必须完整显示、无裁切、无横向滚动条。
2. **标签切换复位滚动位置**
   - 通过 `switchTab(tab)` 切换主标签时，必须调用 `window.scrollTo(0, 0)`，防止从长页面切换后停留在中部滚动偏移位置。
3. **防止拉伸变形与大面积空白**
   - **多卡并排网格**：卡片内部包含可展开折叠面板时（如「互动规则 → 基础观众互动响应」`.event-grid`），Grid 容器**必须设置 `align-items: start`**，防止展开一张卡片时同行其余卡片被强行拉长产生大片空白。
   - **左右分栏平衡**：非固定视口高度的左右双栏页面（如「实时互动 → .live-workspace」）**必须设置 `align-items: start`**，并按功能域均衡分配左右高度（左侧 `.live-main` 放置「事件时间线」+ 并排的「独立调试 / Chrome 输出」，右侧 `.live-side` 放置「语义匹配模型设置」+「高频未命中问法」），避免一侧被拉出巨型空洞。
4. **「工作台」首屏与监视器控制**
   - 桌面端（`>= 960px`）`.workspace` 保持 `calc(100dvh - var(--topbar-h) - 36px)` 单屏不滚动结构，`.stage` 使用暗色导播取景底纹烘托 9:16 竖屏画面；监视器默认仅播放纯净原始视频（`#room` 默认不加 `.is-simulated`，通过 `#room:not(.is-simulated) > :not(video)` 隐藏模拟层并保持录制所见即所录），通过监视器底栏右侧 `.tool-pill` 按钮 `#toggle-sim`（「模拟直播」）与 `#enlarge`（「观众视角」）控制模拟界面开关与全屏查看（非模拟态全屏时显示 `#exit-view` 退出按钮）。

---

## 5. 组件、表单与竖屏素材规范

1. **按钮层级体系**
   - `.btn-primary`：当前区块唯一主操作（如 `保存模型设置`、`启用自动插播`、`＋ 添加弹幕规则`、`导入视频`）。
   - `.btn-secondary`：常规次级操作；卡片内部或紧凑行内搭配 `.btn-sm`（高度 `28px`）。
   - `.chip-btn`：快捷测试/场景触发胶囊（带状态圆点与圆角边框），禁止用无边框的 `.text-btn` 充当场景触发器或状态切换开关。
   - `.text-btn.danger`：低干扰破坏性操作（如 `删除`、`忽略`、`清空`）。
   - **语义要求**：所有不提交表单的按钮**必须显式声明 `type="button"`**。
2. **表单与标签绑定**
   - 紧凑同行参数（如冷却秒数、累计点赞数）必须使用 `<label class="inline-field"><span>...</span><input></label>` 包裹，**禁止将裸文本直接拼在 `<input>` 前**，杜绝标签与输入框被折断成两行。
   - 多字段面板（如「语义匹配模型设置」）采用 `.model-form-grid`（两列栅格，对较长下拉框所在列分配更宽比例如 `1.35fr 1fr`），将保存配置与测试路由条清晰分层，严禁将所有操作按钮拉成 100% 卡片通栏巨型条。
   - 「高频未命中问法」等带列表刷新能力的卡片，刷新按钮统一放在 `.live-card-head` 标题栏右侧，条目使用 `.miss-item`。
3. **原生折叠面板（`<details>`）**
   - 禁止在 `<summary>` 内放置 `<h1>`–`<h6>` 标题标签。
   - 切片池与长列表设置统一使用 `.pool-disclosure` / `.scripts-disclosure` 类（自定义旋转指示箭头 + `details::details-content` 渐进增强动画 + `@media (prefers-reduced-motion: no-preference)` 保护）。
   - 「弹幕关键词路由」中「回应意图与适用场景」输入框需独占列宽整行，下方再接折叠切片池，保证占位文字完整不被截断。
4. **9:16 竖屏素材展示**
   - 「素材库」封面 `.media-thumb-btn` 必须使用竖向人像比例（`aspect-ratio: 3 / 4`，`object-fit: cover; object-position: 50% 20%`）搭配底部暗渐变遮罩，避免横屏裁切丢失人物姿态与服装识别度。
   - 待机轮播池与切片池选项中，带括号时长的素材名称通过 `splitClipLabel(name)` 拆分为主名称与副时长展示，避免括号在行尾折断。

---

## 6. 无障碍与交付验收底线

- **焦点与动效**：仅通过 `:focus-visible` 呈现焦点轮廓；所有动画与过渡需尊重 `prefers-reduced-motion`；重要状态变化使用 `role="status"` 或 `aria-live`。
- **代码改动后的必检清单**：
  1. 运行 `npm test`，确保全部测试通过。
  2. 访问本地工作台（默认 `http://127.0.0.1:8000`），分别在 `1440×900`（浅色与深色模式）及 `1024×768` 视口下检查全部 4 个视图（工作台、实时互动、互动规则、素材库）及展开折叠态。
  3. 确认页面**无横向滚动条/元素裁切**、**浏览器 Console 零报错**。
