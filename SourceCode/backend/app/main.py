"""FastAPI application factory, startup initialization, and same-origin static hosting."""

from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from app.auth import auth_router, resolve_jwt_secret
from app.db import DEFAULT_DB_PATH, SOURCE_ROOT, ensure_admin_user, init_db
from app.errors import register_exception_handlers
from app.routes_admin import admin_router
from app.routes_business import business_router

DEFAULT_FRONTEND_DIST = SOURCE_ROOT / "frontend" / "dist"


def _resolve_db_path(db_path: str | None) -> str:
    if db_path is not None and str(db_path).strip():
        return str(db_path)
    env_path = os.environ.get("STUDYWELL_DB_PATH", "").strip()
    if env_path:
        return env_path
    return str(DEFAULT_DB_PATH)


def _resolve_frontend_dist(frontend_dist: str | None) -> Path:
    if frontend_dist is not None and str(frontend_dist).strip():
        return Path(frontend_dist).resolve()
    env_dist = os.environ.get("STUDYWELL_FRONTEND_DIST", "").strip()
    if env_dist:
        return Path(env_dist).resolve()
    return DEFAULT_FRONTEND_DIST.resolve()


BACKEND_RUNTIME_META = '<meta name="studywell-runtime" content="backend" />'


def _serve_backend_index(index_file: Path) -> HTMLResponse:
    """Serve dist/index.html with explicit backend runtime marker injected into <head>."""
    html = index_file.read_text(encoding="utf-8")
    if 'name="studywell-runtime"' not in html:
        if "</head>" in html:
            html = html.replace("</head>", f"  {BACKEND_RUNTIME_META}\n  </head>", 1)
        else:
            html = f"{BACKEND_RUNTIME_META}\n{html}"
    return HTMLResponse(
        content=html,
        status_code=200,
        headers={"Cache-Control": "no-store"},
    )


def create_app(
    db_path: str | None = None,
    frontend_dist: str | None = None,
) -> FastAPI:
    """Create and configure a StudyWell FastAPI application instance."""
    resolved_db = _resolve_db_path(db_path)
    resolved_dist = _resolve_frontend_dist(frontend_dist)

    init_db(resolved_db)

    # Optional explicit admin bootstrap via environment variables (no hardcoded passwords)
    admin_user = os.environ.get("STUDYWELL_ADMIN_USERNAME", "").strip()
    admin_pass = os.environ.get("STUDYWELL_ADMIN_PASSWORD", "")
    if admin_user and admin_pass:
        admin_display = os.environ.get("STUDYWELL_ADMIN_DISPLAY_NAME", "管理员")
        ensure_admin_user(
            db_path=resolved_db,
            username=admin_user,
            password=admin_pass,
            display_name=admin_display,
        )

    app = FastAPI(
        title="StudyWell API",
        version="2.0.0",
        docs_url="/api/docs",
        redoc_url=None,
        openapi_url="/api/openapi.json",
    )

    app.state.db_path = resolved_db
    app.state.frontend_dist = resolved_dist
    app.state.jwt_secret = resolve_jwt_secret(resolved_db)

    register_exception_handlers(app)

    app.include_router(auth_router)
    app.include_router(business_router)
    app.include_router(admin_router)

    # Same-origin static hosting under /studywell/
    assets_dir = resolved_dist / "assets"
    if assets_dir.is_dir():
        app.mount(
            "/studywell/assets",
            StaticFiles(directory=str(assets_dir)),
            name="studywell-assets",
        )

    @app.get("/", include_in_schema=False)
    def root_redirect() -> RedirectResponse:
        return RedirectResponse(url="/studywell/", status_code=307)

    @app.get("/studywell", include_in_schema=False)
    @app.get("/studywell/", include_in_schema=False)
    def serve_frontend_index():
        index_file = resolved_dist / "index.html"
        if index_file.is_file():
            return _serve_backend_index(index_file)
        return JSONResponse(
            status_code=503,
            content={
                "error": {
                    "code": "FRONTEND_NOT_BUILT",
                    "message": "前端构建产物尚未生成，请先在 SourceCode/frontend 执行 npm run build。",
                }
            },
        )

    @app.get("/studywell/{asset_path:path}", include_in_schema=False)
    def serve_frontend_static_or_spa(asset_path: str):
        dist_root = resolved_dist
        if dist_root.is_dir():
            candidate = (dist_root / asset_path).resolve()
            try:
                candidate.relative_to(dist_root)
            except ValueError:
                return JSONResponse(
                    status_code=404,
                    content={"error": {"code": "NOT_FOUND", "message": "资源不存在"}},
                )
            if candidate.is_file():
                if candidate.name == "index.html":
                    return _serve_backend_index(candidate)
                return FileResponse(str(candidate))
            index_file = dist_root / "index.html"
            if index_file.is_file():
                return _serve_backend_index(index_file)
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "NOT_FOUND", "message": "资源不存在"}},
        )

    return app


app = create_app()
