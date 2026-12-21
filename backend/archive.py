"""Read the fixed historical sample. Unknown symbols never fall back to simulated or live data."""

import json
from pathlib import Path

from .common import ProviderError, iso_time, now_ms
from .fmp import parse_symbol

AS_OF = "2024-12-20"
SOURCE = "Larxel · S&P 500 Stocks · 2024-12-20"
STOCKS = json.loads((Path(__file__).parent / "data" / f"stocks-{AS_OF}.json").read_text())


def lookup(value):
    symbol = parse_symbol(value)
    if symbol not in STOCKS:
        raise ProviderError(
            404, "OUTSIDE_ARCHIVE", "Outside the historical sample. Try NVDA, AAPL or MSFT."
        )
    return symbol, STOCKS[symbol]


class ArchiveClient:
    configured = True

    def quote(self, value):
        symbol, stock = lookup(value)
        # Each row contains the trading date, close, high, low and volume in that order.
        bars = stock["bars"]
        day, price, _, _, volume = bars[-1]
        high = max(row[2] for row in bars)
        low = min(row[3] for row in bars)
        return {
            "symbol": symbol,
            "name": stock["name"],
            "source": SOURCE,
            "dataType": "archive",
            "exchange": stock["exchange"],
            "currency": "USD",
            "marketCap": stock["marketCap"],
            "price": price,
            "yearHigh": high,
            "yearLow": low,
            "volume": volume,
            "changePct": 100 * (price / bars[-2][1] - 1),
            "fromHighPct": 100 * (price / high - 1),
            "fromLowPct": 100 * (price / low - 1),
            "marketDate": day,
            "marketTimestamp": None,
            "retrievedAt": iso_time(now_ms()),
            "simulated": False,
        }

    scan_quote = quote

    def research(self, value):
        symbol, stock = lookup(value)
        # Missing annual reports and P/E must stay unknown in the score and mandatory checks.
        return {
            "data": {
                "profile": [
                    {
                        "symbol": symbol,
                        "companyName": stock["name"],
                        "industry": stock["industry"],
                        "sector": stock["sector"],
                        "currency": "USD",
                    }
                ],
                "history": [
                    {
                        "symbol": symbol,
                        "date": day,
                        "close": close,
                        "high": high,
                        "low": low,
                        "volume": volume,
                    }
                    for day, close, high, low, volume in stock["bars"]
                ],
            },
            "issues": [],
        }

    def price_history(self, value):
        symbol, stock = lookup(value)
        bars = stock["bars"]
        return {
            "symbol": symbol,
            "source": SOURCE,
            "simulated": False,
            "dataType": "archive",
            "requestedYears": 1,
            "from": bars[0][0],
            "to": bars[-1][0],
            "retrievedAt": iso_time(now_ms()),
            "points": [{"date": row[0], "price": row[1]} for row in bars],
        }
