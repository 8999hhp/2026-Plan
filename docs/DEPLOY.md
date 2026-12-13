# 云主机上线手册（nginx）

> **阶段 C 已完成（2026-12-09）：站点已上线，公网地址 <http://8.163.96.235/>。**
> 下面是通用的上线/更新手册；本次实际部署的环境差异与结果见第 9 节。
> 前提：一台可 SSH 登录的云主机、已安装 nginx、安全组/防火墙放行 80（以及 443）。

---

## 0. 需要你准备的信息

| 项 | 示例 | 说明 |
|---|---|---|
| 云主机 IP | `203.0.113.10` | 也可用已解析到该 IP 的域名 |
| SSH 用户 | `root` 或 `ubuntu` | 需有 sudo 权限 |
| GitHub 仓库地址 | `https://github.com/8999hhp/2026-Plan.git` | 阶段 B 已完成推送，公开仓库可直接 clone |
| 域名（可选） | `plan.example.com` | 不配域名也能用 IP 访问 |

---

## 1. 确认 nginx 已安装

```bash
# Debian / Ubuntu
sudo apt update && sudo apt install -y nginx git
# CentOS / RHEL / Rocky
sudo dnf install -y nginx git

nginx -v
sudo systemctl enable --now nginx
```

> 本机已装过 nginx 的话，跳过安装，直接 `nginx -v` 确认即可。

---

## 2. 在服务器上拉取仓库

```bash
sudo mkdir -p /var/www
sudo git clone https://github.com/8999hhp/2026-Plan.git /var/www/projetos-2026

# 让 nginx 能读取（Debian/Ubuntu 用户是 www-data；CentOS 是 nginx）
sudo chown -R www-data:www-data /var/www/projetos-2026   # CentOS 改成 nginx:nginx
sudo find /var/www/projetos-2026 -type d -exec chmod 755 {} \;
sudo find /var/www/projetos-2026 -type f -exec chmod 644 {} \;
```

> 私有仓库需要在服务器上配置 deploy key 或 token，见 `docs/GIT-GITHUB.md` 第 3 节方式 A/B。

---

## 3. 放置 nginx 配置

项目里已提供 `nginx/projetos-2026.conf`。把它复制到服务器：

```bash
# Debian / Ubuntu
sudo cp /var/www/projetos-2026/nginx/projetos-2026.conf \
        /etc/nginx/sites-available/projetos-2026.conf
sudo ln -sf /etc/nginx/sites-available/projetos-2026.conf \
        /etc/nginx/sites-enabled/projetos-2026.conf
# 如不希望它成为默认站点，可删除默认软链
sudo rm -f /etc/nginx/sites-enabled/default

# CentOS / RHEL（没有 sites-* 目录时）
sudo cp /var/www/projetos-2026/nginx/projetos-2026.conf \
        /etc/nginx/conf.d/projetos-2026.conf
```

编辑配置，**至少改一处**：

```bash
sudo nano /etc/nginx/sites-available/projetos-2026.conf
# 把 server_name _; 改成你的域名，例如：server_name plan.example.com;
# 纯 IP 访问可保留 _
```

---

## 4. 检查并重载

```bash
sudo nginx -t                    # 必须显示 syntax is ok / test is successful
sudo systemctl reload nginx      # 或 sudo nginx -s reload

curl -I http://127.0.0.1/       # 应返回 200
```

浏览器打开 `http://<云主机IP>/` 验证首页，再依次点 `/q1/` … `/q4/`。
若无法访问，检查云厂商**安全组**是否放行 80 端口（这是最常见的遗漏）。

---

## 5. 后续更新流程（每次改完内容）

本地：

```bash
git add -A && git commit -m "docs: 更新 Q3 排期" && git push
```

服务器（项目自带的脚本）：

```bash
cd /var/www/projetos-2026 && sudo bash scripts/deploy.sh
```

