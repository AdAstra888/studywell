"""CLI helpers for StudyWell backend administration (no hardcoded passwords)."""

from __future__ import annotations

import argparse
import os
import sys

from app.db import DEFAULT_DB_PATH, ensure_admin_user, init_db


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.cli", description="StudyWell backend CLI")
    subparsers = parser.add_subparsers(dest="command", required=True)

    init_db_parser = subparsers.add_parser("init-db", help="Initialize SQLite database idempotently")
    init_db_parser.add_argument(
        "--db-path",
        default=os.environ.get("STUDYWELL_DB_PATH") or str(DEFAULT_DB_PATH),
        help="Path to SQLite database file",
    )

    admin_parser = subparsers.add_parser(
        "init-admin",
        help="Create or update an admin account from CLI flags or STUDYWELL_ADMIN_* env vars",
    )
    admin_parser.add_argument(
        "--db-path",
        default=os.environ.get("STUDYWELL_DB_PATH") or str(DEFAULT_DB_PATH),
        help="Path to SQLite database file",
    )
    admin_parser.add_argument(
        "--username",
        default=os.environ.get("STUDYWELL_ADMIN_USERNAME", ""),
        help="Admin username (or set STUDYWELL_ADMIN_USERNAME)",
    )
    admin_parser.add_argument(
        "--password",
        default=os.environ.get("STUDYWELL_ADMIN_PASSWORD", ""),
        help="Admin password (or set STUDYWELL_ADMIN_PASSWORD)",
    )
    admin_parser.add_argument(
        "--display-name",
        default=os.environ.get("STUDYWELL_ADMIN_DISPLAY_NAME", "管理员"),
        help="Admin display name",
    )

    args = parser.parse_args(argv)

    if args.command == "init-db":
        init_db(args.db_path)
        print(f"Database initialized at: {args.db_path}")
        return 0

    if args.command == "init-admin":
        username = (args.username or "").strip()
        password = args.password or ""
        if not username or not password:
            print(
                "Error: both username and password must be provided via --username/--password "
                "or STUDYWELL_ADMIN_USERNAME/STUDYWELL_ADMIN_PASSWORD.",
                file=sys.stderr,
            )
            return 1
        try:
            user = ensure_admin_user(
                db_path=args.db_path,
                username=username,
                password=password,
                display_name=args.display_name,
            )
        except ValueError as exc:
            print(f"Error: {exc}", file=sys.stderr)
            return 1
        print(f"Admin user ready: id={user['id']} username={user['username']} role={user['role']}")
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
