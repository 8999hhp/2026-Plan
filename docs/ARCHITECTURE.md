# 架构设计 · PROJETOS 2026

> 本文是整个项目的「规划总图」：技术选型、目录树、每个文件的职责、URL 设计、数据流，
> 以及从本地开发 → GitHub 版本备份 → 云主机上线这三个阶段的衔接方式。

---

## 1. 需求还原

- 素材：5 张葡萄牙语「2026 项目规划」图，采用**文件夹标签 / 纸张**视觉语言。
- 目标：一个「2026 四个季度计划」网站，**首页点击进入四个季度页面**。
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
| 数据 | `localStorage` | 无需后端/数据库即可保存勾选进度与文字改动；纯前端，nginx 只负责发文件 |
| 文字编辑 | `assets/js/inline-edit.js` + `contenteditable` | **默认完全不启用**；点右下角 ✎ / `Ctrl/⌘+E` / `?edit=1` 进入编辑模式后才可点哪改哪；改动仅存本机浏览器 |
| 交互锁定 | 编辑模式内移除 `a[href]`、禁用勾选框 + `click`/`auxclick`/`keydown` 捕获拦截 | 双保险保证改字时不会误跳转或误触发按钮；退出编辑模式重载页面即自动恢复 |
| 季度名联动 | `assets/js/quarter-names.js` + `data-qname` | 季度名在 6 页共 50 处共享一个值；改一处全站同步，含 title/desc/alt；共享 key `proj2026:qnames` |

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
│   │   ├── base.css                ← CSS 变量、重置、排版、组件、动效、文字编辑态样式
│   │   └── pages.css               ← 首页与季度页的布局、响应式
│   ├── js/
│   │   ├── cloud-store.js          ← 【最先加载】拉取云端快照→注入业务脚本；劫持 localStorage 白名单键异步上传；降级与迁移
│   │   ├── app.js                  ← 标签高亮、待办勾选、进度条、localStorage 读写（暴露 bind/render/clearIndex）
│   │   ├── sections.js             ← 编辑模式内容模块增删：稳定 data-section-id、结构 store、新增/删除 UI
│   │   ├── checklist.js            ← 编辑模式清单增删：稳定 data-item-id、结构 store、新增/删除 UI
│   │   ├── inline-edit.js          ← 编辑模式开关、单击文字编辑、保存/恢复、导出改动 JSON（提交时派发 namechange）
│   │   └── quarter-names.js        ← 季度名全站联动：共享 store、同名位置同步、title/desc/alt 替换、跨页同步
│   ├── img/                        ← 5 张素材图（已改成语义化 ASCII 文件名）
│   │   ├── cover-projetos-2026.jpg ← 原「…✨.jpg」绿色封面 → 首页
│   │   ├── q1-clube-pa.jpg         ← 原「…✨ (4).jpg」黄色 → Q1
│   │   ├── q2-bingo-2026.jpg       ← 原「…✨ (1).jpg」蓝色 → Q2
│   │   ├── q3-scintilla.jpg        ← 原「…✨ (2).jpg」粉色 → Q3
│   │   └── q4-capas-livros.jpg     ← 原「…✨ (3).jpg」紫色 → Q4
│   └── favicon.svg                 ← 文件夹造型的站点图标
│
├── backend/                        ← 云端共享状态服务（v0.8.0 起）
│   ├── server.py                   ← 标准库 HTTP API：GET/POST /api/state，Redis 缓存旁路 + MySQL 写穿
│   ├── requirements.txt            ← pymysql、redis
│   ├── projetos-2026.service       ← systemd 单元模板
│   └── env.example                 ← 环境变量示例（真实密码放服务器 /etc，不入库）
│
├── index.html                      ← 首页：2026 总览 + 四个季度入口卡片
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
| `/` | 首页 | 四个季度入口，显示各季度实时完成度 |
| `/q1/` … `/q4/` | 季度页 | 顶部保留 `01 02 03 04` 标签导航，可横向跳转 |
| `/404.html` | 错误页 | 由 nginx `error_page 404` 指向 |
| `/?edit=1` | 编辑模式 | 右下角 ✎ 或 `Ctrl / ⌘ + E` 进入，跨页保持；此时链接 / 按钮 / 勾选全部停用，工具条可退出 |
| `/?export=1` | 导出 | 下载全部文字改动为 JSON，便于写回源文件并推送 |
| `/?reset=1`、`/?reset=all` | 重置 | 清空本页 / 全站文字改动后刷新 |

