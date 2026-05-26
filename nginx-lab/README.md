# nginx-lab：Nginx 生产常见功能本地实验

这个项目是一个可以本地运行的 Nginx 学习实验，不会修改你系统里的 Nginx 配置。所有 Nginx 配置、证书、前端和后端代码都放在当前目录的 `nginx-lab/` 里，通过 Docker Compose 启动。

## 实验目标

你会在同一个项目里观察这些生产环境常见能力：

1. Nginx 托管前端静态文件
2. Nginx 反向代理到后端 API
3. Nginx 按路径转发：`/`、`/api/`、`/admin/`
4. Nginx 做 HTTP 到 HTTPS 的跳转
5. Nginx 使用自签名证书提供本地 HTTPS
6. Nginx 对 `/api/` 做简单轮询负载均衡
7. Nginx 配置 gzip、静态资源缓存头、请求日志
8. 使用 curl 验证每个功能
9. 体验 `session cookie` 和 `Bearer JWT` 两种常见登录方式
10. 观察 Nginx 用 `auth_request` 保护静态资源

## 项目结构和每个文件的作用

```text
nginx-lab/
  docker-compose.yml
  nginx/
    nginx.conf
    conf.d/
      default.conf
    certs/
      localhost.crt
      localhost.key
    logs/
      .gitkeep
  frontend/
    index.html
    secure-note.txt
    assets/
      app.js
      styles.css
      topology.svg
  backend-a/
    Dockerfile
    package.json
    server.js
  backend-b/
    Dockerfile
    package.json
    server.js
  backend-auth/
    Dockerfile
    package.json
    server.js
  README.md
```

| 文件 | 作用 |
| --- | --- |
| `docker-compose.yml` | 编排 1 个 Nginx 容器、2 个 backend-a 实例、1 个 backend-b 实例、1 个 backend-auth 实例，并映射宿主机端口 `8080` 和 `8443`。 |
| `nginx/nginx.conf` | Nginx 主配置，包含 worker、日志格式、gzip、Docker DNS resolver、加载 `conf.d`。 |
| `nginx/conf.d/default.conf` | 站点配置，包含 HTTP 跳 HTTPS、HTTPS 证书、静态文件、反向代理、路径转发、负载均衡，以及 `auth_request` 鉴权示例。 |
| `nginx/certs/localhost.crt` | 本地 HTTPS 自签名证书，证书 SAN 包含 `localhost` 和 `127.0.0.1`。 |
| `nginx/certs/localhost.key` | 本地 HTTPS 私钥，只用于这个实验项目。生产环境不要把私钥提交到仓库。 |
| `nginx/logs/.gitkeep` | 保留日志目录；容器运行后会写入 `access.log`、`http_access.log`、`https_access.log`、`error.log`。 |
| `frontend/index.html` | Nginx 托管的首页，现在同时提供 API 面板和登录实验面板。 |
| `frontend/secure-note.txt` | 一个由 Nginx 保护的静态文本，只有通过 `auth_request` 鉴权后才会返回。 |
| `frontend/assets/app.js` | 前端请求 `/api/hello` 和 `/auth/*` 的脚本，会显示响应头、后端实例和登录状态。 |
| `frontend/assets/styles.css` | 页面样式文件，用来验证静态资源缓存头和 gzip。 |
| `frontend/assets/topology.svg` | 请求拓扑图，用来观察静态资源托管。 |
| `backend-a/Dockerfile` | backend-a 的 Node.js Express 镜像构建文件。 |
| `backend-a/package.json` | backend-a 的依赖和启动脚本。 |
| `backend-a/server.js` | backend-a API 服务，两个实例分别叫 `backend-a-1` 和 `backend-a-2`。 |
| `backend-b/Dockerfile` | backend-b 的 Node.js Express 镜像构建文件。 |
| `backend-b/package.json` | backend-b 的依赖和启动脚本。 |
| `backend-b/server.js` | backend-b admin 服务，处理 `/admin/` 转发后的请求。 |
| `backend-auth/Dockerfile` | backend-auth 的 Node.js Express 镜像构建文件。 |
| `backend-auth/package.json` | backend-auth 的依赖和启动脚本。 |
| `backend-auth/server.js` | 登录实验服务，提供 `/login`、`/me`、`/protected`、`/logout`、`/verify`。 |

## 如何启动

进入项目目录：

```bash
cd nginx-lab
```

前台启动，适合第一次学习时观察日志：

```bash
docker compose up --build
```

后台启动：

```bash
docker compose up -d --build
```

启动后访问：

```text
http://localhost:8080
https://localhost:8443
```

浏览器访问 `https://localhost:8443` 时会提示证书不受信任，这是自签名证书的正常现象。curl 测试时使用 `-k` 跳过本地证书信任校验。

首页新增了一个“学习登录模块”，你也可以直接访问：

```text
https://localhost:8443/auth/
https://localhost:8443/secure-note
```

`/auth/` 会显示本地实验用的 demo 账号和接口列表；`/secure-note` 是由 Nginx 自己保护的静态资源，必须先登录。

## 学习登录模块

这个模块故意把两种常见登录设计放在同一套实验里：

1. `session cookie`
2. `Bearer JWT`

