import sqlite3
import time
from db.models import SATELLITE_FIELDS

_COLUMNS = SATELLITE_FIELDS + ["SOURCE", "UPDATED_AT"]
_UPSERT = (
    f"INSERT INTO satellites ({', '.join(_COLUMNS)}) VALUES ({', '.join('?' * len(_COLUMNS))}) "
    f"ON CONFLICT(NORAD_CAT_ID) DO UPDATE SET "
    f"{', '.join(f'{c}=excluded.{c}' for c in _COLUMNS if c != 'NORAD_CAT_ID')} "
    # -- never replace newer elements with an older epoch from a slower source
    f"WHERE COALESCE(excluded.EPOCH, '') >= COALESCE(satellites.EPOCH, '')"
)


def _public(row: sqlite3.Row) -> dict:
    return {f: row[f] for f in SATELLITE_FIELDS}


# -- Satellites
def upsert_satellites(conn, sats: list[dict], source: str, group: str | None = None) -> None:
    now = time.time()
    conn.executemany(_UPSERT, [[s.get(f) for f in SATELLITE_FIELDS] + [source, now] for s in sats])
    if group:  # -- group membership is replaced, not merged, so removed satellites drop out
        conn.execute("DELETE FROM satellite_groups WHERE GROUP_NAME = ?", (group,))
        conn.executemany("INSERT OR IGNORE INTO satellite_groups VALUES (?, ?)",
                         [(group, s["NORAD_CAT_ID"]) for s in sats])


def search_satellites(conn, query: str, limit: int = 100) -> list[dict]:
    """Search by NORAD ID (digits only) or by part of the name."""
    query = query.strip()
    if query.isdigit():
        rows = conn.execute("SELECT * FROM satellites WHERE NORAD_CAT_ID = ?", (int(query),))
    else:
        escaped = query.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        rows = conn.execute("SELECT * FROM satellites WHERE OBJECT_NAME LIKE ? ESCAPE '\\' "
                            "ORDER BY OBJECT_NAME LIMIT ?", (f"%{escaped}%", limit))
    return [_public(r) for r in rows]


def get_group(conn, group: str) -> list[dict]:
    rows = conn.execute(
        "SELECT s.* FROM satellites s JOIN satellite_groups g USING (NORAD_CAT_ID) "
        "WHERE g.GROUP_NAME = ? ORDER BY s.OBJECT_NAME", (group,))
    return [_public(r) for r in rows]


# -- Rate limit bookkeeping
def get_fetch(conn, key: str) -> float | None:
    row = conn.execute("SELECT FETCHED_AT FROM fetch_log WHERE KEY = ?", (key,)).fetchone()
    return row["FETCHED_AT"] if row else None


def set_fetch(conn, key: str) -> None:
    conn.execute("INSERT INTO fetch_log VALUES (?, ?) ON CONFLICT(KEY) DO UPDATE SET FETCHED_AT=excluded.FETCHED_AT",
                 (key, time.time()))


# -- Users
def create_user(conn, email: str, name: str, token_ttl_days: int) -> int:
    cur = conn.execute("INSERT INTO users (email, name, token_ttl_days, created_at) VALUES (?, ?, ?, ?)",
                       (email, name, token_ttl_days, time.time()))
    return cur.lastrowid


def get_user(conn, user_id: int) -> dict | None:
    row = conn.execute("SELECT id, email, name, token_ttl_days, created_at FROM users WHERE id = ?",
                       (user_id,)).fetchone()
    return dict(row) if row else None


# -- Tokens
def insert_token(conn, token_hash: str, user_id: int | None, label: str, expires_at: float | None) -> None:
    conn.execute("INSERT INTO tokens (token_hash, user_id, label, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
                 (token_hash, user_id, label, time.time(), expires_at))


def get_token(conn, token_hash: str) -> dict | None:
    row = conn.execute("SELECT * FROM tokens WHERE token_hash = ?", (token_hash,)).fetchone()
    return dict(row) if row else None
