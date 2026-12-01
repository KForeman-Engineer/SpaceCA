from fastapi import APIRouter, Depends, Query
from auth.tokens import require_token
from providers.satnogs import service
from responses.http import respond

router = APIRouter(prefix="/external/satnogs", tags=["satnogs"], dependencies=[Depends(require_token)])


@router.get("/search")
def search(query: str = Query(...)):
    return respond(service.search(query))