`deploy.sh` 会执行 `git pull` → 修正权限 → `nginx -t` → `reload`。
静态站点不需要重启服务；html 不缓存，css/js/img 有缓存，改样式后强刷一次（Ctrl+F5）即可。

### 回滚到某个版本

```bash
cd /var/www/projetos-2026
sudo git log --oneline          # 找到目标 commit
sudo git checkout <commit> -- . # 或 sudo git reset --hard <commit>
sudo systemctl reload nginx
```

---

## 6. 可选：域名 + HTTPS

```bash
# 1. 域名 A 记录指向云主机 IP，等解析生效
# 2. 安装 certbot
sudo apt install -y certbot python3-certbot-nginx      # Debian/Ubuntu
sudo certbot --nginx -d plan.example.com

# certbot 会自动改写 nginx 配置并配置自动续期，验证：
sudo certbot renew --dry-run
```

配置里已预留 443 的注释说明；若不使用 HTTPS，保持 80 端口即可。

---

## 7. 配置要点说明（为什么这么写）

| 配置 | 作用 |
|---|---|
| `root /var/www/projetos-2026;` | 直接指向 git 仓库，pull 即生效 |
| `index index.html;` | `/q1/` 自动读 `q1/index.html` |
| `try_files $uri $uri/ =404;` | 找不到文件时交给 404，不暴露目录列表 |
| `error_page 404 /404.html;` | 使用站点自带的错误页 |
| `location ~* \.(css\|js\|jpg\|svg)$` | 静态资源长缓存，减少重复请求 |
| `location = /index.html` + `no-cache` | html 不缓存，保证内容更新立即可见 |
| `gzip on` | 压缩文本资源 |
| `location ~ /\.` + `deny all` | 禁止访问 `.git/` 等隐藏目录，**重要安全项** |
| `server_tokens off` | 隐藏 nginx 版本号 |

> ⚠️ 因为 root 指向 git 仓库，务必保留 `location ~ /\. { deny all; }`，
> 否则 `.git/` 目录可能被外部读取，泄露完整提交历史。

---

## 8. 排错速查

| 现象 | 原因 | 处理 |
|---|---|---|
| 403 Forbidden | 目录权限 / SELinux | `chown -R www-data`，检查父目录 `x` 权限；CentOS 检查 SELinux |
| 404 on `/q1/` | 未走到 `index` 或路径不对 | 确认 `q1/index.html` 存在；`nginx -T` 看实际 root |
| 页面无样式 | 资源 404 或缓存 | 查看浏览器 Network；强刷；确认 `assets/` 权限 |
| 改了内容没变化 | 浏览器缓存 | Ctrl+F5；确认 html 的 `no-cache` 生效 |
| 页面变成无样式纯文本 | `nginx.conf` 缺少 `include mime.types` | 见第 9 节；CSS 必须以 `text/css` 返回 |
| reload 后立刻测仍是 404 | reload 异步，旧 worker 尚未退出 | 等 1–2 秒再验证 |
| `nginx -t` 失败 | 配置语法 / 端口冲突 | 按报错行号修；`ss -lntp \| grep :80` |
| 外网打不开 | 安全组 | 云厂商控制台放行 80/443 |

---

## 9. 本次实际上线记录（2026-12-09）

| 项 | 实际值 |
|---|---|
| 云主机 | 阿里云 ECS，`cn-guangzhou`，Ubuntu 22.04.5 LTS |
| 公网 IP | `8.163.96.235` |
| 访问地址 | <http://8.163.96.235/>（HTTP，80 端口已放行） |
| nginx | 1.18.0（Ubuntu 包），已运行 |
| 站点目录 | `/var/www/projetos-2026`（`git clone` 自 GitHub 公共仓库） |
| 配置位置 | `/etc/nginx/conf.d/projetos-2026.conf`（本项目 `nginx/projetos-2026.conf` 的副本，加了 `default_server`） |
| 上线版本 | `main` @ `7b7d67b`（v0.5.0） |
| 更新方式 | 本地 `git push` → 服务器 `cd /var/www/projetos-2026 && sudo bash scripts/deploy.sh` |

