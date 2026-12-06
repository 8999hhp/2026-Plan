# git 管理与 GitHub 版本备份

目标：让每一次修改都成为一个可回溯的版本，并把仓库推送到 GitHub 做异地备份。
GitHub 仓库同时是后续云主机部署的「源文件」，所以**推送这一步很关键**。

---

## 1. 当前仓库状态

- 本地仓库已初始化，分支 `main`，首个提交 `eb1564d`，标签 `v0.1.0`。
- 已配置：`user.name = huah4`、`user.email = huah4@coventry.ac.uk`。
- **`origin` 已关联**：<https://github.com/8999hhp/2026-Plan.git>，
  `main` 已跟踪 `origin/main`，分支与 `v0.1.0` 标签均已推送成功。
- 本次推送通过 Windows Git Credential Manager 中已缓存的 HTTPS 凭据完成，无需手动输入；
  换机器或凭据过期时，用 PAT 或 SSH key，见第 3 节。
- 该仓库当前为**公开可见**。仓库内没有密钥，但若以后写入服务器 IP、账号或 token，
  请务必用 `.gitignore` 屏蔽，或把仓库改为 Private。

---

## 2. 仓库信息（已关联，无需再创建）

| 项 | 值 |
|---|---|
| 仓库 | `8999hhp/2026-Plan` |
| 地址 | `https://github.com/8999hhp/2026-Plan.git` |
| 默认分支 | `main` |
| 已推送 | `main` + tag `v0.1.0` |

创建时未勾选 README / .gitignore / license，因此首次 push 直接快进成功。
以后若要更换仓库地址，执行 `bash scripts/push-github.sh <新地址>`，脚本会更新 `origin` 并推送。

> 该仓库目前是 Public。若以后要在仓库里放服务器信息，建议改成 Private：
> GitHub 仓库页 → Settings → General → Danger Zone → Change repository visibility。

---

## 3. 三种认证方式（任选其一）

### 方式 A · HTTPS + Personal Access Token（最省事，推荐）

1. GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic)
   → Generate new token，勾选 `repo`，生成后**立刻复制**（只显示一次）。
2. 首次 push 时用户名填 GitHub 用户名，密码粘贴 token（不要填登录密码）。
3. Windows 会由凭据管理器记住，之后不再询问。

```bash
cd projetos-2026
bash scripts/push-github.sh https://github.com/<用户名>/projetos-2026.git
```

### 方式 B · SSH Key（长期最方便）

```bash
# 1. 查看本机公钥（Windows Git Bash）
cat ~/.ssh/id_rsa.pub

# 2. 复制输出，到 GitHub → Settings → SSH and GPG keys → New SSH key 粘贴

# 3. 验证
ssh -T git@github.com        # 成功会显示 Hi <用户名>! You've successfully authenticated...

# 4. 推送
bash scripts/push-github.sh git@github.com:<用户名>/projetos-2026.git
```

> 若验证仍失败，可新建一把专用 key：
> `ssh-keygen -t ed25519 -C "projetos-2026" -f ~/.ssh/id_ed25519`
> 并把 `~/.ssh/id_ed25519.pub` 添加到 GitHub，然后在 `~/.ssh/config` 中指定 Host 使用哪把 key。

### 方式 C · GitHub CLI（本机未安装，可选）

安装 `gh` 后 `gh auth login`，再 `gh repo create projetos-2026 --private --source=. --push`，
可以一条命令完成创建 + 推送。当前环境没有 `gh`，故未采用。

---

## 4. 日常版本管理

```bash
# 查看改动
git status
git diff

# 提交一个版本（提交信息用约定式前缀）
git add -A
git commit -m "feat(q2): 增加 7 月阅读记录"
# 常用前缀：feat / fix / docs / style / refactor / chore

# 打标签（对应 CHANGELOG.md）
git tag -a v0.2.0 -m "Q2 内容调整"
git push origin main --tags

# 查看历史
git log --oneline --graph --decorate
```

### 建议的提交粒度

- 每次改完一个季度的文案 → 一次 commit；
- 每次调完样式 → 一次 commit；
- 上线前打 `v1.0.0` 标签，方便回滚。

### 回滚

```bash
git revert <commit>          # 推荐：生成一个反向提交，历史干净
git reset --hard <commit>    # 谨慎：丢弃之后的提交，仅在未推送的本地改动上使用
git checkout v0.1.0 -- q2/index.html   # 只恢复单个文件到某个版本
```

---

## 5. 与云主机部署的关系

```
本地 commit ──push──► GitHub 仓库 ──git clone / git pull──► 云主机 /var/www/projetos-2026
```

云主机上不需要任何构建命令，`git pull` 后 nginx 立即读到新文件（静态资源注意浏览器缓存，
`nginx/projetos-2026.conf` 已对 html 设置不缓存、对 css/js/img 设置较长缓存）。

**不要把以下内容提交进仓库**：私钥、`.env`、云主机 IP/密码、token。
`.gitignore` 已屏蔽常见密钥文件；如需在文档中写服务器信息，请只写在本地未提交的文件里。

---

## 6. 常见故障：代理 502 / schannel close_notify

本机通过本地代理访问 GitHub 时偶发：

```
fatal: unable to access 'https://github.com/...': CONNECT tunnel failed, response 502
fatal: unable to access 'https://github.com/...': schannel: server closed abruptly (missing close_notify)
```

现象是 `github.com` 不通但 `api.github.com` 可通，属于代理侧的瞬时问题。处理方式：

1. 直接重试一次 `git push`；
2. 仍失败时强制 HTTP/1.1（代理对 HTTP/2 支持不稳）：
   ```bash
   git -c http.version=HTTP/1.1 push origin main --tags
   ```
3. 本仓库已执行 `git config --local http.version HTTP/1.1`（只写入本地 `.git/config`，不入库），
   因此之后直接 `git push` 即可；换机器后如再遇到，重新执行这条配置。
