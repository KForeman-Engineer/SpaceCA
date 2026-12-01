from fastapi import APIRouter, Depends, Query
from auth.tokens import require_token
from providers.spacetrack import service
from responses.http import respond

router = APIRouter(prefix="/external/spacetrack", tags=["spacetrack"], dependencies=[Depends(require_token)])


@router.get("/search")
def search(query: str = Query(...)):
    return respond(service.search(query))
