"""Local loopback entrypoint for StudyWell v2 backend (strictly 127.0.0.1)."""

from __future__ import annotations

import os

import uvicorn


def main() -> None:
    raw_port = os.environ.get("STUDYWELL_PORT", "8000").strip()
    try:
        port = int(raw_port)
        if not (1 <= port <= 65535):
            raise ValueError
    except ValueError as exc:
        raise SystemExit(f"Invalid STUDYWELL_PORT: {raw_port!r}") from exc

    uvicorn.run(
        "app.main:app",
        host="127.0.0.1",
        port=port,
        reload=False,
    )


if __name__ == "__main__":
    main()
