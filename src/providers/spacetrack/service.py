from db import queries
from providers.common import GP_WINDOW, cached_fetch, clean_text
from providers.spacetrack.client import RESOURCE, SpaceTrack


def search(query: str):
    """Search Space-Track by NORAD ID (digits) or satellite name."""
    query = clean_text(query, "query")
    by = {"catnr": query} if query.isdigit() else {"name": query}
    return cached_fetch(f"spacetrack:{next(iter(by))}:{query.lower()}", GP_WINDOW,
                        lambda: SpaceTrack().fetch(**by),
                        lambda conn: queries.search_satellites(conn, query), "spacetrack", RESOURCE)
