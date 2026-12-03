"""The FastAPI app: routers, sign-in, error shapes, /api/meta, /api/health,
/api/config, the built frontend, and startup.

Uvicorn calls create_app() as a factory (`--factory`), so importing this module
reads no settings.
"""

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import inspect, select
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.activities.router import router as activities_router
from app.contacts.router import router as contacts_router
from app.core import clock
from app.core.auth import SupabaseTokens, TestModeTokens, current_user
from app.core.config import Settings
from app.core.db import Conn, DatabaseUnreachable, check_connection, make_engine, request_gate
from app.core.errors import Invalid, NotFound, field_errors
from app.core.migrate import migrate
from app.core.schemas import Meta
from app.dashboard.periods import quarter_start
from app.dashboard.router import router as dashboard_router
from app.deals.router import router as deals_router
from app.deals.stages import STAGES, USUAL_PROBABILITY
from app.history.router import router as history_router
from app.organizations.router import router as organizations_router
from app.search.router import router as search_router
from app.seed.generate import fill_if_empty
from app.testing import router as testing_router

log = logging.getLogger("accountable")

# The built frontend (`npm run build`), served by `npm run start` and on Render.
DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"

meta_router = APIRouter()


@meta_router.get("/meta", response_model=Meta)
def get_meta():
    today = clock.today()
    return {
        "today": today,
        "now": clock.now(),
        "quarter_start": quarter_start(today),
        "stages": [{"key": key, "probability": USUAL_PROBABILITY[key]} for key in STAGES],
    }


open_router = APIRouter()


@open_router.get("/health")
def health(conn: Conn) -> str:
    """For Render: answers once the app has started and can reach the database."""
    conn.execute(select(1))
    return "ok"


@open_router.get("/config")
def config(request: Request) -> dict[str, str]:
    """How the browser signs in. The publishable key is safe to show."""
    settings: Settings = request.app.state.settings
    if settings.test:
        return {"mode": "test"}
    return {"mode": "supabase", "url": settings.supabase_url, "publishable_key": settings.supabase_publishable_key}


def _serve_frontend(app: FastAPI, dist: Path) -> None:
    """Serves the built app's files, and index.html for any other address that
    isn't under /api, so a refresh on /deals/12 opens that page."""

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str):
        if path == "api" or path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not Found")
        file = (dist / path).resolve()
        if path and file.is_file() and file.is_relative_to(dist):
            return FileResponse(file)
        return FileResponse(dist / "index.html")


def create_app(settings: Settings | None = None, frontend: Path | None = DIST) -> FastAPI:
    settings = settings or Settings()
    engine = make_engine(settings.database_url)
    try:
        check_connection(engine)
    except DatabaseUnreachable as error:
        # Uvicorn calls this before it starts, so the message shows on its own,
        # rather than at the end of a long traceback from the startup.
        raise SystemExit(str(error)) from None

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if settings.now is not None:
            clock.start_at(settings.now)
        new = not inspect(engine).has_table("organizations")
        # The app doesn't answer until the schema is up to date. If a migration
        # fails, it doesn't start.
        migrate(engine)
        if settings.test and new:
            # In test mode a new database fills itself with sample data, once.
            # Outside it, only `npm run seed` adds sample data.
            with engine.begin() as conn:
                fill_if_empty(conn)
        app.state.engine = engine
        app.state.db_gate = request_gate(engine)
        yield
        engine.dispose()

    # No /docs, /redoc or /openapi.json: they'd describe the whole API to anyone,
    # with no sign-in. Only /api/health and /api/config are open.
    app = FastAPI(title="Accountable", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.settings = settings
    app.state.tokens = TestModeTokens() if settings.test else SupabaseTokens(settings.supabase_url)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.hosts)

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_request: Request, exc: RequestValidationError):
        return JSONResponse(status_code=422, content={"errors": field_errors(exc.errors())})

    @app.exception_handler(Invalid)
    async def _invalid(_request: Request, exc: Invalid):
        return JSONResponse(status_code=422, content={"errors": exc.errors})

    @app.exception_handler(NotFound)
    async def _not_found(_request: Request, exc: NotFound):
        return JSONResponse(status_code=404, content={"detail": exc.detail})

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(_request: Request, exc: StarletteHTTPException):
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})

    @app.exception_handler(Exception)
    async def _server_error(_request: Request, exc: Exception):
        log.exception("Unexpected error", exc_info=exc)
        return JSONResponse(status_code=500, content={"detail": "Something went wrong on the server."})

    app.include_router(open_router, prefix="/api")
    for router in (
        meta_router,
        organizations_router,
        contacts_router,
        deals_router,
        activities_router,
        dashboard_router,
        search_router,
        history_router,
    ):
        app.include_router(router, prefix="/api", dependencies=[Depends(current_user)])
    if settings.test:
        app.include_router(testing_router, prefix="/api")
    if frontend is not None and (frontend / "index.html").is_file():
        _serve_frontend(app, frontend)
    return app