### 这台机器的两个特殊点（已处理，换机/重装时需注意）

1. **`/etc/nginx/nginx.conf` 被精简过**，原本只有：

   ```nginx
   events {}
   http {
       server { listen 80; server_name localhost; root /var/www/nginxsite; }
   }
   ```

   既没有 `include /etc/nginx/conf.d/*.conf;`，也没有 `include /etc/nginx/mime.types;`。
   本次上线在 `http` 块补上：

   ```nginx
   include /etc/nginx/mime.types;
   default_type application/octet-stream;
   ...
   include /etc/nginx/conf.d/*.conf;
   ```

   **缺少 `mime.types` 会让 CSS/JS 以 `application/octet-stream` 返回，配合本项目的
   `X-Content-Type-Options: nosniff` 会被浏览器拒绝，页面变成无样式纯文本**
   （首次部署时实际踩到，已修复）。原配置备份为 `/etc/nginx/nginx.conf.bak.projetos-2026`。
2. **保留了原有的 `localhost` 测试站点**（`/var/www/nginxsite`，Host 为 `localhost` 时命中）。
   本站配置用 `listen 80 default_server;` 接管其它所有 Host，因此公网 IP / 任意域名访问都落到本站。

### 两个已知现象

- `systemctl reload nginx` 是异步的：部署脚本里紧跟其后的 curl 可能仍被旧 worker 处理，
  出现短暂 404。**等 1–2 秒再验证**即可，不是配置问题。
- 直接访问 `/404.html` 返回 404 状态码是设计如此（`location = /404.html { internal; }`），
  真实 404 由 `error_page` 内部重定向渲染该页。

### 验证结果

- 公网 `/`、`/q1/` ~ `/q4/`、CSS / JS / 图片 / favicon 全部 200，Content-Type 正确
  （`text/css`、`application/javascript`、`image/jpeg`、`image/svg+xml`）
- `/.git/HEAD` → 403（隐藏目录已禁止）；不存在的路径 → 404 且渲染站点自带 404 页
- 无头浏览器截图确认样式完整；`/?edit=1` 下编辑模式、35 个可编辑块、链接停用均生效
- 尚未配置域名与 HTTPS（443 未放行）；需要时按第 6 节用 certbot 处理

---

## 10. 云端共享存储服务（v0.8.0 起，已上线）

让不同浏览器 / 电脑看到同一份编辑内容。架构：**浏览器 → nginx `/api/` → Python 服务 → Redis / MySQL**。
读取走缓存旁路（先 Redis，未命中查 MySQL 并回填），写入走写穿（更新 MySQL 后刷新 Redis）。
前端由 `assets/js/cloud-store.js` 负责同步，四个业务脚本由它按序注入。

### 10.1 服务器现状（本次已部署）

| 项 | 值 |
|---|---|
| 后端代码 | `/opt/projetos-2026-api/server.py` |
| systemd 服务 | `projetos-2026.service`（`enable --now`，开机自启） |
| 环境变量 | `/etc/projetos-2026-api.env`（root:www-data，640，**含数据库密码，勿提交 git**） |
| 监听 | `127.0.0.1:8765`（仅本地，不对公网暴露） |
| MySQL | 库 `proj2026`，用户 `proj2026`@`127.0.0.1`，表 `proj2026_state`（单行 JSON 文档） |
| Redis | `127.0.0.1:6379`，key `proj2026:state:v1`，TTL 300s |
| nginx | `location ^~ /api/` 反代到 `127.0.0.1:8765` |

验证：`curl -s http://127.0.0.1/api/health` 应返回
`{"ok":true,...,"db":"mysql","redis":"connected",...}`。

### 10.2 从零重建（换服务器时）

