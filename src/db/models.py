"""Schema for the SpaceCA database (SQLite)."""

# -- Satellite columns, same names/order as the Data sample in docs/API-Contract.md
SATELLITE_FIELDS = [
    "OBJECT_NAME", "OBJECT_ID", "EPOCH", "MEAN_MOTION", "ECCENTRICITY", "INCLINATION",
    "RA_OF_ASC_NODE", "ARG_OF_PERICENTER", "MEAN_ANOMALY", "EPHEMERIS_TYPE",
    "CLASSIFICATION_TYPE", "NORAD_CAT_ID", "ELEMENT_SET_NO", "REV_AT_EPOCH",
    "BSTAR", "MEAN_MOTION_DOT", "MEAN_MOTION_DDOT",
]

SCHEMA = """
CREATE TABLE IF NOT EXISTS satellites (
    NORAD_CAT_ID        INTEGER PRIMARY KEY,
    OBJECT_NAME         TEXT NOT NULL,
    OBJECT_ID           TEXT,
    EPOCH               TEXT,
    MEAN_MOTION         REAL,
    ECCENTRICITY        REAL,
    INCLINATION         REAL,
    RA_OF_ASC_NODE      REAL,
    ARG_OF_PERICENTER   REAL,
    MEAN_ANOMALY        REAL,
    EPHEMERIS_TYPE      INTEGER,
    CLASSIFICATION_TYPE TEXT,
    ELEMENT_SET_NO      INTEGER,
    REV_AT_EPOCH        INTEGER,
    BSTAR               REAL,
    MEAN_MOTION_DOT     REAL,
    MEAN_MOTION_DDOT    REAL,
    SOURCE              TEXT NOT NULL,
    UPDATED_AT          REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_satellites_name ON satellites (OBJECT_NAME COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS satellite_groups (
    GROUP_NAME   TEXT NOT NULL,
    NORAD_CAT_ID INTEGER NOT NULL REFERENCES satellites (NORAD_CAT_ID) ON DELETE CASCADE,
    PRIMARY KEY (GROUP_NAME, NORAD_CAT_ID)
);

-- When each external query was last fetched; used to respect provider rate limits
CREATE TABLE IF NOT EXISTS fetch_log (
    KEY        TEXT PRIMARY KEY,
    FETCHED_AT REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    email          TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name           TEXT NOT NULL,
    token_ttl_days INTEGER NOT NULL DEFAULT 7,
    created_at     REAL NOT NULL
);

-- Only the SHA-256 hash of a token is stored, never the token itself
CREATE TABLE IF NOT EXISTS tokens (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash TEXT NOT NULL UNIQUE,
    user_id    INTEGER REFERENCES users (id) ON DELETE CASCADE,
    label      TEXT NOT NULL DEFAULT '',
    created_at REAL NOT NULL,
    expires_at REAL
);
"""