你可以在首页的表单里切换登录模式，也可以用 curl 自己走一遍。

### Demo 账号

只用于本地学习：

```text
alice / alice123
admin / admin123
```

真实系统绝不能把明文密码写在页面或接口里，这里只是为了降低学习门槛。

### Session Cookie 流程

登录并把 cookie 保存到本地文件：

```bash
curl -k -c cookies.txt \
  -H 'Content-Type: application/json' \
  -d '{"username":"alice","password":"alice123","mode":"session"}' \
  https://localhost:8443/auth/login
```

随后访问当前用户信息：

```bash
curl -k -b cookies.txt https://localhost:8443/auth/me
```

再访问一个由 Nginx 保护的静态资源：

```bash
curl -k -b cookies.txt https://localhost:8443/secure-note
```

观察点：

1. 登录响应里会有 `Set-Cookie`
2. 后续请求不需要自己拼 `Authorization`
3. 浏览器会自动带 cookie，但前端 JS 读不到 `HttpOnly` cookie

### Bearer JWT 流程

登录并取出 `accessToken`：

```bash
curl -k \
  -H 'Content-Type: application/json' \
  -d '{"username":"alice","password":"alice123","mode":"bearer"}' \
  https://localhost:8443/auth/login
```

把返回 JSON 里的 `accessToken` 填到下面命令：

```bash
curl -k \
  -H "Authorization: Bearer <accessToken>" \
  https://localhost:8443/auth/me
```

Bearer token 也可以让你通过 Nginx 的静态资源保护：

```bash
curl -k \
  -H "Authorization: Bearer <accessToken>" \
  https://localhost:8443/secure-note
```

观察点：

1. `Authorization: Bearer <token>` 是客户端手动带上的
2. JWT 的 payload 在登录响应里会一并返回，便于学习它的结构
3. 在这个实验里，Bearer “登出”主要依赖客户端删除 token；这就是无状态 token 的典型特点

## 如何停止

停止并删除容器，但保留镜像和本地文件：

```bash
docker compose down
```

如果只想暂停：

```bash
docker compose stop
```

再次启动暂停的容器：

```bash
docker compose start
```

## 如何查看日志

查看所有服务日志：

```bash
docker compose logs -f
```

只看 Nginx：

```bash
docker compose logs -f nginx
```

只看后端：

```bash
docker compose logs -f backend-a-1 backend-a-2 backend-b backend-auth
```

查看 Nginx 写到宿主机目录的访问日志：

```bash
tail -f nginx/logs/http_access.log
tail -f nginx/logs/https_access.log
tail -f nginx/logs/error.log
```

在容器内检查 Nginx 配置：

```bash
docker compose exec nginx nginx -t
```

修改 Nginx 配置后重新加载：

```bash
docker compose exec nginx nginx -s reload
```

## 完整 Nginx 主配置：`nginx/nginx.conf`

```nginx
# 使用官方 nginx 镜像内置的 nginx 用户运行 worker 进程。
user nginx;

# 根据容器可用 CPU 自动选择 worker 数量，适合本地实验和生产入门配置。
worker_processes auto;

# 把主进程错误日志写到容器标准错误，docker compose logs 可以直接看到。
error_log /var/log/nginx/error.log warn;

# 保存 Nginx 主进程 pid，官方镜像默认会使用这个路径。
pid /var/run/nginx.pid;

events {
    # events 块：配置 Nginx worker 如何处理连接。

    # 每个 worker 最多同时处理 1024 个连接，本实验足够使用。
    worker_connections 1024;
}

http {
    # http 块：所有 HTTP/HTTPS、反向代理、gzip、日志等配置的父级。

    # 引入 MIME 类型映射，保证 .html、.css、.js 等静态文件返回正确 Content-Type。
    include /etc/nginx/mime.types;

    # 找不到 MIME 类型时使用二进制流，避免错误猜测类型。
    default_type application/octet-stream;

    # 自定义访问日志格式，包含上游地址和请求耗时，方便观察反向代理与负载均衡。
    log_format lab_main
        '$remote_addr - $remote_user [$time_local] "$request" '
        '$status $body_bytes_sent "$http_referer" "$http_user_agent" '
        'host="$host" upstream="$upstream_addr" '
        'request_time="$request_time" upstream_time="$upstream_response_time"';

    # 默认访问日志路径；具体 server 里还会分别写 http_access.log 和 https_access.log。
    access_log /var/log/nginx/access.log lab_main;

    # 开启高效文件传输，Nginx 托管静态文件时更接近生产配置。
    sendfile on;

    # 保持连接，减少频繁 TCP 握手。
    keepalive_timeout 65;

    # Docker 内置 DNS 解析器。配合 upstream server resolve 使用，容器名会解析到容器 IP。
    resolver 127.0.0.11 valid=10s ipv6=off;

    # 开启 gzip 压缩，浏览器带 Accept-Encoding: gzip 时可减少传输体积。
    gzip on;

    # 返回 Vary: Accept-Encoding，提醒缓存系统区分压缩和未压缩响应。
    gzip_vary on;

    # 本实验文件较小，降低阈值便于用 curl 观察 gzip 效果。
    gzip_min_length 20;

    # 对代理响应也允许 gzip，便于观察 API JSON 压缩。
    gzip_proxied any;

    # 配置常见可压缩类型；text/html 是 Nginx 默认压缩类型，不需要写入这里。
    gzip_types
        text/plain
        text/css
        text/javascript
        application/javascript
        application/json
        application/xml
        image/svg+xml;

    # 加载站点配置。本项目的 server、location、upstream 都在 conf.d/default.conf。
    include /etc/nginx/conf.d/*.conf;
}
```