- 首页卡片、季度页顶部标签、季度页底部「上一季 / 下一季」构成三条导航路径，任意页面都能到达任意季度。
- 默认模式下文字单击照旧跳转 / 勾选，按钮照常执行；**编辑模式内所有链接、按钮、勾选一律停用**，
  此时 `Ctrl / ⌘ + 单击`、中键、键盘 `Enter` 也不会跳转，工具条自身按钮除外。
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

- v0.8.0 起引入云端共享（见下节）；localStorage 仍是前端唯一的读写接口，业务脚本无需感知后端。
- 清空进度：编辑模式下用「重置本季度进度」按钮（会同步删除云端对应键），或访问 `?reset=all`。

### 云端共享层（cloud-store.js + backend/server.py）

```
页面加载
  │
  ├─ cloud-store.js 最先执行：GET /api/state
  │      └─ nginx /api/ 反代 → Python：先查 Redis；未命中查 MySQL 并回填 Redis
  │      └─ 把快照写入 localStorage（云端为准；云端空则把本地历史迁移上云）
  │
  └─ 快照就绪后才依次注入 app.js → sections.js → checklist.js → inline-edit.js → quarter-names.js
         （保证这些模块初始化时读到的已是云端数据，脚本顺序约束不变）

用户改动（文字 / 季度名 / 清单 / 勾选）
  │  各业务脚本照常写 localStorage
  ▼
cloud-store.js 劫持 Storage.prototype 的白名单键写入
  │  防抖 350ms → POST /api/state { ops: { key: value|null } }
  │  页面卸载用 sendBeacon 兜底（保证 reset 立即跳转时也能上传删除）
  ▼
Python：逐键合并 → 更新 MySQL（版本 +1）→ 刷新 Redis；返回成功
```

- **逐键合并**而非整包覆盖：两人同时改不同键互不覆盖；同一键后写覆盖前写。
- **白名单**：只同步 `proj2026:text:` / `proj2026:items:` / `proj2026:q1:`~`q4:` / `proj2026:qnames` /
  `proj2026:qnames-history`；会话标记 `editMode` 与技术迁移标记 `sig-migrated` 不上云。
- **降级**：后端不可用时 `offline=true`，仍可本地编辑；恢复后刷新页面重新同步。
- 部署细节、库表与运维命令见 `docs/DEPLOY.md` 第 10 节。

### 编辑模式与文字编辑层（inline-edit.js）

```
默认（非编辑模式）
  → 不写 data-tx、不注册 click 拦截、不显示虚线提示
  → 点文字照旧跳转 / 勾选，页面与原版一致；仅右下角一个 ✎ 入口
     ↓ 点 ✎ / Ctrl（⌘）+ E / ?edit=1
进入编辑模式（sessionStorage 记住，跨页保持）
  → body.is-editing，遍历 body 取「最外层含文字」块写入 data-tx + 稳定签名
  → 移除所有 a[href]（备份到 data-edit-href）、禁用所有 checkbox / radio
  → 捕获阶段 click / auxclick / keydown 拦截全部链接、按钮、勾选（工具条自身放行）
  → 把文字块设为 contenteditable
     ↓ 输入文字，失焦或 Enter
sanitize(innerHTML) → 与默认值比对 → 写入 localStorage  proj2026:text:<page>
     ↓ 退出编辑 / 下次加载
按签名恢复 innerHTML；Ctrl/⌘+S 可导出全部改动 JSON 写回 HTML 源文件
```

- 两种模式都收集同一套编辑单元（只是默认不写 `data-tx` 属性），因此导出的 `selector` 与存储签名始终对得上。
- 只取最外层含文字的元素，保证编辑单元**互不嵌套**，恢复内容时不会破坏子节点引用。
- 签名由稳定 CSS 路径 hash + 同路径序号组成，不依赖会变化的文本内容（进度数字等动态文本已排除）；
  清单项路径在 `data-item-id` 处截断，所以增删前后项不会让其它已保存文字错位。
  首次加载会把旧版「路径 hash + 全局 DOM 序号」的签名迁移到新签名（一次性）。
- 已保存的改动在两种模式下都会显示；`?reset=1` / `?reset=all` 可清空。
- **交互锁定是双保险**：结构性移除 `href` + 禁用勾选框（连右键 / 中键等浏览器级行为也失效），
  事件层 `preventDefault` + `stopPropagation` 挡住点击与 `app.js` 的监听；
  工具条与导出下载的临时链接通过 `.edit-toolbar` / `[data-edit-ui]` 放行。
- 退出编辑模式会重新加载页面，`href` 与 `disabled` 由原始 HTML 自动恢复；
  这些临时属性不写入 `localStorage`，也不进入导出 JSON。
