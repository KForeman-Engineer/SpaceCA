"""Searches across all external providers, falling back to the next one when a provider fails."""
from providers.celestrak import service as celestrak
from providers.satnogs import service as satnogs
from providers.spacetrack import service as spacetrack
from responses.Error import Error
from responses.OK import OK


def _first_ok(query: str, services) -> OK | Error:
    first_error = None
    for service in services:
        result = service.search(query)
        if isinstance(result, OK):
            return result
        first_error = first_error or result
    return first_error


def external_search(query: str) -> OK | Error:
    return _first_ok(query, [celestrak, satnogs, spacetrack])


def telemetry(query: str) -> OK | Error:
    """Latest elements for a satellite, preferring SatNOGS and falling back to the other providers."""
    return _first_ok(query, [satnogs, celestrak, spacetrack])
