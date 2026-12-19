"""第二阶段真实 HTTP 接口验收测试支撑：启动真实 uvicorn 服务与临时 SQLite。

设计约束：
- 仅在检测到全栈实现（SourceCode/backend/app/main.py）时运行；当前仅含第一阶段的
  检出由 conftest.py 中 phase2_server 夹具显式跳过，不计为通过。
- 每个测试使用独立临时 SQLite 文件、独立随机管理员凭据与随机 JWT 密钥；
  测试重启时复用同一 SQLite 文件与同一 JWT 密钥。
- 所有请求通过 httpx 发送真实 HTTP 请求，不使用任何 mock 或内存假数据。
"""

from __future__ import annotations

import contextlib
import os
import re
import secrets
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any


_SECRET_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (
        re.compile(
            r'("(?:token|password|new_password|password_hash|passwordHash|'
            r'secret|jwt_secret|JWT_SECRET|access_token|accessToken)"\s*:\s*)"[^"]*"'
        ),
        r'\1"<REDACTED>"',
    ),
    (
        re.compile(r"(?i)(authorization\s*[:=]\s*)(?:bearer\s+)?[^\s\"',}\r\n]+"),
        r"\1<REDACTED>",
    ),
    (
        re.compile(r"(?i)(cookie\s*[:=]\s*)[^\r\n]+"),
        r"\1<REDACTED>",
    ),
    (
        re.compile(r"(?i)(studywell_token=)[^;\s\"']+"),
        r"\1<REDACTED>",
    ),
    (
        re.compile(r"(?i)(bearer\s+)[A-Za-z0-9._~+/=-]+"),
        r"\1<REDACTED>",
    ),
    (
        re.compile(
            r"(?i)(STUDYWELL_(?:JWT_SECRET|ADMIN_PASSWORD|ADMIN_USERNAME)=)[^\s\"']+"
        ),
        r"\1<REDACTED>",
    ),
    (
        re.compile(r"(?i)(\"(?:username)\"\s*:\s*)\"[^\"]*\""),
        r'\1"<REDACTED>"',
    ),
]


def sanitize_sensitive_text(text: str) -> str:
    """脱敏：去除响应/日志中的凭据、Token、Cookie、密钥与密码字段。"""
    result = text
    for pattern, replacement in _SECRET_PATTERNS:
        result = pattern.sub(replacement, result)
    return result


def resolve_backend_dir() -> Path | None:
    """定位包含全栈实现 app/main.py 的 SourceCode/backend 目录。"""
    env_backend = os.environ.get("STUDYWELL_BACKEND_DIR")
    if env_backend:
        backend = Path(env_backend).resolve()
        if (backend / "app" / "main.py").is_file():
            return backend

    candidates: list[Path] = []
    env_root = os.environ.get("STUDYWELL_REPO_ROOT")
    if env_root:
        candidates.append(Path(env_root).resolve())
    candidates.extend(Path(__file__).resolve().parents)

    for root in candidates:
        backend = root / "SourceCode" / "backend"
        if (
            (backend / "app" / "main.py").is_file()
            and (root / "SourceCode" / "db" / "schema.sql").is_file()
        ):
            return backend
    return None


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _strip_proxy_env(env: dict[str, str]) -> None:
    for key in (
        "HTTP_PROXY",
        "HTTPS_PROXY",
        "ALL_PROXY",
        "NO_PROXY",
        "http_proxy",
        "https_proxy",
        "all_proxy",
        "no_proxy",
    ):
        env.pop(key, None)


