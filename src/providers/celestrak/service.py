from db import queries
from providers.celestrak.client import Celestrak, RESOURCE
from providers.common import GP_WINDOW, cached_fetch, clean_text


def get_group(group: str):
    """All satellites in a Celestrak group (active, stations, visual, weather, ...)."""
    group = clean_text(group, "group").lower().replace(" ", "-")
    return cached_fetch(f"celestrak:group:{group}", GP_WINDOW, lambda: Celestrak().fetch(group=group),
                        lambda conn: queries.get_group(conn, group), "celestrak", RESOURCE, group=group)


def search(query: str):
    """Search Celestrak by NORAD ID (digits) or satellite name."""
    query = clean_text(query, "query")
    by = {"catnr": query} if query.isdigit() else {"name": query}
    return cached_fetch(f"celestrak:{next(iter(by))}:{query.lower()}", GP_WINDOW,
                        lambda: Celestrak().fetch(**by),
                        lambda conn: queries.search_satellites(conn, query), "celestrak", RESOURCE)
