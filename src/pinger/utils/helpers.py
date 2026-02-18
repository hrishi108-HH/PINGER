"""Shared helper utilities."""

from __future__ import annotations

import time
from contextlib import contextmanager
from typing import Generator


@contextmanager
def timer() -> Generator[dict[str, float], None, None]:
    """Context manager to measure elapsed time in milliseconds.

    Usage:
        with timer() as t:
            do_something()
        print(f"Took {t['ms']:.0f}ms")
    """
    result: dict[str, float] = {"ms": 0.0}
    start = time.perf_counter()
    try:
        yield result
    finally:
        result["ms"] = (time.perf_counter() - start) * 1000


def format_size(size_bytes: int) -> str:
    """Format byte size to human-readable string."""
    if size_bytes < 1024:
        return f"{size_bytes} B"
    elif size_bytes < 1024 * 1024:
        return f"{size_bytes / 1024:.1f} KB"
    elif size_bytes < 1024 * 1024 * 1024:
        return f"{size_bytes / (1024 * 1024):.1f} MB"
    else:
        return f"{size_bytes / (1024 * 1024 * 1024):.2f} GB"


def format_number(n: int) -> str:
    """Format number with commas (e.g. 1,247)."""
    return f"{n:,}"


def format_duration_ms(ms: float) -> str:
    """Format milliseconds to human-readable string."""
    if ms < 1000:
        return f"{ms:.0f}ms"
    elif ms < 60_000:
        return f"{ms / 1000:.1f}s"
    else:
        mins = int(ms // 60_000)
        secs = (ms % 60_000) / 1000
        return f"{mins}m {secs:.0f}s"


def truncate(text: str, max_len: int = 50) -> str:
    """Truncate text with ellipsis."""
    if len(text) <= max_len:
        return text
    return text[: max_len - 3] + "..."


def sanitize_url(url: str) -> str:
    """Remove tokens/credentials from URL for display."""
    if "@" in url:
        # https://token@github.com/... → https://github.com/...
        protocol = url.split("://")[0] if "://" in url else "https"
        after_at = url.split("@", 1)[1]
        return f"{protocol}://{after_at}"
    return url
