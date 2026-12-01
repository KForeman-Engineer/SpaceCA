"""
PURPOSE: Loads the Config from .env and uses it in the API
INPUT: .env file in root
OUTPUT: data from the .env
"""
import os
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")


def _int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, default))
    except ValueError:  # -- .env.example placeholders are not numbers
        return default


PORT = _int("PORT", 8080)
DATABASE_FILE = Path(os.getenv("DATABASE_FILE") or ROOT / "data" / "spaceca.db")
SPACETRACK_USER = os.getenv("SPACETRACK_USER", "")
SPACETRACK_PASSWORD = os.getenv("SPACETRACK_PASSWORD", "")
DEFAULT_TOKEN_TTL_DAYS = 7
