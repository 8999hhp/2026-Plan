# PROJETOS 2026 · 四个季度计划网站

根据 5 张「PROJETOS 2026」素材图制作的静态网站：首页总览，点击进入 Q1–Q4 四个季度页面。
纯 HTML + CSS + 原生 JS，零依赖、零构建，本地双击即可预览，nginx 直接托管即可上线。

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
**不写代码也能改内容**：见下方「页面编辑」，在浏览器里直接改标题、删图、插图。

---

## 页面一览

| 页面 | 地址 | 内容 |
|---|---|---|
| 首页 | `/` | 素材原图 1:1 呈现，`01–04` 标签与色带为透明热区，点击进入对应季度 |
| Q1 | `/q1/` | 01 · CLUBE P.A.（1–3 月）以作者为主线的读书俱乐部 |
| Q2 | `/q2/` | 02 · BINGO 2026（4–6 月）4×4 阅读类型挑战卡 |
| Q3 | `/q3/` | 03 · SCINTILLA（7–9 月）多元背景阅读旅程 |
| Q4 | `/q4/` | 04 · CAPAS LIVROS（10–12 月）封面设计服务与作品集 |

每个季度页都包含：素材原图、季度目标、月度排期、可勾选待办清单、进度条、葡语原文摘录。
勾选状态保存在浏览器 `localStorage`，刷新不丢失（仅存在本机浏览器）。

---

## 三阶段工作流

| 阶段 | 目标 | 操作 | 文档 |
|---|---|---|---|
| A | 本地开发预览 | `bash scripts/serve.sh` | 本文件 |
| B | git 管理 + GitHub 版本备份 | `git add / commit / push`，见 `scripts/push-github.sh` | `docs/GIT-GITHUB.md` |
| C | 云主机 nginx 上线 | `git clone` + 加载 `nginx/projetos-2026.conf` | `docs/DEPLOY.md` |

**当前状态：阶段 A 已完成（站点 + 文档 + 部署配置齐备）；阶段 B 已完成——
`main` 分支与 `v0.1.0` 标签已推送到 <https://github.com/8999hhp/2026-Plan.git>。
阶段 C 待你满意后再执行，nginx 配置与部署脚本已备好。**

---

## 页面编辑（所有页面通用）

网站自带轻量前端编辑器，**平时不显示任何编辑控件**，首页因此能与素材图完全一致。

进入编辑模式：在任意页面 URL 后加 `?edit=1`（季度页页脚有「✎ 编辑此页」），或按 `Ctrl / ⌘ + E` 切换。

可以做：

- **改标题文字**：带虚线框的文字可直接点击修改，工具条里也有对应输入框
- **删图片**：每张图右上角出现「✕ 删除」，工具条「图片管理」里可恢复
- **插图**：上传本地图片（自动压缩）或粘贴图片 URL，新图追加在页面底部
- **重置本页** / **退出编辑**

改动按页面存于浏览器 `localStorage`，刷新后仍有效，换设备不共享。
首页的文字属于图片本身，所以只有改过的那几处会用同色覆盖层显示新文字，未改时首页保持 100% 原图。

## 文档索引

- `docs/ARCHITECTURE.md` — 架构设计、完整目录树、每个文件的职责、技术取舍
- `docs/CONTENT.md` — 素材图 ↔ 季度内容对照、葡语原文与中文译文、需要你确认/替换的字段
- `docs/GIT-GITHUB.md` — git 日常操作、GitHub 备份的三种认证方式、版本与回滚
- `docs/DEPLOY.md` — 云主机 nginx 上线手册、HTTPS、缓存、更新与回滚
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
