"""Helpers shared by every provider: normalising satellite data and rate-limited, cached fetching."""
import re
import threading
import time
from datetime import datetime, timedelta
from typing import Callable
from db import database, queries
from db.models import SATELLITE_FIELDS
from responses.Error import Error
from responses.OK import OK
from responses.http import ApiError

# -- Minimum seconds between identical requests to a provider (see API-Contract "Limits")
GP_WINDOW = 2 * 3600
SATNOGS_WINDOW = 3600
FAIL_COOLDOWN = 300  # -- seconds a failed provider request is not retried
_FAILED: dict[str, tuple[float, Error]] = {}
_LOCKS: dict[str, threading.Lock] = {}

_INT_FIELDS = {"EPHEMERIS_TYPE", "NORAD_CAT_ID", "ELEMENT_SET_NO", "REV_AT_EPOCH"}
_FLOAT_FIELDS = {"MEAN_MOTION", "ECCENTRICITY", "INCLINATION", "RA_OF_ASC_NODE", "ARG_OF_PERICENTER",
                 "MEAN_ANOMALY", "BSTAR", "MEAN_MOTION_DOT", "MEAN_MOTION_DDOT"}
_SAFE_TEXT = re.compile(r"^[\w .()\-+/]{1,64}$")


def elapsed(start: float) -> str:
    return f"{time.perf_counter() - start:.2f}s"


def clean_text(value: str, what: str) -> str:
    """Validates user supplied text before it is used to build a provider request or cache key."""
    value = (value or "").strip()
    if not _SAFE_TEXT.match(value):
        raise ApiError(400, f"Invalid {what}: use 1-64 letters, digits, spaces or . ( ) - + /", "providers/common.py")
    return value


def normalize(raw: dict) -> dict | None:
    """Maps a provider record onto the SpaceCA satellite fields. None if it has no usable id/name."""
    sat = {}
    for field in SATELLITE_FIELDS:
        value = raw.get(field)
        try:
            if value is None or value == "":
                value = None
            elif field in _INT_FIELDS:
                value = int(float(value))
            elif field in _FLOAT_FIELDS:
                value = float(value)
            else:
                value = str(value)
        except (TypeError, ValueError):
            value = None
        sat[field] = value
    if sat["NORAD_CAT_ID"] is None or not sat["OBJECT_NAME"]:
        return None
    if sat["EPOCH"]:
        sat["EPOCH"] = sat["EPOCH"].replace(" ", "T")  # -- Space-Track uses a space, Celestrak a T
    return sat


def _implied(field: str) -> float:
    """TLE fields such as ' 81088-4' hold a decimal with an assumed leading '0.' and an exponent."""
    field = field.strip()
    sign = "-" if field.startswith("-") else ""
    digits, exponent = field.lstrip("+-")[:-2], field[-2:]
    return float(f"{sign}0.{digits}e{exponent}")


def parse_tle(name: str, line1: str, line2: str) -> dict | None:
    """Converts a two line element set into the SpaceCA satellite fields. None if malformed."""
    try:
        if line1[0] != "1" or line2[0] != "2" or int(line1[2:7]) != int(line2[2:7]):
            return None
        year = int(line1[18:20])
        year += 2000 if year < 57 else 1900
        epoch = datetime(year, 1, 1) + timedelta(days=float(line1[20:32]) - 1)
        launch_year = int(line1[9:11])
        launch_year += 2000 if launch_year < 57 else 1900
        return normalize({
            "OBJECT_NAME": re.sub(r"^0 ", "", name.strip()),
            "OBJECT_ID": f"{launch_year}-{line1[11:14]}{line1[14:17].strip()}",
            "EPOCH": epoch.isoformat(),
            "MEAN_MOTION": line2[52:63],
            "ECCENTRICITY": f"0.{line2[26:33].strip()}",
            "INCLINATION": line2[8:16],
            "RA_OF_ASC_NODE": line2[17:25],
            "ARG_OF_PERICENTER": line2[34:42],
            "MEAN_ANOMALY": line2[43:51],
            "EPHEMERIS_TYPE": line1[62] if line1[62].strip() else 0,
            "CLASSIFICATION_TYPE": line1[7],
            "NORAD_CAT_ID": line1[2:7],
            "ELEMENT_SET_NO": line1[64:68],
            "REV_AT_EPOCH": line2[63:68],
            "BSTAR": _implied(line1[53:61]),
            "MEAN_MOTION_DOT": line1[33:43],
            "MEAN_MOTION_DDOT": _implied(line1[44:52]),
        })
    except (IndexError, ValueError):
        return None


def _cached_fetch(key: str, window: int, fetch: Callable[[], OK | Error], read: Callable,
                 source: str, resource: str, group: str | None = None) -> OK | Error:
    """Fetches from a provider at most once per `window` seconds for the same `key`.
    Within the window (or when the provider fails) the satellites already in the database are served."""
    start = time.perf_counter()
    with database.session() as conn:
        last = queries.get_fetch(conn, key)
        cached = read(conn) if last is not None and time.time() - last < window else []
    if cached:
        return OK(Message="Served from database (provider rate limit)", Data=cached,
                  Duration=elapsed(start), Resource="Database")

    blocked = _FAILED.get(key)
    if blocked and time.time() < blocked[0]:
        result = blocked[1]  # -- do not keep hitting a provider that just refused us (risks an IP ban)
    else:
        result = fetch()
        if isinstance(result, Error):
            _FAILED[key] = (time.time() + FAIL_COOLDOWN, result)
        else:
            _FAILED.pop(key, None)
    if isinstance(result, Error):
        with database.session() as conn:
            stale = read(conn)
        if stale:
            return OK(Message=f"{resource} unavailable ({result.Message}); served stale database data",
                      Data=stale, Duration=elapsed(start), Resource="Database")
        return result

    sats = [s for s in (normalize(r) for r in result.Data if isinstance(r, dict)) if s]
    if not sats:
        return Error(Message=f"{resource} returned no usable satellites", Location=resource,
                     Duration=elapsed(start), status=404)
    with database.session() as conn:
        queries.upsert_satellites(conn, sats, source, group)
        queries.set_fetch(conn, key)
    return OK(Message="Operation Successful", Data=sats, Duration=elapsed(start), Resource=resource)


def cached_fetch(key: str, window: int, fetch: Callable[[], OK | Error], read: Callable,
                 source: str, resource: str, group: str | None = None) -> OK | Error:
    """See _cached_fetch. Identical concurrent requests wait for each other, so the second one is
    served from the database instead of downloading the same data from the provider again."""
    with _LOCKS.setdefault(key, threading.Lock()):
        return _cached_fetch(key, window, fetch, read, source, resource, group)
