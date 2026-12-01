import sqlite3
from contextlib import contextmanager
from pathlib import Path
import config
from db.models import SCHEMA


def connect() -> sqlite3.Connection:
    path = Path(config.DATABASE_FILE)  # -- read per call so tests can point at a temp DB
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


@contextmanager
def session():
    """One connection per unit of work: commits on success, rolls back on error."""
    conn = connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with session() as conn:
        conn.executescript(SCHEMA)