## 完整 Nginx 站点配置：`nginx/conf.d/default.conf`

```nginx
# upstream 块：定义 /api/ 请求的后端池。
upstream backend_api_pool {
    # zone 为动态解析的 upstream 保存共享内存状态，server ... resolve 需要它。
    zone backend_api_pool 1m;

    # 不写 least_conn/ip_hash 等算法时，Nginx 默认使用轮询负载均衡。
    server backend-a-1:3000 resolve;

    # 第二个 backend-a 实例，用来观察同一个接口轮流命中不同实例。
    server backend-a-2:3000 resolve;
}

# upstream 块：定义 /admin/ 请求的后端服务。
upstream backend_admin {
    # zone 让 Nginx 可以保存上游解析结果和运行状态。
    zone backend_admin 1m;

    # backend-b 是 Docker Compose 服务名，只在 compose 网络内可解析。
    server backend-b:3000 resolve;
}

# server 块：监听本地 HTTP 端口，经 Docker 映射为 http://localhost:8080。
server {
    # 容器内监听 80，宿主机通过 docker-compose.yml 映射到 8080。
    listen 80;

    # 本地实验使用 localhost；生产环境通常写真实域名。
    server_name localhost;

    # 单独记录 HTTP 访问日志，方便观察 301 跳转。
    access_log /var/log/nginx/http_access.log lab_main;

    # location 块：所有 HTTP 请求都跳转到 HTTPS。
    location / {
        # 本实验宿主机 HTTPS 端口是 8443，所以跳转地址显式写 localhost:8443。
        return 301 https://localhost:8443$request_uri;
    }
}

# server 块：监听 HTTPS，提供静态页面、路径转发、反向代理、负载均衡。
server {
    # 容器内监听 443 并启用 SSL，宿主机通过 docker-compose.yml 映射到 8443。
    listen 443 ssl;

    # 本地实验使用 localhost，和自签名证书的 CN/SAN 保持一致。
    server_name localhost;

    # 指向项目内生成的自签名证书。
    ssl_certificate /etc/nginx/certs/localhost.crt;

    # 指向项目内生成的自签名证书私钥。
    ssl_certificate_key /etc/nginx/certs/localhost.key;

    # 只启用现代 TLS 协议，模拟生产环境的基本安全习惯。
    ssl_protocols TLSv1.2 TLSv1.3;

    # 使用较安全且通用的加密套件，TLSv1.3 套件由 OpenSSL 自动管理。
    ssl_ciphers HIGH:!aNULL:!MD5;

    # 静态文件根目录，由 docker-compose.yml 挂载 ./frontend 到这里。
    root /usr/share/nginx/html;

    # 默认首页文件。
    index index.html;

    # 单独记录 HTTPS 访问日志，能看到静态文件、API、admin 的请求路径和上游地址。
    access_log /var/log/nginx/https_access.log lab_main;

    # location 块：精确匹配首页，直接返回前端 HTML。
    location = / {
        # 首页经常变化，使用 no-cache 让浏览器每次都向 Nginx 确认是否有更新。
        add_header Cache-Control "no-cache" always;

        # 找到 index.html 就返回，否则返回 404，避免目录列表或误匹配。
        try_files /index.html =404;
    }

    # location 块：托管静态资源，并给 CSS/JS/图片设置缓存头。
    location /assets/ {
        # 只允许返回真实存在的静态资源。
        try_files $uri =404;

        # 静态资源设置 1 小时浏览器缓存，便于用 curl 观察 Cache-Control 和 Expires。
        expires 1h;

        # 实验观察用响应头，方便确认命中了静态资源缓存配置。
        add_header X-Lab-Cache "static-assets-1h" always;
    }

    # location 块：把 /api 重定向为 /api/，避免路径少斜杠导致转发规则不一致。
    location = /api {
        # 使用 308 保留原请求方法，比 301 更适合 API 路径规范化。
        return 308 /api/;
    }

    # location 块：/api/ 请求转发到 backend-a 负载均衡池。
    location /api/ {
        # 末尾斜杠会把 /api/ 前缀替换为 /，例如 /api/hello 转给后端 /hello。
        proxy_pass http://backend_api_pool/;

        # 使用 HTTP/1.1，便于保持连接和兼容更多上游服务。
        proxy_http_version 1.1;

        # 把原始 Host 传给后端，让后端知道用户访问的域名。
        proxy_set_header Host $host;

        # 传递客户端真实 IP。
        proxy_set_header X-Real-IP $remote_addr;

        # 追加代理链路 IP，生产排查请求来源常用。
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;

        # 告诉后端用户访问 Nginx 时使用的协议，这里是 https。
        proxy_set_header X-Forwarded-Proto $scheme;

        # 告诉后端原始 Host。
        proxy_set_header X-Forwarded-Host $host;

        # 告诉后端它挂在 /api 前缀下，后端生成链接时可参考。
        proxy_set_header X-Forwarded-Prefix /api;

        # 清理 Connection 头，让 Nginx 自己管理到上游的连接。
        proxy_set_header Connection "";

        # 实验观察用响应头，标记该请求走了 API 转发规则。
        add_header X-Lab-Route "api-to-backend-a-pool" always;

        # 暴露本次命中的上游地址，便于观察轮询负载均衡。
        add_header X-Lab-Upstream $upstream_addr always;
    }

    # location 块：把 /admin 重定向为 /admin/，保持和 /api/ 一样的路径习惯。
    location = /admin {
        # 使用 308 保留原请求方法。
        return 308 /admin/;
    }

    # location 块：/admin/ 请求转发到 backend-b。
    location /admin/ {
        # 末尾斜杠会把 /admin/ 前缀替换为 /，例如 /admin/dashboard 转给后端 /dashboard。
        proxy_pass http://backend_admin/;

        # 使用 HTTP/1.1，便于保持连接。
        proxy_http_version 1.1;

        # 把原始 Host 传给后端。
        proxy_set_header Host $host;

        # 传递客户端真实 IP。
        proxy_set_header X-Real-IP $remote_addr;

        # 追加代理链路 IP。
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;

        # 告诉后端用户访问 Nginx 时使用的协议。
        proxy_set_header X-Forwarded-Proto $scheme;

        # 告诉后端原始 Host。
        proxy_set_header X-Forwarded-Host $host;

        # 告诉后端它挂在 /admin 前缀下。
        proxy_set_header X-Forwarded-Prefix /admin;

        # 清理 Connection 头，让 Nginx 自己管理到上游的连接。
        proxy_set_header Connection "";

        # 实验观察用响应头，标记该请求走了 admin 转发规则。
        add_header X-Lab-Route "admin-to-backend-b" always;

        # 暴露本次命中的上游地址。
        add_header X-Lab-Upstream $upstream_addr always;
    }

    # location 块：兜底返回前端文件，便于以后扩展前端路由。
    location / {
        # 首页不做强缓存，避免学习时改了 HTML 但浏览器不刷新。
        add_header Cache-Control "no-cache" always;

        # 优先找真实文件，再找目录，最后回退到 index.html。
        try_files $uri $uri/ /index.html;
    }
}
```

