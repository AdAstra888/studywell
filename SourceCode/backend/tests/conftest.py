"""StudyWell（学憩）第二阶段独立验收测试共享夹具。

测试只依赖 pytest 与 Python 标准库 sqlite3：
- 从仓库根定位 SourceCode/db/schema.sql 并完整加载到 tmp_path 下的临时 SQLite 数据库；
- 每个测试连接都显式开启 PRAGMA foreign_keys = ON；
- 所有数据库文件都创建在 pytest 提供的 tmp_path 中，不写入仓库文件。
"""

from __future__ import annotations

import sqlite3
import secrets
from pathlib import Path

import pytest

from phase2_support import ServerHandle, resolve_backend_dir

# tests 目录位于 <repo>/SourceCode/backend/tests，parents[3] 即仓库根目录。
REPO_ROOT = Path(__file__).resolve().parents[3]
SCHEMA_PATH = REPO_ROOT / "SourceCode" / "db" / "schema.sql"


@pytest.fixture(scope="session")
def repo_root() -> Path:
    return REPO_ROOT


@pytest.fixture(scope="session")
def schema_path(repo_root: Path) -> Path:
    assert repo_root.is_dir(), f"未定位到仓库根目录: {repo_root}"
    assert schema_path_relative_ok(repo_root), "建表脚本路径不是 SourceCode/db/schema.sql"
    assert SCHEMA_PATH.is_file(), f"未找到建表脚本: {SCHEMA_PATH}"
    return SCHEMA_PATH


def schema_path_relative_ok(repo_root: Path) -> bool:
    return SCHEMA_PATH == repo_root / "SourceCode" / "db" / "schema.sql"


@pytest.fixture(scope="session")
def schema_sql(schema_path: Path) -> str:
    # utf-8-sig 可兼容带 BOM 的 UTF-8 文件，保证完整加载 schema.sql。
    return schema_path.read_text(encoding="utf-8-sig")


@pytest.fixture()
def db_file(tmp_path: Path) -> Path:
    return tmp_path / "studywell_acceptance.sqlite3"


@pytest.fixture()
def conn(db_file: Path, schema_sql: str):
    connection = sqlite3.connect(db_file)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.executescript(schema_sql)
    connection.commit()
    try:
        yield connection
    finally:
        connection.close()


@pytest.fixture()
def phase2_server(tmp_path: Path):
    """启动真实全栈服务（uvicorn + 临时 SQLite）。

    当前仅含第一阶段的检出不含 SourceCode/backend/app/main.py，此时显式跳过并注明
    原因；待叠加 feat/v2-fullstack 明确提交后运行，跳过不计为通过。
    """
    backend_dir = resolve_backend_dir()
    if backend_dir is None:
        pytest.skip(
            "未找到全栈实现 SourceCode/backend/app/main.py；第二阶段真实接口用例"
            "待 feat/v2-fullstack 明确 commit 叠加后实跑，未实跑前不视为通过"
        )

    frontend_dist = tmp_path / "frontend_dist"
    frontend_dist.mkdir()
    (frontend_dist / "index.html").write_text(
        "<!doctype html><html><head><title>StudyWell Phase2 Fixture</title></head>"
        "<body>StudyWell frontend fixture</body></html>",
        encoding="utf-8",
    )

    server = ServerHandle(
        backend_dir=backend_dir,
        db_path=tmp_path / "studywell_phase2.sqlite3",
        jwt_secret=secrets.token_urlsafe(32),
        admin_username=f"admin_{secrets.token_hex(4)}",
        admin_password="AdminPass_" + secrets.token_hex(6),
        frontend_dist=frontend_dist,
        log_dir=tmp_path,
    )
    server.start()
    try:
        yield server
    finally:
        server.stop()
