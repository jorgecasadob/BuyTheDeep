"""Shared validation, UTC timestamps, and safe API exceptions."""

import math
import time
from datetime import datetime, timezone


class ApiError(Exception):
    """Only these explicitly constructed messages may reach an API caller."""

    def __init__(self, status, code, message):
        super().__init__(message)
        self.status = status
        self.code = code


class ProviderError(ApiError):
    """Market-data failure with a sanitised message."""


class AuthError(ApiError):
    """Authentication or authorisation failure with a sanitised message."""


def now_ms():
    return time.time() * 1000


def iso_time(milliseconds):
    return (
        datetime.fromtimestamp(milliseconds / 1000, tz=timezone.utc)
        .isoformat(timespec="milliseconds")
        .replace("+00:00", "Z")
    )


def parse_time(value):
    """Return epoch milliseconds for an ISO timestamp, or None if invalid."""
    if not isinstance(value, str):
        return None
    try:
        date = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if date.tzinfo is None:
            date = date.replace(tzinfo=timezone.utc)
        return date.timestamp() * 1000
    except (ValueError, OverflowError, OSError):
        return None


def number(value):
    # JSON booleans are not financial numbers.
    return value if type(value) in (int, float) and math.isfinite(value) else None


def positive(value):
    return value if number(value) is not None and value > 0 else None


def round2(value):
    # JavaScript Math.round, not Python's round-to-even.
    return math.floor(value * 100 + 0.5) / 100


def clamp(value, lower=0, upper=1):
    return max(lower, min(upper, value))


def records(rows, symbol):
    return (
        [r for r in rows if isinstance(r, dict) and r.get("symbol") == symbol]
        if isinstance(rows, list)
        else []
    )
