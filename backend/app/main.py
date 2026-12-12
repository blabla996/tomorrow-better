"""FastAPI app: API under /api/v1 and, if built, the PWA from frontend/dist."""

import logging
import mimetypes
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse

from app.config import settings
from app.consent import ConsentRequiredError
from app.db import init_db
from app.routers import auth, checkins, costs, events, me, prediction, streak, weather

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")

# The Windows registry can map .js to text/plain, which breaks ES modules in the browser.
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("image/svg+xml", ".svg")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    init_db()
    yield


app = FastAPI(title="Mejórate API", version="0.1.0", lifespan=lifespan)


@app.exception_handler(ConsentRequiredError)
async def consent_required_handler(_request: Request, exc: ConsentRequiredError) -> JSONResponse:
    return JSONResponse(status_code=403, content={"detail": "consent_required", "scope": exc.scope})


API_PREFIX = "/api/v1"
for module in (auth, me, checkins, streak, weather, prediction, events, costs):
    app.include_router(module.router, prefix=API_PREFIX)


@app.get(f"{API_PREFIX}/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


# ── Serve the built PWA (single port for the phone demo) ───────────
NO_CACHE = {"Cache-Control": "no-cache"}


@app.get("/{full_path:path}", include_in_schema=False)
def spa(full_path: str) -> FileResponse:
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="not_found")
    dist = settings.frontend_dist.resolve()
    index = dist / "index.html"
    if not index.exists():
        raise HTTPException(status_code=404, detail="frontend_not_built")
    candidate = (dist / full_path).resolve()
    if full_path and candidate.is_file() and candidate.is_relative_to(dist):
        headers = {} if full_path.startswith("assets/") else NO_CACHE
        return FileResponse(candidate, headers=headers)
    return FileResponse(index, headers=NO_CACHE)  # client-side routes like /manana
