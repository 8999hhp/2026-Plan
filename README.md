# PROJETOS 2026 · 四个季度计划网站

根据 5 张「PROJETOS 2026」素材图制作的静态网站：首页总览，点击进入 Q1–Q4 四个季度页面。
纯 HTML + CSS + 原生 JS，零依赖、零构建，本地双击即可预览，nginx 直接托管即可上线。

**线上访问：<http://8.163.96.235/>**（已部署到云主机 nginx，所有人可直接打开）

---

## 快速开始（阶段 A · 本地）

```bash
cd projetos-2026
bash scripts/serve.sh          # 启动 http://localhost:8000
```

也可以直接双击 `index.html`（`file://` 下所有页面与图片同样可用）。
注意：部分浏览器在 `file://` 下会隔离各页面的 `localStorage`，跨页进度可能不同步；
**要看准确的季度完成度，请用上面的本地服务方式预览**。

修改内容只需编辑对应 HTML；配色与组件在 `assets/css/base.css`，交互在 `assets/js/app.js`。
**更简单的方式**：进入编辑模式后单击文字就能改，见下方「编辑模式」。

---

## 页面一览

| 页面 | 地址 | 内容 |
|---|---|---|
| 首页 | `/` | 2026 总览、四个季度入口、各季度完成度 |
| Q1 | `/q1/` | 01 · CLUBE P.A.（1–3 月）以作者为主线的读书俱乐部 |
| Q2 | `/q2/` | 02 · BINGO 2026（4–6 月）4×4 阅读类型挑战卡 |
| Q3 | `/q3/` | 03 · SCINTILLA（7–9 月）多元背景阅读旅程 |
| Q4 | `/q4/` | 04 · CAPAS LIVROS（10–12 月）封面设计服务与作品集 |

每个季度页都包含：素材原图、季度目标、月度排期、可勾选待办清单、进度条、葡语原文摘录。
勾选状态自动保存到云端（Redis + MySQL），刷新或换设备都不丢失。

---

## 编辑模式（点哪改哪）

**默认页面和没有编辑功能时完全一样**：点文字照旧跳转季度页、照旧勾选待办，没有虚线框、没有点击拦截，外观不变。
页面右下角只有一个半透明 ✎ 按钮（唯一新增的可见元素）。

进入编辑模式后，才可以单击任意文字直接修改：

- **进入**：点右下角 ✎、`Ctrl / ⌘ + E`，或直接访问 `/?edit=1`；编辑模式跨页保持
- **改字**：单击文字 → 蓝色虚线框 → 直接输入；`Enter` 或点别处自动保存，`Esc` 放弃本次修改
- **增删清单项**（仅编辑模式，非编辑模式连按钮都不生成）：清单下方出现「＋ 新增一项」，
  每项右下角有一个小方块「×」；新增项文字可直接改，删除会先确认，进度条即时按新项数更新
- **增删内容模块**（Q1~Q4 的「季度目标 / 月度排期 / 清单 / 素材原文」等区块）：编辑模式下
  模块区末尾出现「＋ 新增模块」，每个模块右上角有小方块「×」删除；新增模块的标题与正文直接点击即可改。
  删除中间模块后，其余模块的文字改动与清单进度都不错位
- **保留样式**：保存的是该段文字的 HTML，粗体、`<br>` 换行、小字等内联格式都还在
- **交互已停用**：编辑模式内所有链接、按钮、勾选都不会跳转或触发，避免改字时误触；要恢复请先退出编辑模式
- **退出**：工具条「✓ 退出编辑」或再按一次 `Ctrl / ⌘ + E`；工具条另有「↺ 重置本页」
- **导出**：`Ctrl / ⌘ + S` 或 `/?export=1` 下载 `proj2026-text-edits.json`，交给 WorkBuddy 即可写回 HTML 源文件并推送 GitHub，让所有访客看到改动
- **清空**：`/?reset=1` 本页，`/?reset=all` 全站

编辑模式内，**所有链接、按钮、勾选一律停用**：点链接任意位置（含空白处）、`Ctrl / ⌘ + 单击`、中键、键盘 `Enter` 都不会跳转或触发；勾选框被禁用，点待办 / BINGO 格子不会打卡，`重置本季度进度` 按钮也不会执行。工具条自身的「↺ 重置本页」「✓ 退出编辑」仍可用。要恢复跳转与勾选，请先「✓ 退出编辑」。

