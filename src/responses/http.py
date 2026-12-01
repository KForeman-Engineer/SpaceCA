from fastapi.responses import JSONResponse
from responses.Error import Error
from responses.OK import OK


class ApiError(Exception):
    """Raised inside routes/dependencies; rendered as the contract Error response."""

    def __init__(self, status: int, message: str, location: str = ""):
        self.error = Error(Message=message, Location=location, status=status)


def respond(result: OK | Error) -> JSONResponse:
    """Turns an OK/Error response object into the matching HTTP response."""
    status = result.status if isinstance(result, Error) else 200
    return JSONResponse(result.to_dict(), status_code=status)