## 学习笔记 1：Nginx 托管前端静态文件

### 这个功能解决什么问题

前端 HTML、CSS、JS、图片这类静态文件不需要交给后端应用处理。生产中常让 Nginx 直接托管静态资源，因为 Nginx 处理静态文件高效、配置简单，也能统一加缓存头、gzip 和日志。

### Nginx 配置是什么

相关配置在 HTTPS `server` 块里：

```nginx
root /usr/share/nginx/html;
index index.html;

location = / {
    add_header Cache-Control "no-cache" always;
    try_files /index.html =404;
}

location /assets/ {
    try_files $uri =404;
    expires 1h;
    add_header X-Lab-Cache "static-assets-1h" always;
}

location / {
    add_header Cache-Control "no-cache" always;
    try_files $uri $uri/ /index.html;
}
```

`docker-compose.yml` 把本地 `./frontend` 挂载到容器内 `/usr/share/nginx/html`，所以 Nginx 读取的是项目里的前端文件。

### 请求从浏览器到后端的完整路径

访问首页时没有后端参与：

```text
浏览器
  -> https://localhost:8443/
  -> Docker 把宿主机 8443 转到 nginx 容器 443
  -> Nginx HTTPS server
  -> location = /
  -> /usr/share/nginx/html/index.html
  -> 返回 HTML
```

访问静态资源时：

```text
浏览器
  -> https://localhost:8443/assets/app.js
  -> Docker 8443:443
  -> Nginx HTTPS server
  -> location /assets/
  -> /usr/share/nginx/html/assets/app.js
  -> 返回 JS，并附带缓存头
```

### curl 如何验证

```bash
curl -k -I https://localhost:8443/
curl -k https://localhost:8443/
curl -k -I https://localhost:8443/assets/app.js
```

重点观察：

```text
HTTP/1.1 200 OK
Content-Type: text/html
Cache-Control: no-cache
```

静态资源重点观察：

```text
HTTP/1.1 200 OK
Content-Type: application/javascript
Expires: ...
Cache-Control: max-age=3600
X-Lab-Cache: static-assets-1h
```

### 常见错误和排查方法

| 现象 | 常见原因 | 排查 |
| --- | --- | --- |
| 首页 404 | `frontend/index.html` 没挂载到 `/usr/share/nginx/html` | `docker compose exec nginx ls -R /usr/share/nginx/html` |
| JS/CSS 404 | 文件路径写错，或 `assets` 目录缺文件 | `curl -k -I https://localhost:8443/assets/app.js` |
| Content-Type 不对 | 没有加载 `mime.types` | 检查 `nginx/nginx.conf` 里的 `include /etc/nginx/mime.types;` |
| 修改页面后浏览器没变 | 浏览器缓存 | 首页用了 `no-cache`，也可以强刷浏览器或用 curl 验证 |

