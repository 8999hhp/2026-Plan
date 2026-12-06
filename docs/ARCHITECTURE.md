# 架构设计 · PROJETOS 2026

> 本文是整个项目的「规划总图」：技术选型、目录树、每个文件的职责、URL 设计、数据流，
> 以及从本地开发 → GitHub 版本备份 → 云主机上线这三个阶段的衔接方式。

---

## 1. 需求还原

- 素材：5 张葡萄牙语「2026 项目规划」图，采用**文件夹标签 / 纸张**视觉语言。
- 目标：一个「2026 四个季度计划」网站，**首页点击进入四个季度页面**。
- 后续要求（v0.2.0）：首页严格 1:1 还原封面原图、不增加任何额外可见元素；每一页增加「修改标题文字 / 删除或插入图片」功能。
- 工作流：
  1. 先在本地文件夹写；
  2. 用 git 管理并推送到 GitHub 仓库做版本备份；
  3. 满意后配置到已装 nginx 的云主机，对所有人开放访问。

素材里的 `01 / 02 / 03 / 04` 与「四个季度」一一对应，这是本项目的核心信息架构：

| 标签 | 季度 | 月份 | 原项目名 | 中文定位 | 主色 |
|---|---|---|---|---|---|
| 01 | Q1 | 1–3 月 | CLUBE P.A. · Páginas Amarelas | 以「作者」为主线的读书俱乐部 | 黄 `#E4CE82` |
| 02 | Q2 | 4–6 月 | BINGO 2026 | 16 格阅读类型挑战 | 蓝 `#8CB0C6` |
| 03 | Q3 | 7–9 月 | SCINTILLA · Desafio de Leitura | 多元背景阅读旅程 | 粉 `#EAC7CE` |
| 04 | Q4 | 10–12 月 | CAPAS LIVROS | 封面设计服务与作品集 | 紫 `#B995B9` |
| 封面 | 首页 | 全年 | PROJETOS 2026 | 总览与导航 | 绿 `#B6C67F` |

---

## 2. 技术选型：纯静态站点（HTML + CSS + JS，零依赖）

| 决策 | 选择 | 理由 |
|---|---|---|
| 渲染方式 | 静态 HTML，每页一个 `.html` | nginx 直接托管，无需 Node/运行时，零构建、零服务器成本 |
| 框架 | 不使用 React/Vue/Next | 只有 5 个页面 + 少量交互，引入框架会增加构建链与部署复杂度 |
| 样式 | 原生 CSS + CSS 变量 | 主题色集中管理，改一处即可换季配色 |
| 交互 | 原生 JS（约 100 行） | 勾选待办、进度条、localStorage 保存，不需要库 |
| 模板复用 | **每页复制公共 header/footer**，不做 JS 注入 | 关键取舍：本地双击 `file://` 打开时 `fetch()` 会被 CORS 拦截，JS 拼模板会白屏；复制几行 HTML 换来「双击即可预览」 |
| 字体 | 系统字体栈（Georgia / 微软雅黑等） | 不依赖 Google Fonts CDN，离线与国内网络都可用 |
| 纸纹 | CSS 渐变 + 内联 SVG 噪点 | 不额外引入图片，保留素材的手账质感 |
| 数据 | `localStorage` | 无需后端/数据库即可保存勾选进度与页面编辑内容；纯前端，nginx 只负责发文件 |
| 页面编辑 | `?edit=1` + `assets/js/editor.js` | 每页可改标题、删图、插图；平时不渲染任何控件，首页因此能严格保持原图一致 |

**结论：整个网站就是一堆文件。** 本地开发、GitHub 备份、云主机上线三个环节操作的是同一份文件，
不需要「打包」「编译」「环境变量」，这是本方案最重要的简化。

---

## 3. 完整目录树与文件职责

