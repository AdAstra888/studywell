"""StudyWell（学憩）第二阶段独立验收测试共享夹具。

测试只依赖 pytest 与 Python 标准库 sqlite3：
- 从仓库根定位 SourceCode/db/schema.sql 并完整加载到 tmp_path 下的临时 SQLite 数据库；
- 每个测试连接都显式开启 PRAGMA foreign_keys = ON；
- 所有数据库文件都创建在 pytest 提供的 tmp_path 中，不写入仓库文件。
"""

from __future__ import annotations

import sqlite3
from pathlib import Path

import pytest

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
