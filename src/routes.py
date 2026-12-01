"""Endpoints from docs/API-Contract.md (all under /api/v1)."""
import time
from fastapi import APIRouter, Depends, Query, Request
from auth.tokens import require_token
from db import database, queries
from providers import search
from providers.celestrak import service as celestrak
from providers.common import clean_text, elapsed
from responses.Error import Error
from responses.OK import OK
from responses.http import respond

router = APIRouter(dependencies=[Depends(require_token)])


@router.get("/external/search")
def external_search(query: str = Query(...)):
    return respond(search.external_search(clean_text(query, "query")))


@router.get("/internal/search")
def internal_search(query: str = Query(...)):
    start = time.perf_counter()
    with database.session() as conn:
        sats = queries.search_satellites(conn, clean_text(query, "query"))
    if not sats:
        return respond(Error(Message="No satellites found in the database", Location="Database",
                             Duration=elapsed(start), status=404))
    return respond(OK(Message="Operation Successful", Data=sats, Duration=elapsed(start), Resource="Database"))


@router.get("/satellite/tele")
def satellite_tele(name: str = Query(...)):
    return respond(search.telemetry(clean_text(name, "name")))


@router.get("/satellite")
def satellite(request: Request, group: str | None = None):
    # -- the contract writes the default as `/satellite?active`, so a bare key is read as the group too
    group = group or next(iter(request.query_params.keys()), "active")
    return respond(celestrak.get_group(group))
