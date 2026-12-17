"""Combine provider data with the analysis engine, sharing recent results."""

from .analysis import analyse_research
from .cache import SingleFlightCache
from .common import now_ms
from .fmp import parse_symbol


class ResearchService:
    """Provide one cached analysis per symbol, including partial-data diagnostics."""

    def __init__(self, client, now=now_ms, ttl_ms=15 * 60_000, max_entries=50):
        self.client = client
        self.now = now
        self.ttl_ms = ttl_ms
        self.cache = SingleFlightCache(now, max_entries)

    def analyse(self, value, quote=None):
        symbol = parse_symbol(value)

        def load():
            resolved_quote = (
                quote if quote and quote.get("symbol") == symbol else self.client.quote(symbol)
            )
            research = self.client.research(symbol)
            return analyse_research(resolved_quote, **research, now=self.now)

        result, cached = self.cache.get(
            symbol,
            load,
            self.ttl_ms,
            valid=lambda result: (
                quote is None or result["quote"].get("retrievedAt") == quote.get("retrievedAt")
            ),
        )
        return {**result, "cached": cached}