- 导出 JSON 里带 `selector` 与 `defaultHTML`，可据此把改动写回 HTML 并 `git push`，让云主机上的访客也看到。

### 模块增删层（sections.js）

```
页面加载：cloud-store 注入 app.js（先绑定进度）→ sections.js
     ↓
sections.js 读取 proj2026:sections:<page> → 按 ids 重排 / 移除 / 补回 added 模块
     ↓ 每个模块带稳定 data-section-id（原有 sN，新增 n...）
inline-edit.js 收集编辑单元（路径在 data-section-id / data-item-id 处截断）
     ↓ 编辑模式
模块区末尾「＋ 新增模块」/ 模块右上「×」显示 → 点按写入结构 store
     ↓ 非编辑模式：控件不生成，DOM 结构与没有该层时一致
导出 JSON 的 sections 字段随 pages / items / qnames 一起写回 HTML 源文件
```

- 删除模块时调用 `Proj2026InlineEdit.unregister()` 清理该模块的编辑单元，避免残留签名占号。
- v0.9.0 升级时旧签名（不含模块 ID）经 `proj2026:sig-section-migrated:<page>` 标记一次性迁移。
- 白名单键 `proj2026:sections:*` 在 cloud-store.js 与 backend/server.py 同步加入。

### 清单增删层（checklist.js）

```
页面加载：app.js 先绑定原有勾选框
     ↓
checklist.js 读取 proj2026:items:<page> → 按 ids 重排 / 移除 / 补回 added 项
     ↓ 每一项带稳定 data-item-id = <group>-<index>（新增项用 n... 形式）
inline-edit.js 收集编辑单元（路径在 data-item-id 处截断）→ quarter-names.js
     ↓ 编辑模式
清单下「＋ 新增一项」/ 每项「×」显示 → 点按写入结构 store
     ↓
调用 Proj2026Progress.bind / render 绑定新勾选框并刷新进度分母
     ↓ 导出
JSON 的 items 字段随 pages / qnames 一起写回 HTML 源文件
```

- 脚本顺序固定：`app.js` → `sections.js` → `checklist.js` → `inline-edit.js` → `quarter-names.js`。
- 增删按钮带 `data-edit-ui`，编辑模式的点击守卫放行它们，其余链接 / 按钮仍全部停用。
- 非编辑模式控件 `display:none`、不写 `data-tx`，外观与交互与没有该层时完全一致。

### 季度名联动层（quarter-names.js）

```
编辑季度名（任意一处 data-qname）→ inline-edit commit 派发 proj2026:namechange
     ↓
quarter-names 写入共享 store proj2026:qnames = { q1: "...", ... }
     ↓
apply(q, value)：本页所有 [data-qname=q] + <title> + meta[description] + img[alt] 立即替换
     ↓
其它标签页：storage 事件触发 applyAll；其它页面：下次加载时 applyAll 自动应用
```

- 季度名是跨页共享值，不随 per-page 文字存储；脚本顺序必须是 `inline-edit.js` → `quarter-names.js`，
  保证先恢复本页文字、再用全局名字覆盖同名位置。
- 名字元素用独立 `<span class="qname" data-qname="qX">` 包裹，父元素里的编号 / 说明文字单独包 span，
  这样编辑单元互不嵌套，季度名是独立单元、其余文字仍可单独编辑。
- 导出 JSON 的 `qnames` 字段记录共享名字，写回 HTML 时据此同步全部 50 处；`?reset=all` 清空。
- 不参与编辑：按钮文字、`.progress` 内的动态数字、素材图片里印着的文字（位图）。

---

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
| A | `index.html`、`q*/index.html`、`assets/**`、`scripts/serve.sh` |
| B | `.gitignore`、`CHANGELOG.md`、`docs/GIT-GITHUB.md`、`scripts/push-github.sh` |
| C | `nginx/projetos-2026.conf`、`scripts/deploy.sh`、`docs/DEPLOY.md`、`404.html` |

---

## 8. 后续可扩展方向（当前不做）

1. **多语言**：把中文文案抽到 `assets/js/i18n.json`，用 JS 切换中/葡；当前为「中文为主 + 葡语原名」双语呈现，无需切换。
2. **构建化**：页面增多后可引入静态站点生成器，但会破坏「双击即预览」，需权衡。
3. **CI 自动部署**：GitHub Actions 在 push 后 ssh 到云主机执行 `deploy.sh`；当前手动执行更简单可控。
4. **自定义域名 + HTTPS**：见 `docs/DEPLOY.md` 的 certbot 章节。
5. **进度云端同步**：需要后端，见第 6 节说明。