```bash
# 1) 建库建账号（用 Debian 维护账号免密登录；密码自行生成并保存）
sudo mysql --defaults-file=/etc/mysql/debian.cnf <<SQL
CREATE DATABASE IF NOT EXISTS proj2026 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'proj2026'@'127.0.0.1' IDENTIFIED BY '<强密码>';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, INDEX ON proj2026.* TO 'proj2026'@'127.0.0.1';
FLUSH PRIVILEGES;
SQL

# 2) 放置代码与依赖
sudo install -d -o www-data -g www-data /opt/projetos-2026-api
sudo cp server.py requirements.txt /opt/projetos-2026-api/
sudo chown www-data:www-data /opt/projetos-2026-api/*
python3 -m pip install -r /opt/projetos-2026-api/requirements.txt

# 3) 环境变量（参考 backend/env.example）
sudo install -d -m 750 -o root -g root /etc/projetos-2026-api
sudo tee /etc/projetos-2026-api.env >/dev/null <<'EOF'
PROJ2026_DB_HOST=127.0.0.1
PROJ2026_DB_PORT=3306
PROJ2026_DB_USER=proj2026
PROJ2026_DB_PASSWORD=<强密码>
PROJ2026_DB_NAME=proj2026
PROJ2026_REDIS_HOST=127.0.0.1
PROJ2026_REDIS_PORT=6379
PROJ2026_REDIS_DB=0
PROJ2026_CACHE_TTL=300
PROJ2026_BIND=127.0.0.1
PROJ2026_PORT=8765
EOF
sudo chmod 640 /etc/projetos-2026-api.env && sudo chown root:www-data /etc/projetos-2026-api.env

# 4) systemd 服务
sudo cp projetos-2026.service /etc/systemd/system/projetos-2026.service
sudo systemctl daemon-reload && sudo systemctl enable --now projetos-2026
systemctl is-active projetos-2026     # → active
curl -s http://127.0.0.1:8765/api/health

# 5) nginx 反代：nginx/projetos-2026.conf 已含 location ^~ /api/，加载后 reload
sudo nginx -t && sudo systemctl reload nginx
sleep 2 && curl -s http://127.0.0.1/api/health
```

> **注意**：线上配置必须保留 `listen 80 default_server;` 与
> `server_name 2026plan.online www.2026plan.online;`。仓库模板为通用示例（用 `server_name _;`），
> 直接覆盖会让本机/公网访问落到系统默认站点而全部 404。本次已把线上正确值写回仓库模板。

### 10.3 日常运维

```bash
# 查看服务状态 / 日志
systemctl status projetos-2026
journalctl -u projetos-2026 -n 50 --no-pager

# 重启 / 停止
sudo systemctl restart projetos-2026

# 查看云端数据（应看到 6 类共享键：text / items / sections / 季度进度 / qnames / qnames-history）
curl -s http://127.0.0.1/api/state | python3 -m json.tool | head -40

# 清空全部共享数据（谨慎，所有人都会失去改动）
curl -s http://127.0.0.1/api/state > /tmp/p2026-state.json
python3 - <<'PY'
import json, urllib.request
d = json.load(open('/tmp/p2026-state.json'))
ops = {k: None for k in d.get('data', {})}
req = urllib.request.Request('http://127.0.0.1/api/state',
    data=json.dumps({'ops': ops}).encode(), headers={'Content-Type': 'application/json'})
print(urllib.request.urlopen(req).read().decode())
PY
```

### 10.4 安全与限制

- 后端只监听 `127.0.0.1`，公网仅能通过 nginx `/api/` 访问；无用户认证，**任何访客都能改共享内容**（按需求为全局共享）
- 请求体上限 2MB、单值上限 200KB、键白名单校验；数据库账号仅授予本库必要权限
- 环境变量文件含密码，权限 640、属主 root:www-data，**不要提交到 git**
- 并发：逐键合并，改不同键互不覆盖；同一个键以最后写入为准；已打开的页面需刷新才看到他人改动
- 后端故障时前端自动降级为纯 `localStorage`，恢复联网后刷新页面即可继续同步