## 学习笔记 2：Nginx 反向代理到后端 API

### 这个功能解决什么问题

反向代理让浏览器只访问一个入口地址，由 Nginx 代替浏览器访问内部后端服务。生产里这样可以隐藏后端地址、统一 TLS、统一日志、统一限流和统一路径规则。

### Nginx 配置是什么

```nginx
upstream backend_api_pool {
    zone backend_api_pool 1m;
    server backend-a-1:3000 resolve;
    server backend-a-2:3000 resolve;
}

location /api/ {
    proxy_pass http://backend_api_pool/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Prefix /api;
    proxy_set_header Connection "";
    add_header X-Lab-Route "api-to-backend-a-pool" always;
    add_header X-Lab-Upstream $upstream_addr always;
}
```

注意 `proxy_pass http://backend_api_pool/;` 末尾有 `/`。这表示 Nginx 会把匹配到的 `/api/` 前缀替换成 `/`，所以 `/api/hello` 到后端会变成 `/hello`。

### 请求从浏览器到后端的完整路径

```text
浏览器
  -> https://localhost:8443/api/hello
  -> Docker 8443:443
  -> Nginx HTTPS server
  -> location /api/
  -> proxy_pass http://backend_api_pool/
  -> backend-a-1:3000/hello 或 backend-a-2:3000/hello
  -> Express 返回 JSON
  -> Nginx 返回给浏览器
```

### curl 如何验证

```bash
curl -sk https://localhost:8443/api/hello
curl -sk -I https://localhost:8443/api/hello
```

响应体里重点看：

```json
{
  "service": "backend-a",
  "instance": "backend-a-1",
  "path": "/hello",
  "forwarded": {
    "proto": "https",
    "prefix": "/api"
  }
}
```

响应头里重点看：

```text
X-Lab-Route: api-to-backend-a-pool
X-Lab-Upstream: 172.x.x.x:3000
```

### 常见错误和排查方法

| 现象 | 常见原因 | 排查 |
| --- | --- | --- |
| 502 Bad Gateway | 后端没启动、服务名写错、容器网络不通 | `docker compose ps`，`docker compose logs backend-a-1 backend-a-2` |
| 后端收到 `/api/hello` 而不是 `/hello` | `proxy_pass` 末尾斜杠写法不同 | 对比 `proxy_pass http://backend_api_pool/;` 和 `proxy_pass http://backend_api_pool;` |
| 后端不知道原始协议 | 没传 `X-Forwarded-Proto` | 请求 `/api/headers` 看后端收到的请求头 |
| curl HTTPS 报证书错误 | 自签名证书未被系统信任 | 本地实验 curl 使用 `-k` |

## 学习笔记 3：Nginx 按路径转发

### 这个功能解决什么问题

生产里经常一个域名承载多个服务：`/` 是前端，`/api/` 是业务 API，`/admin/` 是后台管理。路径转发可以让用户只记一个域名，内部服务按路径拆分。

### Nginx 配置是什么

```nginx
location = / {
    add_header Cache-Control "no-cache" always;
    try_files /index.html =404;
}

location /api/ {
    proxy_pass http://backend_api_pool/;
    proxy_set_header X-Forwarded-Prefix /api;
}

location /admin/ {
    proxy_pass http://backend_admin/;
    proxy_set_header X-Forwarded-Prefix /admin;
}

location / {
    add_header Cache-Control "no-cache" always;
    try_files $uri $uri/ /index.html;
}
```

路径规范化配置：

```nginx
location = /api {
    return 308 /api/;
}

location = /admin {
    return 308 /admin/;
}
```

### 请求从浏览器到后端的完整路径

```text
/ 
  -> Nginx location = /
  -> 返回 frontend/index.html

/api/hello
  -> Nginx location /api/
  -> backend-a 池里的 /hello

/admin/dashboard
  -> Nginx location /admin/
  -> backend-b 的 /dashboard
```

### curl 如何验证

```bash
curl -sk https://localhost:8443/
curl -sk https://localhost:8443/api/hello
curl -sk https://localhost:8443/admin/dashboard
curl -sk -I https://localhost:8443/api
curl -sk -I https://localhost:8443/admin
```

重点观察：

```text
/api        -> HTTP/1.1 308 Permanent Redirect, Location: /api/
/admin      -> HTTP/1.1 308 Permanent Redirect, Location: /admin/
/api/hello  -> service 是 backend-a
/admin/...  -> service 是 backend-b
```

### 常见错误和排查方法

| 现象 | 常见原因 | 排查 |
| --- | --- | --- |
| `/api/hello` 返回前端 HTML | `/api/` location 没匹配上，或配置没有 reload | `docker compose exec nginx nginx -T` 查看实际加载配置 |
| `/admin/dashboard` 404 | 后端路径和 Nginx 前缀替换理解不一致 | 本配置会把 `/admin/dashboard` 转成后端 `/dashboard` |
| `/api` 行为和 `/api/` 不一致 | 少了精确匹配重定向 | 检查 `location = /api` |
| 路径转发修改后没生效 | 容器里仍是旧配置 | `docker compose exec nginx nginx -s reload` |