class ServerHandle:
    """管理真实 uvicorn 子进程（支持使用同一 SQLite 文件重启）。"""

    def __init__(
        self,
        *,
        backend_dir: Path,
        db_path: Path,
        jwt_secret: str,
        admin_username: str,
        admin_password: str,
        frontend_dist: Path | None = None,
        log_dir: Path | None = None,
        host: str = "127.0.0.1",
        startup_timeout: float = 25.0,
    ) -> None:
        self.backend_dir = backend_dir
        self.db_path = db_path
        self.jwt_secret = jwt_secret
        self.admin_username = admin_username
        self.admin_password = admin_password
        self.frontend_dist = frontend_dist
        self.log_dir = log_dir or db_path.parent
        self.host = host
        self.startup_timeout = startup_timeout
        self.port: int | None = None
        self.process: subprocess.Popen | None = None
        self._log_handle: Any = None
        self._log_files: list[Path] = []
        self._start_count = 0

    @property
    def base_url(self) -> str:
        if self.port is None:
            raise RuntimeError("服务尚未启动")
        return f"http://{self.host}:{self.port}"

    @property
    def log_path(self) -> Path:
        if not self._log_files:
            raise RuntimeError("服务尚未启动，无日志文件")
        return self._log_files[-1]

    def log_tail(self, limit: int = 6000) -> str:
        if not self._log_files:
            return ""
        try:
            text = self._log_files[-1].read_text(encoding="utf-8", errors="replace")
        except OSError:
            return ""
        return sanitize_sensitive_text(text[-limit:])

    def start(self) -> "ServerHandle":
        if self.process is not None and self.process.poll() is None:
            raise RuntimeError("服务已在运行")
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.log_dir.mkdir(parents=True, exist_ok=True)
        self.port = _find_free_port()
        self._start_count += 1
        log_path = self.log_dir / f"uvicorn-phase2-{self._start_count}.log"
        self._log_files.append(log_path)
        self._log_handle = open(log_path, "w", encoding="utf-8")

        env = os.environ.copy()
        _strip_proxy_env(env)
        env["STUDYWELL_DB_PATH"] = str(self.db_path)
        env["STUDYWELL_JWT_SECRET"] = self.jwt_secret
        env["STUDYWELL_ADMIN_USERNAME"] = self.admin_username
        env["STUDYWELL_ADMIN_PASSWORD"] = self.admin_password
        env["STUDYWELL_PORT"] = str(self.port)
        env["PYTHONUNBUFFERED"] = "1"
        env["PYTHONDONTWRITEBYTECODE"] = "1"
        if self.frontend_dist is not None:
            env["STUDYWELL_FRONTEND_DIST"] = str(self.frontend_dist)
        else:
            env.pop("STUDYWELL_FRONTEND_DIST", None)

        cmd = [
            sys.executable,
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            self.host,
            "--port",
            str(self.port),
        ]
        self.process = subprocess.Popen(
            cmd,
            cwd=str(self.backend_dir),
            env=env,
            stdin=subprocess.DEVNULL,
            stdout=self._log_handle,
            stderr=subprocess.STDOUT,
        )
        self._wait_for_health()
        return self

    def _wait_for_health(self) -> None:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        health_url = f"{self.base_url}/api/v1/health"
        deadline = time.monotonic() + self.startup_timeout
        last_error = ""
        while time.monotonic() < deadline:
            assert self.process is not None
            if self.process.poll() is not None:
                raise RuntimeError(
                    f"全栈服务提前退出（returncode={self.process.returncode}）。"
                    f"启动命令: {' '.join(self.process.args)}\n日志:\n{self.log_tail()}"
                )
            try:
                with opener.open(health_url, timeout=1.5) as response:
                    if response.status == 200:
                        return
                    last_error = f"health status={response.status}"
            except (urllib.error.URLError, TimeoutError, OSError) as exc:
                last_error = repr(exc)
            time.sleep(0.15)
        self.stop()
        raise RuntimeError(
            f"等待全栈服务健康检查超时（{self.startup_timeout}s，{health_url}，"
            f"最后错误: {last_error}）\n日志:\n{self.log_tail()}"
        )

    def stop(self) -> None:
        process = self.process
        if process is not None:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=5)
            self.process = None
        if self._log_handle is not None:
            try:
                self._log_handle.close()
            finally:
                self._log_handle = None

    def restart(self) -> "ServerHandle":
        self.stop()
        return self.start()


class ApiClient:
    """基于 httpx.Client 的真实 HTTP 客户端包装。"""

    def __init__(self, base_url: str) -> None:
        import httpx  # 延迟导入：当前仅含第一阶段的检出无需安装 httpx 即可跳过第二阶段用例

        self._client = httpx.Client(
            base_url=base_url,
            timeout=15.0,
            trust_env=False,
            follow_redirects=False,
        )

    def close(self) -> None:
        self._client.close()

    def __enter__(self) -> "ApiClient":
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        self.close()

    @property
    def cookies(self):
        return self._client.cookies

    def request(self, method: str, path: str, *, token: str | None = None, **kwargs):
        headers = dict(kwargs.pop("headers", {}) or {})
        if token:
            headers["Authorization"] = f"Bearer {token}"
        return self._client.request(method, path, headers=headers, **kwargs)

    def get(self, path: str, **kwargs):
        return self.request("GET", path, **kwargs)

    def post(self, path: str, **kwargs):
        return self.request("POST", path, **kwargs)

    def put(self, path: str, **kwargs):
        return self.request("PUT", path, **kwargs)

    def patch(self, path: str, **kwargs):
        return self.request("PATCH", path, **kwargs)

    def delete(self, path: str, **kwargs):
        return self.request("DELETE", path, **kwargs)


