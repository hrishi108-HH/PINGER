"""Application configuration and paths."""

from __future__ import annotations

import json
from pathlib import Path


# ── Paths ──────────────────────────────────────────────
PINGER_HOME = Path.home() / ".pinger"
CREDENTIALS_FILE = PINGER_HOME / "credentials.json"
CONFIG_FILE = PINGER_HOME / "config.json"
CACHE_DIR = PINGER_HOME / "cache"


def ensure_pinger_home() -> Path:
    """Ensure ~/.pinger/ directory exists."""
    PINGER_HOME.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    return PINGER_HOME


def load_config() -> dict:
    """Load user config from ~/.pinger/config.json."""
    if CONFIG_FILE.exists():
        return json.loads(CONFIG_FILE.read_text())
    return {}


def save_config(config: dict) -> None:
    """Save user config to ~/.pinger/config.json."""
    ensure_pinger_home()
    CONFIG_FILE.write_text(json.dumps(config, indent=2))


def get_config_value(key: str, default: str = "") -> str:
    """Get a single config value."""
    config = load_config()
    return config.get(key, default)