```
projetos-2026/                      ← git 仓库根，也是 nginx 的 root
├── .git/                           ← git 元数据（自动生成，不手动编辑）
├── .gitignore                      ← 忽略系统垃圾文件、编辑器缓存、日志、密钥
├── .gitattributes                  ← 统一 LF 换行、图片按二进制处理（防止 Windows CRLF 破坏 .sh）
├── README.md                       ← 项目总览 / 快速开始 / 三阶段流程索引
├── CHANGELOG.md                    ← 版本记录，与 git tag 对应
│
├── docs/                           ← 规划与运维文档（不参与网页渲染）
│   ├── ARCHITECTURE.md             ← 本文件：架构、目录树、技术取舍
│   ├── CONTENT.md                  ← 素材原文↔季度内容对照、文案来源、待确认项
│   ├── GIT-GITHUB.md               ← git 日常操作 + GitHub 备份的三种认证方式
│   └── DEPLOY.md                   ← 云主机 nginx 上线手册（含 HTTPS、更新流程）
│
├── nginx/
│   └── projetos-2026.conf          ← nginx server block 配置示例（复制即用）
│
├── scripts/
│   ├── serve.sh                    ← 本地预览：python http.server 起 8000 端口
│   ├── push-github.sh              ← 配置 remote 并推送（传入仓库地址即可）
│   └── deploy.sh                   ← 在云主机上执行：git pull + 权限修正 + nginx reload
│
├── assets/                         ← 所有静态资源
│   ├── css/
│   │   ├── base.css                ← CSS 变量、重置、排版、按钮/标签/纸张组件、动效
│   │   ├── pages.css               ← 首页纯海报（热区定位）、季度页布局、响应式
│   │   └── editor.css              ← 编辑模式工具条、标题覆盖层、图片删除按钮
│   ├── js/
│   │   ├── app.js                  ← 待办勾选、进度条、localStorage 读写
│   │   └── editor.js               ← 标题编辑、图片删除/插入、编辑模式切换
│   ├── img/                        ← 5 张素材图（已改成语义化 ASCII 文件名）
│   │   ├── cover-projetos-2026.jpg ← 原「…✨.jpg」绿色封面 → 首页
│   │   ├── q1-clube-pa.jpg         ← 原「…✨ (4).jpg」黄色 → Q1
│   │   ├── q2-bingo-2026.jpg       ← 原「…✨ (1).jpg」蓝色 → Q2
│   │   ├── q3-scintilla.jpg        ← 原「…✨ (2).jpg」粉色 → Q3
│   │   └── q4-capas-livros.jpg     ← 原「…✨ (3).jpg」紫色 → Q4
│   └── favicon.svg                 ← 文件夹造型的站点图标
│
├── index.html                      ← 首页：原图 1:1 呈现 + 透明点击热区（零额外可见元素）
├── q1/index.html                   ← Q1 CLUBE P.A.（1–3 月）
├── q2/index.html                   ← Q2 BINGO 2026（4–6 月），含 4×4 可勾选卡片
├── q3/index.html                   ← Q3 SCINTILLA（7–9 月）
├── q4/index.html                   ← Q4 CAPAS LIVROS（10–12 月）
└── 404.html                        ← 自定义 404，nginx 中通过 error_page 指向
```

### 为什么季度页用 `q1/index.html` 而不是 `q1.html`

URL 更干净：`/q1/`、`/q2/`……，nginx 的 `try_files` 与目录索引天然配合；
同时相对路径 `../assets/...` 在 `file://` 双击预览时依然有效。

---

## 4. URL 与导航设计

| URL | 页面 | 说明 |
|---|---|---|
| `/` | 首页 | 素材原图 1:1 呈现，`01–04` 标签与色带为透明热区，点击进入对应季度；无任何额外文字、按钮或说明 |
| `/?edit=1`、`/q1/?edit=1` … | 编辑模式 | 唤出工具条，可改标题文字、删除/插入图片 |
| `/q1/` … `/q4/` | 季度页 | 顶部保留 `01 02 03 04` 标签导航，可横向跳转 |
| `/404.html` | 错误页 | 由 nginx `error_page 404` 指向 |

- 首页透明热区、季度页顶部标签、季度页底部「上一季 / 下一季」构成三条导航路径，任意页面都能到达任意季度。
- 编辑模式用查询参数 `?edit=1` 切换（或 `Ctrl / ⌘ + E`），不改变页面路径，退出后回到完全干净的页面。
- **所有站内链接使用相对路径**（`../assets/css/base.css`、`q2/`），
  因此既能在 `http://localhost:8000/` 预览，也能在 `https://你的域名/` 下工作，
  还能直接双击 `index.html` 用 `file://` 打开。

---

## 5. 视觉系统（还原素材）

CSS 变量集中在 `assets/css/base.css` 的 `:root`：

| 变量 | 值 | 用途 |
|---|---|---|
| `--c-cover` | `#B6C67F` | 首页绿 |
| `--c-q1` | `#E4CE82` | 01 黄 |
| `--c-q2` | `#8CB0C6` | 02 蓝 |
| `--c-q3` | `#EAC7CE` | 03 粉 |
| `--c-q4` | `#B995B9` | 04 紫 |
| `--c-ink` | `#4A3B32` | 正文深棕 |
| `--c-paper` | `#FCFBF7` | 纸张白 |
| `--c-navy` | `#3D4A72` | Scintilla 深蓝卡片 |

组件还原点：
- **文件夹标签**：顶部圆角矩形，当前项白色高亮，其余用各自主题色（`aria-current="page"` 同步）。
- **纸张卡片**：细边框 + 柔和阴影 + 回形针装饰（纯 CSS/SVG）。
- **标题**：衬线体（Georgia / Palatino），呼应素材中的 `PROJETOS` 大字。
- **动效**：hover 轻微抬升、入场淡入；`prefers-reduced-motion` 下关闭。
- **响应式**：季度页在宽屏为「素材图 + 规划内容」双栏，窄屏自动堆叠为单栏。