## 学习笔记 4：HTTP 到 HTTPS 的跳转

### 这个功能解决什么问题

生产环境通常希望用户即使输入 `http://`，也会自动跳到 `https://`。这样可以减少明文传输，保证入口协议统一。

### Nginx 配置是什么

```nginx
server {
    listen 80;
    server_name localhost;
    access_log /var/log/nginx/http_access.log lab_main;

    location / {
        return 301 https://localhost:8443$request_uri;
    }
}
```

本实验宿主机 HTTP 是 `8080`，HTTPS 是 `8443`。容器内部仍然是标准的 `80` 和 `443`。

### 请求从浏览器到后端的完整路径

HTTP 跳转阶段没有后端参与：

```text
浏览器
  -> http://localhost:8080/api/hello
  -> Docker 8080:80
  -> Nginx HTTP server
  -> location /
  -> 返回 301 Location: https://localhost:8443/api/hello
```

浏览器跟随跳转后：

```text
浏览器
  -> https://localhost:8443/api/hello
  -> Nginx HTTPS server
  -> location /api/
  -> backend-a 池
```

### curl 如何验证

只看跳转响应：

```bash
curl -I http://localhost:8080/api/hello
```

跟随跳转并跳过自签名证书校验：

```bash
curl -k -L http://localhost:8080/api/hello
```

重点观察：

```text
HTTP/1.1 301 Moved Permanently
Location: https://localhost:8443/api/hello
```

### 常见错误和排查方法

| 现象 | 常见原因 | 排查 |
| --- | --- | --- |
| 跳到了 `https://localhost/...` 后打不开 | 本实验 HTTPS 映射端口是 `8443`，不是宿主机 `443` | 检查 `return 301 https://localhost:8443$request_uri;` |
| 无限重定向 | 反向代理链路里错误判断协议 | 本实验 HTTP 和 HTTPS 是两个独立 server，先用 `curl -I` 看 Location |
| `curl -L` 后证书失败 | 跳到 HTTPS 后遇到自签名证书 | 加 `-k` |
| HTTP 没跳转 | 访问端口错了，或 Nginx 没启动 | 使用 `http://localhost:8080`，再看 `docker compose ps` |

## 学习笔记 5：自签名证书提供本地 HTTPS

### 这个功能解决什么问题

HTTPS 需要证书。生产环境一般用 CA 签发的证书，本地学习可以用自签名证书模拟 TLS 握手、HTTPS server、证书路径和 curl 验证。

### Nginx 配置是什么

```nginx
server {
    listen 443 ssl;
    server_name localhost;

    ssl_certificate /etc/nginx/certs/localhost.crt;
    ssl_certificate_key /etc/nginx/certs/localhost.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
}
```

证书文件在项目内：

```text
nginx/certs/localhost.crt
nginx/certs/localhost.key
```

如果要重新生成证书：

```bash
openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
  -keyout nginx/certs/localhost.key \
  -out nginx/certs/localhost.crt \
  -subj "/C=CN/ST=Local/L=NginxLab/O=NginxLab/OU=Dev/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

### 请求从浏览器到后端的完整路径

```text
浏览器
  -> TLS ClientHello 到 localhost:8443
  -> Docker 8443:443
  -> Nginx 使用 localhost.crt 和 localhost.key 完成 TLS 握手
  -> 握手成功后进入 HTTPS server
  -> 按 location 处理静态文件、/api/ 或 /admin/
```

### curl 如何验证

查看证书和 TLS 握手细节：

```bash
curl -vk https://localhost:8443/
```

只看 HTTPS 响应头：

```bash
curl -k -I https://localhost:8443/
```

查看证书内容：

```bash
openssl x509 -in nginx/certs/localhost.crt -noout -subject -issuer -dates -ext subjectAltName
```

重点观察：

```text
subject=... CN=localhost
issuer=... CN=localhost
X509v3 Subject Alternative Name:
    DNS:localhost, IP Address:127.0.0.1
```

### 常见错误和排查方法

| 现象 | 常见原因 | 排查 |
| --- | --- | --- |
| curl 报 `SSL certificate problem` | 自签名证书不被系统信任 | 本地实验使用 `curl -k` |
| 浏览器提示不安全 | 自签名证书正常行为 | 继续访问或把证书加入本机信任，仅限本地实验 |
| Nginx 启动失败提示证书不存在 | certs 没挂载或文件名写错 | `docker compose exec nginx ls -l /etc/nginx/certs` |
| 访问 `127.0.0.1` 证书名称错误 | 证书没有 IP SAN | 本项目证书已包含 `IP:127.0.0.1` |

## 学习笔记 6：/api/ 简单轮询负载均衡

### 这个功能解决什么问题

生产中一个 API 服务通常会有多个实例。Nginx 可以把请求分发到多个上游实例，提高吞吐，也能在实例滚动发布时保持统一入口。

### Nginx 配置是什么

```nginx
upstream backend_api_pool {
    zone backend_api_pool 1m;
    server backend-a-1:3000 resolve;
    server backend-a-2:3000 resolve;
}

