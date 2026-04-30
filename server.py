from http.server import BaseHTTPRequestHandler, HTTPServer
import json
from urllib.parse import parse_qs, urlparse


HOST = "127.0.0.1"
PORT = 8001


STATUS_LESSONS = {
    200: ("OK", "Request succeeded."),
    301: ("Moved Permanently", "The resource has a new permanent URL."),
    302: ("Found", "The resource is temporarily available at another URL."),
    400: ("Bad Request", "The client sent data the server cannot understand."),
    401: ("Unauthorized", "The client must authenticate before accessing this resource."),
    403: ("Forbidden", "The client is authenticated or known, but not allowed."),
    404: ("Not Found", "The requested resource does not exist."),
    500: ("Internal Server Error", "The server hit an unexpected problem."),
}


class LearningHTTPHandler(BaseHTTPRequestHandler):
    def send_json(self, status_code, data, extra_headers=None):
        body = json.dumps(data, separators=(",", ":")).encode("utf-8")

        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        if extra_headers is not None:
            for name, value in extra_headers.items():
                self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def send_redirect(self, status_code, location):
        name, meaning = STATUS_LESSONS[status_code]
        self.send_json(status_code, {
            "status": status_code,
            "name": name,
            "message": meaning,
            "location": location,
        }, {"Location": location})

    def send_status_lesson(self, status_code):
        name, meaning = STATUS_LESSONS[status_code]
        headers = None

        if status_code in (301, 302):
            self.send_redirect(status_code, "/hello")
            return

        if status_code == 401:
            # 401 常常配合 WWW-Authenticate 告诉客户端应该如何认证。
            headers = {"WWW-Authenticate": "Bearer"}

        self.send_json(status_code, {
            "status": status_code,
            "name": name,
            "message": meaning,
        }, headers)

    def read_request_body(self):
        # 读取请求头：请求头在 self.headers 里，像字典一样用 get() 读取。
        content_length = int(self.headers.get("Content-Length", "0"))

        # 读取 POST 请求体：按照 Content-Length 指定的字节数，从 self.rfile 读取。
        return self.rfile.read(content_length).decode("utf-8")

    def content_type(self):
        # Content-Type 可能带参数，例如 "application/json; charset=utf-8"。
        return self.headers.get("Content-Type", "").split(";")[0].strip()

    def do_GET(self):
        path = urlparse(self.path).path

        # 读取路径：BaseHTTPRequestHandler 会把 URL 放在 self.path 里。
        if path == "/hello":
            self.send_json(200, {"message": "hello"})
            return

        if path == "/status":
            self.send_json(200, {
                "message": "Try GET /status/<code>",
                "codes": {str(code): name for code, (name, _) in STATUS_LESSONS.items()},
                "redirect_examples": ["/old-hello", "/temporary-hello"],
            })
            return

        if path.startswith("/status/"):
            code_text = path[len("/status/"):]
            if not code_text.isdigit():
                self.send_json(400, {
                    "error": "bad_request",
                    "message": "Status code must be a number, such as /status/404",
                })
                return

            status_code = int(code_text)
            if status_code not in STATUS_LESSONS:
                self.send_json(404, {
                    "error": "not_found",
                    "message": "This lesson only covers 200, 301, 302, 400, 401, 403, 404, and 500",
                })
                return
                            


            self.send_status_lesson(status_code)
            return

        if path == "/old-hello":
            self.send_redirect(301, "/hello")
            return

        if path == "/temporary-hello":
            self.send_redirect(302, "/hello")
            return

        if path == "/broken":
            self.send_status_lesson(500)
            return

        if path == "/profile":
            # 读取请求头：Authorization 也是普通请求头，可以从 self.headers 读取。
            authorization = self.headers.get("Authorization")

            if authorization is None:
                self.send_json(401, {
                    "error": "unauthorized",
                    "message": "Missing Authorization header",
                })
                return

            # 处理 Bearer token：常见格式是 "Authorization: Bearer <token>"。
            prefix = "Bearer "
            if not authorization.startswith(prefix):
                self.send_json(403, {
                    "error": "forbidden",
                    "message": "Authorization must use Bearer token",
                })
                return

            token = authorization[len(prefix):]
            if token != "demo-token":
                self.send_json(403, {
                    "error": "forbidden",
                    "message": "Invalid token",
                })
                return

            self.send_json(200, {"user": "demo"})
            return

        self.send_json(404, {"error": "not_found", "message": "No such endpoint"})

    def do_POST(self):
        path = urlparse(self.path).path

        # 读取路径：POST 和 GET 一样，都可以从 self.path 判断访问的是哪个接口。
        if path == "/form":
            if self.content_type() != "application/x-www-form-urlencoded":
                self.send_json(415, {
                    "error": "unsupported_media_type",
                    "message": "Please use Content-Type: application/x-www-form-urlencoded",
                })
                return

            body = self.read_request_body()

            # 解析 form-urlencoded：parse_qs 会把 "name=codex&topic=http" 解析成字典。
            # 它默认把每个字段值放进列表里，这里取第一个值，方便返回更容易读的 JSON。
            parsed = parse_qs(body)
            received = {key: values[0] for key, values in parsed.items()}
            self.send_json(200, {"received": received})
            return

        if path == "/json":
            if self.content_type() != "application/json":
                self.send_json(415, {
                    "error": "unsupported_media_type",
                    "message": "Please use Content-Type: application/json",
                })
                return

            body = self.read_request_body()
            try:
                # 解析 JSON：json.loads 会把 JSON 字符串转成 Python 的 dict/list 等对象。
                received = json.loads(body)
            except json.JSONDecodeError:
                self.send_json(400, {
                    "error": "bad_request",
                    "message": "Request body is not valid JSON",
                })
                return

            self.send_json(200, {"received": received})
            return

        self.send_json(404, {"error": "not_found", "message": "No such endpoint"})


def main():
    server = HTTPServer((HOST, PORT), LearningHTTPHandler)
    print(f"Listening on http://{HOST}:{PORT}")
    server.serve_forever()


if __name__ == "__main__":
    main()
