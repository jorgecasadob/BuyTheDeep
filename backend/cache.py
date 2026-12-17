"""Thread-safe bounded TTL cache with one in-flight loader per key.

Flask requests and the background scanner can run concurrently. No upstream
request is made while the cache's global lock is held.
"""

from collections import OrderedDict
from concurrent.futures import Future
from threading import Lock


class SingleFlightCache:
    def __init__(self, now, max_entries):
        self.now = now
        self.max_entries = max_entries
        self.entries = OrderedDict()
        self.pending = {}
        self.lock = Lock()

    def get(self, key, load, ttl_ms, *, valid=lambda value: True, fresh=False, expiry=None):
        """Return (result, was_cached). Allow per-value TTL or non-caching results."""
        with self.lock:
            saved = self.entries.get(key)
            if not fresh and saved and saved[0] > self.now() and valid(saved[1]):
                return saved[1], True
            future = self.pending.get(key)
            leader = future is None
            if leader:
                future = Future()
                self.pending[key] = future
        if not leader:
            return future.result(), True
        try:
            result = load()
            until = expiry(result) if expiry else self.now() + ttl_ms
            with self.lock:
                if until > self.now():
                    self.entries[key] = (until, result)
                    while len(self.entries) > self.max_entries:
                        self.entries.popitem(last=False)
                else:
                    self.entries.pop(key, None)
            future.set_result(result)
            return result, False
        except BaseException as error:
            future.set_exception(error)
            raise
        finally:
            with self.lock:
                self.pending.pop(key, None)
