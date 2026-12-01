import sys
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
import auth.routes
import config
import routes
from auth.tokens import generate_token
from db.database import init_db
from providers.celestrak.routes import router as celestrak_router
from providers.satnogs.routes import router as satnogs_router
from providers.spacetrack.routes import router as spacetrack_router
from responses.Error import Error
from responses.Health import Health
from responses.http import ApiError, respond

API_PREFIX = "/api/v1"


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="SpaceCA", version="0.1", lifespan=lifespan)


@app.exception_handler(ApiError)
async def api_error_handler(request: Request, exc: ApiError):
    return respond(exc.error)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError):
    fields = ", ".join(".".join(str(p) for p in e["loc"][1:]) or str(e["loc"][0]) for e in exc.errors())
    return respond(Error(Message=f"Invalid request: {fields}", Location="Request validation", status=400))


@app.exception_handler(Exception)
async def unhandled_error_handler(request: Request, exc: Exception):
    # -- details stay in the server log; the client only gets the contract Error shape
    return respond(Error(Message="Internal server error", Location="Server", status=500))


# -- Primary Health endpoint included in the server
@app.get("/health")
@app.get(f"{API_PREFIX}/health")
async def HealthEnd():
    return JSONResponse(Health(message="System Operation (200 OK)").getresourcehealth())


for router in (routes.router, auth.routes.router, celestrak_router, satnogs_router, spacetrack_router):
    app.include_router(router, prefix=API_PREFIX)


if __name__ == "__main__":
    if "--token" in sys.argv:
        # -- Local token: does not expire. Shown once, only its hash is stored.
        init_db()
        print(generate_token(label="local"))
    else:
        import uvicorn
        uvicorn.run("main:app", port=config.PORT)
