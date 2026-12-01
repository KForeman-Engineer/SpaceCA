from fastapi import APIRouter, Depends, Query
from auth.tokens import require_token
from providers.celestrak import service
from responses.http import respond

router = APIRouter(prefix="/external/celestrak", tags=["celestrak"], dependencies=[Depends(require_token)])


@router.get("/group")
def group(group: str = Query("active")):
    return respond(service.get_group(group))


@router.get("/search")
def search(query: str = Query(...)):
    return respond(service.search(query))
