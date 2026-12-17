"""Deterministic fictional companies for all hosted environments.

Mirrors the reference demo's exact dates, prices and financial assumptions.
This module has no network access and cannot return live data.
"""

import math
from datetime import date, timedelta
from functools import lru_cache

from .common import ProviderError, iso_time, now_ms, round2
from .fmp import parse_symbol

DEMO_SOURCE = "Synthetic demonstration data"
DEMO_UNIVERSE = tuple(f"DEMO{i:02}" for i in range(1, 25))
LAST_DATE = "2025-12-31"
SECTORS = ("Technology", "Industrials", "Consumer Cyclical", "Healthcare")
FIRST = date(2006, 1, 1)
END = date.fromisoformat(LAST_DATE)
DATES = tuple(
    day.isoformat()
    for i in range((END - FIRST).days + 1)
    if (day := FIRST + timedelta(days=i)).weekday() < 5
)


@lru_cache(maxsize=24)
def example(symbol):
    """Generate repeatable fictional statements, quotes and historical closes."""
    if symbol not in DEMO_UNIVERSE:
        raise ProviderError(
            404,
            "DEMO_SYMBOL_ONLY",
            "This hosted demonstration uses fictional companies only. Try DEMO01 through DEMO24.",
        )
    index = DEMO_UNIVERSE.index(symbol)
    sector = SECTORS[index % len(SECTORS)]
    name = f"Fictional {sector} Company {index + 1}"
    prices = []
    for i, day in enumerate(DATES):
        remaining = len(DATES) - 1 - i
        trend = (12 + index * 1.5) * (1 + 4.3 * i / (len(DATES) - 1))
        oscillation = 1 + 0.055 * math.sin(i / 29 + index) + 0.022 * math.sin(i * 1.13 + index)
        dip = (0.23 + index % 8 * 0.026 if index < 21 else 0.04) * max(0, 1 - remaining / 45)
        prices.append({"date": day, "price": round2(trend * oscillation * (1 - dip))})
    recent = [p for p in prices if p["date"] > "2024-12-31"]
    price = prices[-1]["price"]
    high = round2(max(p["price"] * 1.015 for p in recent))
    low = round2(min(p["price"] * 0.985 for p in recent))
    cap = (6 if index == 23 else 36 + index * 14) * 1e9
    pe = 11 + index % 9 * 2
    data = {
        "profile": [
            {
                "symbol": symbol,
                "companyName": name,
                "sector": sector,
                "industry": "Illustrative business",
                "currency": "USD",
                "beta": 1 + index / 25,
                "description": "This invented company exists only to demonstrate the app. It is not a listed stock and none of its values represent actual market data.",
            }
        ],
        "ratiosTtm": [{"symbol": symbol, "priceToEarningsRatioTTM": pe}],
        "ratiosAnnual": [],
        "income": [],
        "balance": [],
        "cashFlow": [],
        "history": [
            {
                "symbol": symbol,
                "date": p["date"],
                "close": p["price"],
                "high": round2(p["price"] * 1.015),
                "low": round2(p["price"] * 0.985),
                "volume": 1e6,
            }
            for p in recent
        ],
    }
    for i in range(5):
        year = 2025 - i
        scale = 1 / 1.07**i
        base = {
            "symbol": symbol,
            "date": f"{year}-12-31",
            "fiscalYear": str(year),
            "period": "FY",
            "reportedCurrency": "USD",
        }
        revenue, income, ebitda = cap * 0.45 * scale, cap / pe * scale, cap * 0.13 * scale
        data["ratiosAnnual"].append({**base, "priceToEarningsRatio": 22 + index % 5 + i})
        data["income"].append(
            {**base, "revenue": revenue, "netIncome": income, "ebitda": ebitda, "eps": price / pe}
        )
        data["balance"].append(
            {
                **base,
                "totalAssets": revenue * 2.2,
                "totalLiabilities": revenue * 1.1,
                "totalDebt": revenue * 0.3,
                "cashAndCashEquivalents": revenue * 0.22,
            }
        )
        data["cashFlow"].append(
            {**base, "freeCashFlow": income * 1.05, "operatingCashFlow": income * 1.4}
        )
    quote = {
        "symbol": symbol,
        "name": name,
        "source": DEMO_SOURCE,
        "simulated": True,
        "dataType": "quote",
        "exchange": "DEMO",
        "currency": "USD",
        "price": price,
        "yearHigh": high,
        "yearLow": low,
        "marketCap": cap,
        "volume": 1e6 + index * 150_000,
        "changePct": 100 * (price / prices[-2]["price"] - 1),
        "fromHighPct": 100 * (price / high - 1),
        "fromLowPct": 100 * (price / low - 1),
        "marketTimestamp": None,
        "marketDate": LAST_DATE,
    }
    return quote, prices, data


class DemoClient:
    configured = True

    def __init__(self, now=now_ms):
        self.now = now

    def quote(self, value):
        quote, _, _ = example(parse_symbol(value))
        return {**quote, "retrievedAt": iso_time(self.now())}

    scan_quote = quote

    def research(self, value):
        _, _, data = example(parse_symbol(value))
        return {"data": data, "issues": []}

    def price_history(self, value):
        symbol = parse_symbol(value)
        _, prices, _ = example(symbol)
        return {
            "symbol": symbol,
            "source": DEMO_SOURCE,
            "simulated": True,
            "requestedYears": 20,
            "from": prices[0]["date"],
            "to": prices[-1]["date"],
            "points": prices,
            "retrievedAt": iso_time(self.now()),
        }