**云端共享（v0.8.0 起）**：文字、季度名、清单增删、模块增删、勾选进度现在会**自动同步到云端**，
不同浏览器、不同电脑打开都是同一份内容。改动约 0.35 秒后上传，刷新其它设备即可看到。
- 读取链路：浏览器 → nginx `/api/` → Python 服务 → **先查 Redis，未命中查 MySQL 并回填 Redis**
- 写入链路：浏览器 → nginx `/api/` → Python 服务 → 更新 MySQL → 刷新 Redis
- 服务端不可用时自动降级为纯 `localStorage`，页面照常可用
- 后端代码与部署见 `backend/` 与 `docs/DEPLOY.md` 第 10 节

导出的 JSON 仍可用（`Ctrl / ⌘ + S`），包含 `pages`（文字）、`qnames`（季度名）、`qnamesHistory`、`items`（清单增删）、`sections`（模块增删），
可交给 WorkBuddy 写回 HTML 源文件；但日常协作**无需再导出**，云端已自动共享。

**季度名称全站联动**：`CLUBE P.A.`、`BINGO`、`SCINTILLA`、`CAPAS LIVROS` 这四个名字在首页卡片、
季度页大标题 / 顶部标签 / 图片说明 / 页脚 / 上下季跳转 / 404 页等共 50 处出现，它们已关联为同一个值。
在编辑模式里改动**任意一处**，同页其它位置立即同步，其它页面下次打开时也自动更新；
页面标题、meta 描述、图片 alt 里的同名文字也会一起替换。名字存在共享 key `proj2026:qnames`，
并随导出 JSON 的 `qnames` 字段一起导出。
三处不参与编辑：`重置本季度进度` 按钮文字、进度条上的数字、素材图片里印着的文字（位图）。

---

## 三阶段工作流

| 阶段 | 目标 | 操作 | 文档 |
|---|---|---|---|
| A | 本地开发预览 | `bash scripts/serve.sh` | 本文件 |
| B | git 管理 + GitHub 版本备份 | `git add / commit / push`，见 `scripts/push-github.sh` | `docs/GIT-GITHUB.md` |
| C | 云主机 nginx 上线 | `git clone` + 加载 `nginx/projetos-2026.conf` | `docs/DEPLOY.md` |
| D | 云端共享存储（Redis + MySQL + Python API） | `backend/` + systemd 服务 + nginx `/api/` 反代 | `docs/DEPLOY.md` 第 10 节 |

**当前状态：阶段 A、B、C、D 均已完成 —— 网站已上线，所有人可通过
<http://8.163.122.211/> 访问**（云主机 nginx，静态文件由 GitHub 仓库 clone 到 `/var/www/projetos-2026`；
域名 `2026plan.online` 的 A 记录需指向该新 IP 才能访问）。
`main` 分支与 `v0.1.0` ~ `v0.10.1` 标签已推送到 <https://github.com/8999hhp/2026-Plan.git>。
后续更新：本地 `git push` 后，在服务器执行 `cd /var/www/projetos-2026 && sudo bash scripts/deploy.sh`，
详见 `docs/DEPLOY.md`。**

---

## 文档索引

- `docs/ARCHITECTURE.md` — 架构设计、完整目录树、每个文件的职责、技术取舍
- `docs/CONTENT.md` — 素材图 ↔ 季度内容对照、葡语原文与中文译文、需要你确认/替换的字段
- `docs/GIT-GITHUB.md` — git 日常操作、GitHub 备份的三种认证方式、版本与回滚
- `docs/DEPLOY.md` — 云主机 nginx 上线手册、HTTPS、缓存、更新与回滚、共享存储服务
- `backend/` — Python 共享状态服务（server.py）、systemd 单元、环境变量示例
- `CHANGELOG.md` — 版本记录

---

## 常用命令速查

```bash
# 本地预览
bash scripts/serve.sh

# 提交一个版本
git add -A && git commit -m "docs: 更新 Q2 排期"
git tag -a v0.2.0 -m "Q2 内容调整"

# 推送备份（origin 已配置，日常直接推）
git push
# 需要更换仓库地址时
bash scripts/push-github.sh https://github.com/8999hhp/2026-Plan.git

# 云主机更新（在服务器上）
bash scripts/deploy.sh
```

---

## 素材与致谢

5 张原始图片来自用户提供的葡萄牙语「PROJETOS 2026」系列图，已重命名并存放于 `assets/img/`。
素材中出现的第三方账号 / 联系方式为原图内容，仅作视觉参考，详见 `docs/CONTENT.md` 的「待确认项」。
