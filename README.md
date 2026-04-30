# Python HTTP Learning Server

一个用 Python 标准库写的小型本地 HTTP 服务器，用来学习 GET、POST、请求头、响应头、Content-Type、Accept、Authorization: Bearer、状态码和重定向。

## 启动

```bash
python3 server.py
```

服务器会绑定到：

```text
http://127.0.0.1:8001
```

## 测试命令

### GET /hello

```bash
curl -i http://127.0.0.1:8001/hello
```

### POST /form

```bash
curl -i \
  -X POST http://127.0.0.1:8001/form \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d 'name=codex&topic=http'
```

### POST /json

```bash
curl -i \
  -X POST http://127.0.0.1:8001/json \
  -H 'Content-Type: application/json' \
  -d '{"name":"codex","topic":"http"}'
```

### GET /profile，带正确 token

```bash
curl -i \
  http://127.0.0.1:8001/profile \
  -H 'Authorization: Bearer demo-token'
```

### GET /profile，不带 token

```bash
curl -i http://127.0.0.1:8001/profile
```

### GET /profile，带错误 token

```bash
curl -i \
  http://127.0.0.1:8001/profile \
  -H 'Authorization: Bearer wrong-token'
```

### GET /status，查看本课状态码

```bash
curl -i http://127.0.0.1:8001/status
```

### GET /status/200

```bash
curl -i http://127.0.0.1:8001/status/200
```

### GET /status/301，永久重定向

```bash
curl -i http://127.0.0.1:8001/status/301
```

跟随重定向：

```bash
curl -i -L http://127.0.0.1:8001/status/301
```

### GET /status/302，临时重定向

```bash
curl -i http://127.0.0.1:8001/status/302
```

跟随重定向：

```bash
curl -i -L http://127.0.0.1:8001/status/302
```

### GET /status/400

```bash
curl -i http://127.0.0.1:8001/status/400
```

### GET /status/401

```bash
curl -i http://127.0.0.1:8001/status/401
```

### GET /status/403

```bash
curl -i http://127.0.0.1:8001/status/403
```

### GET /status/404

```bash
curl -i http://127.0.0.1:8001/status/404
```

### GET /status/500

```bash
curl -i http://127.0.0.1:8001/status/500
```

### 语义化重定向示例

```bash
curl -i http://127.0.0.1:8001/old-hello
curl -i http://127.0.0.1:8001/temporary-hello
```

## 简短解释

### 状态码是什么

HTTP 状态码是服务器放在响应状态行里的数字，用来告诉客户端这次请求的结果。

例如：

```text
HTTP/1.0 200 OK
HTTP/1.0 404 Not Found
```

本项目下一课重点演示这些状态码：

```text
200 OK：请求成功。
301 Moved Permanently：资源已经永久搬到新地址。
302 Found：资源临时在另一个地址。
400 Bad Request：客户端发来的请求有问题。
401 Unauthorized：需要先认证。
403 Forbidden：服务器理解请求，但拒绝访问。
404 Not Found：资源不存在。
500 Internal Server Error：服务器内部出错。
```

### 301 和 302 的 Location

301 和 302 都是重定向。服务器会在响应头里放 `Location`，告诉客户端下一步应该访问哪里。

例如：

```text
HTTP/1.0 301 Moved Permanently
Location: /hello
```

`curl -i` 会显示响应头，但默认不会自动访问 `Location`。

`curl -i -L` 会跟随重定向，继续请求新的地址。

### Accept 是什么

`Accept` 是请求头，表示客户端希望服务器返回什么格式的内容。

例如：

```text
Accept: application/json
```

意思是：“我更希望你返回 JSON。”

这个项目为了教学简单，没有根据 `Accept` 做复杂协商，所有接口都直接返回 JSON。

### Content-Type 是什么

`Content-Type` 可以出现在请求头，也可以出现在响应头。

在请求里，它告诉服务器：“我发给你的请求体是什么格式。”

例如：

```text
Content-Type: application/json
```

表示请求体是 JSON。

在响应里，它告诉客户端：“我返回给你的响应体是什么格式。”

例如本项目的响应：

```text
Content-Type: application/json
```

表示响应体是 JSON。

### 为什么 GET 通常没有请求体

GET 通常用来“获取资源”，请求信息一般放在路径或查询参数里。

例如：

```text
GET /hello
GET /search?q=http
```

HTTP 标准并不是绝对禁止 GET 请求体，但很多服务器、代理、客户端不会依赖它，所以实践中 GET 通常没有请求体。

### 为什么 POST 常常有 Content-Type

POST 常常用来提交数据，数据放在请求体里。

服务器必须知道请求体是什么格式，才能正确解析它，所以 POST 常常需要 `Content-Type`。

例如：

```text
Content-Type: application/x-www-form-urlencoded
Content-Type: application/json
```

### Authorization: Bearer 是什么

`Authorization` 是请求头，用来携带身份认证信息。

Bearer token 的格式通常是：

```text
Authorization: Bearer <token>
```

含义是：“持有这个 token 的请求者被认为有对应权限。”

本项目只接受：

```text
Authorization: Bearer demo-token
```
