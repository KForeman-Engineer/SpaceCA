from db import queries
from providers.common import SATNOGS_WINDOW, cached_fetch, clean_text
from providers.satnogs.client import RESOURCE, satnogs


def search(query: str):
    """Latest elements from SatNOGS for a NORAD ID (digits) or satellite name."""
    query = clean_text(query, "query")
    by = {"catnr": query} if query.isdigit() else {"name": query}
    return cached_fetch(f"satnogs:{next(iter(by))}:{query.lower()}", SATNOGS_WINDOW,
                        lambda: satnogs().fetch(**by),
                        lambda conn: queries.search_satellites(conn, query), "satnogs", RESOURCE)