location /api/ {
    proxy_pass http://backend_api_pool/;
    add_header X-Lab-Upstream $upstream_addr always;
}
```

没有配置 `least_conn`、`ip_hash` 或权重时，Nginx 默认就是轮询。

### 请求从浏览器到后端的完整路径

```text
第 1 次 /api/hello
  -> Nginx
  -> backend-a-1:3000/hello

第 2 次 /api/hello
  -> Nginx
  -> backend-a-2:3000/hello

第 3 次 /api/hello
  -> Nginx
  -> backend-a-1:3000/hello
```

实际顺序可能因为连接复用、健康状态或重启略有变化，但连续多次请求应能看到两个实例都被命中。

### curl 如何验证

```bash
for i in 1 2 3 4 5 6; do
  curl -sk https://localhost:8443/api/hello
  echo
done
```

也可以看响应头：

```bash
for i in 1 2 3 4 5 6; do
  curl -sk -I https://localhost:8443/api/hello | grep -i 'x-lab-upstream'
done
```

重点观察响应体里的 `instance`：

```text
"instance":"backend-a-1"
"instance":"backend-a-2"
```

### 常见错误和排查方法

| 现象 | 常见原因 | 排查 |
| --- | --- | --- |
| 只命中一个实例 | 另一个实例没启动或不健康 | `docker compose ps`，`docker compose logs backend-a-2` |
| Nginx 启动失败提示 upstream zone | `zone` 太小或缺失，动态解析需要共享内存 | 本项目使用 `zone backend_api_pool 1m;` |
| Nginx 无法解析 backend-a-1 | 不在 Docker Compose 网络内，或服务名写错 | `docker compose exec nginx getent hosts backend-a-1` |
| 某个实例返回 500 | 后端应用自身错误 | `docker compose logs backend-a-1 backend-a-2` |

## 学习笔记 7：gzip、静态资源缓存头、请求日志

### 这个功能解决什么问题

gzip 减少传输体积；静态资源缓存头减少重复下载；请求日志帮助排查请求路径、状态码、耗时和上游地址。这三类能力是 Nginx 在生产入口层非常常见的基础能力。

### Nginx 配置是什么

gzip 配置在 `http` 块：

```nginx
gzip on;
gzip_vary on;
gzip_min_length 20;
gzip_proxied any;
gzip_types
    text/plain
    text/css
    text/javascript
    application/javascript
    application/json
    application/xml
    image/svg+xml;
```

静态资源缓存头在 `/assets/`：

```nginx
location /assets/ {
    try_files $uri =404;
    expires 1h;
    add_header X-Lab-Cache "static-assets-1h" always;
}
```

请求日志格式和日志文件：

```nginx
log_format lab_main
    '$remote_addr - $remote_user [$time_local] "$request" '
    '$status $body_bytes_sent "$http_referer" "$http_user_agent" '
    'host="$host" upstream="$upstream_addr" '
    'request_time="$request_time" upstream_time="$upstream_response_time"';

access_log /var/log/nginx/access.log lab_main;
access_log /var/log/nginx/http_access.log lab_main;
access_log /var/log/nginx/https_access.log lab_main;
```

### 请求从浏览器到后端的完整路径

gzip 和缓存头发生在 Nginx 返回响应阶段：

```text
浏览器请求 /assets/app.js
  -> Nginx 找到静态文件
  -> Nginx 根据 expires 生成缓存头
  -> 如果请求头包含 Accept-Encoding: gzip，Nginx 压缩响应
  -> Nginx 写访问日志
  -> 返回给浏览器
```

API 日志路径：

```text
浏览器请求 /api/hello
  -> Nginx 转发给 backend-a
  -> backend-a 返回 JSON
  -> Nginx 写 upstream 地址、request_time、upstream_time
  -> 返回给浏览器
```

### curl 如何验证

验证 gzip：

```bash
curl -skI -H 'Accept-Encoding: gzip' https://localhost:8443/assets/app.js
```

重点观察：

```text
Content-Encoding: gzip
Vary: Accept-Encoding
```

验证静态资源缓存头：

```bash
curl -skI https://localhost:8443/assets/styles.css
```

重点观察：

```text
Expires: ...
Cache-Control: max-age=3600
X-Lab-Cache: static-assets-1h
```

验证请求日志：

```bash
curl -sk https://localhost:8443/api/hello
tail -n 5 nginx/logs/https_access.log
```

重点观察日志里的字段：

```text
"GET /api/hello HTTP/1.1" 200
upstream="172.x.x.x:3000"
request_time="..."
upstream_time="..."
```

### 常见错误和排查方法

| 现象 | 常见原因 | 排查 |
| --- | --- | --- |
| 没有 `Content-Encoding: gzip` | curl 没带 `Accept-Encoding: gzip`，文件太小，MIME 类型不在 `gzip_types` | 使用 `curl -H 'Accept-Encoding: gzip'`，检查 `gzip_min_length` 和 `gzip_types` |
| 首页没有 `max-age=3600` | 首页故意配置 `no-cache`，只有 `/assets/` 强缓存 | 用 `/assets/app.js` 验证 |
| 日志文件为空 | 没有发请求，或 volume 没挂载 | `docker compose logs nginx`，`ls -l nginx/logs` |
| upstream 字段是 `-` | 请求没有走代理，比如访问的是静态文件 | 用 `/api/hello` 或 `/admin/dashboard` 验证 |

## 完整 curl 测试清单

启动项目后，可以按下面顺序跑一遍：

```bash
# 1. HTTP 会跳转到 HTTPS
curl -I http://localhost:8080/

