"""The FastAPI app: routers, error shapes, /api/meta and startup."""

import logging
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.activities.router import router as activities_router
from app.contacts.router import router as contacts_router
from app.core import clock
from app.core.config import Settings
from app.core.db import create_tables, make_engine
from app.core.errors import Invalid, NotFound, field_errors
from app.core.schemas import Meta
from app.dashboard.periods import quarter_start
from app.dashboard.router import router as dashboard_router
from app.deals.router import router as deals_router
from app.deals.stages import STAGES, USUAL_PROBABILITY
from app.organizations.router import router as organizations_router
from app.seed.generate import generate, load
from app.testing import router as testing_router

log = logging.getLogger("accountable")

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


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if settings.now is not None:
            clock.start_at(settings.now)
        app.state.engine = make_engine(settings.db)
        if create_tables(app.state.engine):
            # A new database fills itself with sample data, once.
            with app.state.engine.begin() as conn:
                load(conn, generate(clock.now()))
        yield
        app.state.engine.dispose()

    app = FastAPI(title="Accountable", lifespan=lifespan)
    app.state.settings = settings
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.allowed_hosts)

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

    app.include_router(meta_router, prefix="/api")
    for router in (
        organizations_router,
        contacts_router,
        deals_router,
        activities_router,
        dashboard_router,
    ):
        app.include_router(router, prefix="/api")
    if settings.test:
        app.include_router(testing_router, prefix="/api")
    return app


app = create_app()