def new_client(server: ServerHandle) -> ApiClient:
    return ApiClient(server.base_url)


def resp_json(resp) -> Any:
    try:
        return resp.json()
    except Exception as exc:  # pragma: no cover - 失败路径用于输出真实响应
        raise AssertionError(
            "响应不是合法 JSON: "
            f"status={resp.status_code}, body={sanitize_sensitive_text(resp.text[:800])}"
        ) from exc


def assert_status(resp, expected, message: str | None = None) -> None:
    if isinstance(expected, (tuple, list, set, frozenset)):
        ok = resp.status_code in expected
    else:
        ok = resp.status_code == expected
    if not ok:
        prefix = f"{message}；" if message else ""
        raise AssertionError(
            f"{prefix}期望状态码 {expected}，实际 {resp.status_code}，响应: "
            f"{sanitize_sensitive_text(resp.text[:1200])}"
        )


def set_cookie_header_text(resp) -> str:
    headers = resp.headers
    if hasattr(headers, "get_list"):
        values = headers.get_list("set-cookie")
        if values:
            return "\n".join(values)
    return headers.get("set-cookie", "")


def extract_list(payload: Any, *keys: str) -> list:
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        for key in keys:
            value = payload.get(key)
            if isinstance(value, list):
                return value
    raise AssertionError(
        f"期望数组响应或包含列表字段 {keys}，实际: "
        f"{sanitize_sensitive_text(repr(payload))}"
    )


def assert_no_password_fields(payload: Any) -> None:
    text = str(payload)
    safe_text = sanitize_sensitive_text(text[:800])
    assert "password_hash" not in text, f"响应不应包含 password_hash: {safe_text}"
    assert "passwordHash" not in text, f"响应不应包含 passwordHash: {safe_text}"


@dataclass
class StudentAccount:
    id: str
    username: str
    password: str
    user: dict
    token: str


def unique_username(prefix: str = "stu") -> str:
    return f"{prefix}_{uuid.uuid4().hex[:10]}"


def register_student(
    server: ServerHandle,
    *,
    username: str | None = None,
    password: str | None = None,
    display_name: str = "验收测试学生",
) -> StudentAccount:
    username = username or unique_username("stu")
    password = password or ("StudentPass_" + secrets.token_hex(4))
    with new_client(server) as client:
        resp = client.post(
            "/api/v1/auth/register",
            json={
                "username": username,
                "password": password,
                "displayName": display_name,
            },
        )
        assert_status(resp, 201)
        payload = resp_json(resp)
        assert isinstance(payload, dict), f"注册响应应为对象: {payload!r}"
        user = payload.get("user")
        token = payload.get("token")
        assert isinstance(user, dict), f"注册响应缺少 user 对象: {payload!r}"
        assert isinstance(token, str) and token, f"注册响应缺少 token: {payload!r}"
        assert user.get("role") == "student", f"注册用户角色应为 student: {user!r}"
        assert user.get("isActive") is True, f"注册用户应为启用状态: {user!r}"
        assert "id" in user and isinstance(user["id"], str) and user["id"]
        assert_no_password_fields(user)
        return StudentAccount(
            id=user["id"],
            username=username,
            password=password,
            user=user,
            token=token,
        )


def login_account(server: ServerHandle, username: str, password: str) -> dict:
    with new_client(server) as client:
        resp = client.post(
            "/api/v1/auth/login",
            json={"username": username, "password": password},
        )
        assert_status(resp, 200)
        payload = resp_json(resp)
        assert isinstance(payload, dict) and "user" in payload and "token" in payload, (
            f"登录响应应包含 user 与 token: {payload!r}"
        )
        assert_no_password_fields(payload["user"])
        return payload


def login_admin(server: ServerHandle) -> tuple[dict, str]:
    payload = login_account(server, server.admin_username, server.admin_password)
    user = payload["user"]
    assert user.get("role") == "admin", f"管理员登录角色应为 admin: {user!r}"
    return user, payload["token"]


def parse_iso(value: str):
    from datetime import datetime

    assert isinstance(value, str), f"时间字段应为字符串: {value!r}"
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def assert_same_instant(actual: str, expected: str) -> None:
    assert parse_iso(actual) == parse_iso(expected), f"时间不一致: {actual!r} != {expected!r}"


@contextlib.contextmanager
def guest_client(server: ServerHandle):
    with new_client(server) as client:
        yield client
