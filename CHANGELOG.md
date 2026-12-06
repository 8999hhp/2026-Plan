# CHANGELOG

本文件记录网站的可见版本，与 git tag 对应。提交粒度比这里更细，完整历史用 `git log --oneline` 查看。

## [v0.3.0] — 2026-12-06 · 所见即所得文字编辑

### 新增
- 新增 `assets/js/inline-edit.js`：所有页面（首页 / Q1–Q4 / 404）的文字**单击即可直接编辑**
- `assets/css/base.css` 追加编辑态样式：hover 极淡虚线提示、编辑中蓝色虚线框、保存后短暂高亮
- 失焦 / `Enter` 自动保存，`Esc` 放弃；保存 `innerHTML`，保留粗体、`<br>` 等内联格式
- 改动按页面存 `localStorage`（`proj2026:text:<page>`），刷新后恢复
- `Ctrl / ⌘ + S` 或 `?export=1` 导出改动 JSON，可写回 HTML 源文件并推送，让所有访客看到
- `?reset=1` / `?reset=all` 清空本页 / 全站改动

### 行为变化
- 链接内文字单击改为编辑；跳转改走「点链接空白处」或 `Ctrl / ⌘ + 单击`
- 待办文字单击改为编辑；勾选改点方框或 BINGO 格子空白处
- 不参与编辑：按钮文字、进度条数字、图片里印着的文字

### 验证
- 无头浏览器自测 9 项通过（单击激活、保存、刷新恢复、链接不跳转、编辑单元不嵌套）
- 6 个页面运行时共 258 个可编辑文字块；16 个 URL 全 200；`node --check` 通过

### 待办
- [ ] 云主机部署（阶段 C）
- [ ] 确认 `docs/CONTENT.md` 的账号与示例排期

---

## [v0.1.0] — 2026-12-06 · 初始版本

### 新增
- 首页 `index.html`：2026 总览 + 四个季度入口卡片（还原素材文件夹标签视觉）
- 四个季度页面：Q1 CLUBE P.A. / Q2 BINGO 2026 / Q3 SCINTILLA / Q4 CAPAS LIVROS
- Q2 的 4×4 BINGO 卡片与各季度待办清单，支持勾选与 `localStorage` 进度保存
- 共享样式 `base.css` / `pages.css`、交互脚本 `app.js`、SVG 站点图标
- 5 张素材图规范化命名后纳入 `assets/img/`
- 自定义 `404.html`
- 规划文档：`ARCHITECTURE.md` / `CONTENT.md` / `GIT-GITHUB.md` / `DEPLOY.md`
- `nginx/projetos-2026.conf` 与 `scripts/` 下的预览、推送、部署脚本
- git 仓库初始化与 `.gitignore`

### 待办（下一版本）
- [x] 关联 GitHub 远程仓库并完成首次 push（2026-12-06，`8999hhp/2026-Plan`）
- [ ] 确认 `docs/CONTENT.md`「待确认项」中的账号 / 联系方式字段
- [ ] 满意后在云主机部署（阶段 C）
- [ ] 可选：绑定域名与 HTTPS

---

## 版本号约定

- `v0.x.0`：内容与版式调整（未上线阶段）
- `v1.0.0`：云主机正式上线
- `v1.x.0`：上线后的功能增加
- `v1.0.x`：文案修正、样式微调等小改动

打标签：`git tag -a v0.2.0 -m "说明"` → `git push origin v0.2.0`
