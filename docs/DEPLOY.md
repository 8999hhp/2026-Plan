# 云主机上线手册（nginx）

> 阶段 C：等你对本地站点满意之后再执行。配置与脚本已全部备好，按顺序操作即可。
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
| `nginx -t` 失败 | 配置语法 / 端口冲突 | 按报错行号修；`ss -lntp \| grep :80` |
| 外网打不开 | 安全组 | 云厂商控制台放行 80/443 |