# 2. 跟随 HTTP -> HTTPS 跳转
curl -k -L http://localhost:8080/api/hello

# 3. HTTPS 首页
curl -k -I https://localhost:8443/

# 4. 静态资源和缓存头
curl -k -I https://localhost:8443/assets/app.js

# 5. gzip
curl -k -I -H 'Accept-Encoding: gzip' https://localhost:8443/assets/app.js

# 6. API 反向代理
curl -k https://localhost:8443/api/hello

# 7. Admin 路径转发
curl -k https://localhost:8443/admin/dashboard

# 8. /api 规范化到 /api/
curl -k -I https://localhost:8443/api

# 9. 负载均衡，观察 instance 在 backend-a-1 和 backend-a-2 之间变化
for i in 1 2 3 4 5 6; do
  curl -sk https://localhost:8443/api/hello
  echo
done

# 10. 请求日志，先发请求再看日志
curl -sk https://localhost:8443/api/hello
tail -n 5 nginx/logs/https_access.log
```

## Docker Compose 编排说明

`docker-compose.yml` 使用官方 Nginx 镜像：

```yaml
nginx:
  image: nginx:1.29-alpine
```

端口映射：

```yaml
ports:
  - "8080:80"
  - "8443:443"
```

后端服务没有暴露到宿主机，只通过 Compose 网络给 Nginx 访问：

```yaml
backend-a-1:
  expose:
    - "3000"

backend-a-2:
  expose:
    - "3000"

backend-b:
  expose:
    - "3000"
```

这样你访问不到 `localhost:3000`，必须从 Nginx 入口访问。这更接近生产里的“入口层 + 内部服务”结构。

## 后端接口说明

backend-a 提供：

```text
GET /          返回 backend-a 根信息
GET /hello     返回 hello JSON
GET /health    给 Docker healthcheck 使用
GET /headers   返回后端收到的请求头
```

backend-b 提供：

```text
GET /           返回 backend-b 根信息
GET /hello      返回 hello JSON
GET /dashboard  返回 admin dashboard JSON
GET /health     给 Docker healthcheck 使用
GET /headers    返回后端收到的请求头
```

因为 Nginx 对 `/api/` 和 `/admin/` 使用了带尾斜杠的 `proxy_pass`，所以：

```text
/api/hello        -> backend-a 的 /hello
/api/headers      -> backend-a 的 /headers
/admin/dashboard  -> backend-b 的 /dashboard
/admin/headers    -> backend-b 的 /headers
```

## 端口和路径总览

| 入口 | 作用 |
| --- | --- |
| `http://localhost:8080/` | HTTP 入口，只负责 301 跳转到 HTTPS。 |
| `https://localhost:8443/` | HTTPS 首页，由 Nginx 返回静态 HTML。 |
| `https://localhost:8443/assets/app.js` | 静态资源，由 Nginx 返回，带缓存头，可 gzip。 |
| `https://localhost:8443/api/hello` | Nginx 反向代理到 backend-a 负载均衡池。 |
| `https://localhost:8443/admin/dashboard` | Nginx 反向代理到 backend-b。 |

## 常用排查命令

```bash
# 查看容器状态
docker compose ps

# 查看 Nginx 实际加载的完整配置
docker compose exec nginx nginx -T

# 检查 Nginx 配置语法
docker compose exec nginx nginx -t

# 查看 Nginx 能否解析后端服务名
docker compose exec nginx getent hosts backend-a-1
docker compose exec nginx getent hosts backend-a-2
docker compose exec nginx getent hosts backend-b

# 查看后端健康检查接口
docker compose exec backend-a-1 node -e "fetch('http://127.0.0.1:3000/health').then(r=>r.text()).then(console.log)"
docker compose exec backend-a-2 node -e "fetch('http://127.0.0.1:3000/health').then(r=>r.text()).then(console.log)"
docker compose exec backend-b node -e "fetch('http://127.0.0.1:3000/health').then(r=>r.text()).then(console.log)"
```

## 这个实验和生产环境的差异

这个项目刻意保持简单，方便学习。生产环境还会继续考虑：

| 生产问题 | 本实验状态 |
| --- | --- |
| 正式证书 | 本实验使用自签名证书。 |
| 证书自动续期 | 本实验不做自动续期。 |
| HTTP/2 或 HTTP/3 | 本实验只启用基础 HTTPS。 |
| 安全响应头 | 本实验聚焦代理、静态文件、gzip、日志。 |
| 限流和熔断 | 本实验没有配置 `limit_req` 或主动熔断。 |
| 后端健康摘除 | 本实验依赖 Docker healthcheck 启动顺序，Nginx upstream 未配置高级健康检查。 |
| 静态资源 hash | 本实验用 1 小时缓存，生产常配合 hash 文件名使用更长缓存。 |