---

## 6. 数据流（唯一的「状态」）

```
用户勾选待办 / BINGO 格子
        │
        ▼
app.js 读取 data-group（q1…q4） + data-index
        │
        ▼
localStorage  key = "proj2026:<group>:<index>"  value = "1"/"0"
        │
        ▼
更新页内进度条 [data-progress-for]  ──►  首页读取同一份数据，显示四季度完成度
```

- 无后端、无账号、无数据库：进度只存在访问者自己的浏览器里（**本地个人计划**的用法）。
- 若将来要「多人共享进度」，需要引入后端/云数据库，届时再评估，当前架构不需要。
- 清空进度：浏览器控制台执行 `localStorage.clear()`，或站点页脚提供「重置本季度进度」按钮。

---

### 编辑层数据流

```
进入 ?edit=1 → editor.js 显示工具条 + 虚线可编辑文字
     ↓ 修改标题 / 删除图片 / 插入图片
localStorage  key = "proj2026:content:<page>"  值 = {titles, images, removed}
     ↓ 退出编辑（去掉 ?edit=1）
页面按存储内容渲染：改过的文字显示出来、删掉的图隐藏、新图追加在页面底部
```

- 首页的文字本就在图片里，所以 6 个标题槽位默认 `hidden`；**只有被改过的那一处**才显示同色圆角覆盖层，未改时首页 100% 是原图。
- 本地上传的图片会经 canvas 压缩（最长边 1200、JPEG 0.82）再存 base64，避免撑爆约 5MB 的存储上限；也可直接填图片 URL。
- 编辑内容只存在当前浏览器，换设备不共享；「重置本页」可一键清空。

## 7. 三个阶段如何衔接

```
阶段 A 本地开发                阶段 B GitHub 版本备份            阶段 C 云主机上线
─────────────────────         ─────────────────────────         ─────────────────────
projetos-2026/                git init / add / commit           云主机 git clone 同一仓库
  ├── 双击 index.html           git remote add origin …          到 /var/www/projetos-2026
  └── scripts/serve.sh          git push -u origin main          nginx 加载 .conf → root 指向该目录
        localhost:8000         （每次改动都是一次版本）           后续更新只需 git pull
```

**关键：GitHub 仓库就是本地与云主机之间的传输通道。**
云主机不需要 FTP、不需要 scp，只要 `git clone` 一次，之后 `scripts/deploy.sh` 一条命令完成发布。
这样「版本备份」和「上线」用的是同一套机制，不会出现「线上版本和仓库不一致」。

### 各阶段对应文件

| 阶段 | 用到的文件 |
|---|---|
| A | `index.html`、`q*/index.html`、`assets/**`（含 `editor.css` / `editor.js`）、`scripts/serve.sh` |
| B | `.gitignore`、`CHANGELOG.md`、`docs/GIT-GITHUB.md`、`scripts/push-github.sh` |
| C | `nginx/projetos-2026.conf`、`scripts/deploy.sh`、`docs/DEPLOY.md`、`404.html` |

---

## 8. 页面编辑层（v0.2.0）

| 项 | 说明 |
|---|---|
| 入口 | URL 加 `?edit=1`，或 `Ctrl / ⌘ + E`；季度页与 404 页页脚另有「✎ 编辑此页」 |
| 平时 | 不渲染任何编辑控件 —— 首页因此能严格 1:1 还原素材图 |
| 标题 | `[data-editable-title]`（季度页 h1、404 标题）与 `[data-title-slot]`（首页 6 处覆盖层） |
| 图片 | `[data-image-id]` 可删除/恢复；上传本地图或填 URL 插入，追加到 `[data-extra-images]` |
| 存储 | `localStorage` key `proj2026:content:<page>`，结构 `{titles, images, removed}`；支持「重置本页」 |
| 边界 | 纯前端、仅存本机浏览器；多人共享编辑需要后端，当前不做 |

首页热区按原图 736×920 的百分比定位（`.poster` 用 `aspect-ratio: 736/920`），
窗口缩放时热区始终贴合图上的标签；标签热区 `z-index` 高于色带热区，避免层叠歧义。

## 9. 后续可扩展方向（当前不做）

1. **多语言**：把中文文案抽到 `assets/js/i18n.json`，用 JS 切换中/葡；当前为「中文为主 + 葡语原名」双语呈现，无需切换。
2. **构建化**：页面增多后可引入静态站点生成器，但会破坏「双击即预览」，需权衡。
3. **CI 自动部署**：GitHub Actions 在 push 后 ssh 到云主机执行 `deploy.sh`；当前手动执行更简单可控。
4. **自定义域名 + HTTPS**：见 `docs/DEPLOY.md` 的 certbot 章节。
5. **进度云端同步**：需要后端，见第 6 节说明。
