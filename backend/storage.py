"""Private atomic JSON storage and a rolling provider request ledger."""

import json
import os
import tempfile
from pathlib import Path
from threading import Lock

from .common import ProviderError, iso_time, now_ms, number

DAY = 86_400_000


class JsonStore:
    """Persist local state atomically without exposing it through the web server."""

    def __init__(self, path):
        self.path = Path(path)

    def read(self):
        try:
            return json.loads(self.path.read_text())
        except FileNotFoundError:
            return None

    def write(self, value):
        # mkstemp uses mode 0600. Replace only after a complete successful write.
        fd, temp = tempfile.mkstemp(
            prefix=self.path.name + ".", suffix=".local", dir=self.path.parent
        )
        try:
            with os.fdopen(fd, "w") as stream:
                json.dump(value, stream, allow_nan=False, separators=(",", ":"))
            os.replace(temp, self.path)
        finally:
            Path(temp).unlink(missing_ok=True)


class RequestBudget:
    """One shared rolling 24-hour budget; count before issuing each FMP request."""

    def __init__(self, limit=230, now=now_ms, store=None):
        self.limit, self.now, self.store = limit, now, store
        times = store.read() if store else None
        self.times = [] if times is None else times
        if not isinstance(self.times, list) or any(number(t) is None for t in self.times):
            raise ValueError("Invalid local API budget ledger.")
        self.lock = Lock()

    def prune(self):
        self.times = [t for t in self.times if t > self.now() - DAY]

    def take(self):
        """Reserve one provider request before sending it; reject exhausted budgets."""
        with self.lock:
            self.prune()
            if len(self.times) >= self.limit:
                raise ProviderError(
                    429,
                    "LOCAL_BUDGET",
                    "BUY reached its local 24-hour API safety budget. Try again after the next allowance becomes available.",
                )
            times = [*self.times, self.now()]
            if self.store:
                self.store.write(times)
            self.times = times

    def status(self):
        with self.lock:
            self.prune()
            return {
                "used": len(self.times),
                "limit": self.limit,
                "nextAvailableAt": iso_time(self.times[0] + DAY) if self.times else None,
            }
