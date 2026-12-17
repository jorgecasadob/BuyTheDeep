"""Financial Modeling Prep adapter.

All requests stay server-side, with a fixed HTTPS origin, timeouts, an explicit
request budget, and safe errors. Restricted endpoints never invent missing data.
"""

import re
from datetime import date

import httpx

from .cache import SingleFlightCache
from .common import ProviderError, iso_time, now_ms, number, positive, records

BASE = "https://financialmodelingprep.com/stable/"
DAY = 86_400_000
SOURCE = "Financial Modeling Prep"


def parse_symbol(value):
    if not isinstance(value, str):
        raise ProviderError(400, "INVALID_SYMBOL", "Enter one stock ticker.")
    symbol = value.strip().upper()
    if not re.fullmatch(r"[A-Z][A-Z0-9.-]{0,14}", symbol):
        raise ProviderError(
            400, "INVALID_SYMBOL", "Use a valid ticker such as AAPL, NVDA or BRK-B."
        )
    return symbol


def percent_from(price, reference):
    return (price / reference - 1) * 100 if reference is not None else None


def market_timestamp(value):
    try:
        return iso_time(value * 1000) if positive(value) is not None else None
    except (ValueError, OverflowError, OSError):
        return None


def normalise_quote(raw, symbol, retrieved_at):
    record = next(iter(records(raw, symbol)), None)
    if record is None:
        raise ProviderError(404, "NO_QUOTE", "No quote was returned for this ticker.")
    price = positive(record.get("price"))
    if price is None:
        raise ProviderError(502, "INVALID_DATA", "The provider returned an invalid price.")
    high, low = positive(record.get("yearHigh")), positive(record.get("yearLow"))
    exchange = record.get("exchange")
    exchange = exchange if isinstance(exchange, str) else None
    currency = record.get("currency")
    if not isinstance(currency, str) or not re.fullmatch(r"[A-Z]{3}", currency):
        currency = (
            "USD"
            if exchange
            and exchange.upper()
            in ("NASDAQ", "NYSE", "AMEX", "NYSEARCA", "NYSE ARCA", "NYSE AMERICAN")
            else None
        )
    return {
        "source": SOURCE,
        "dataType": "quote",
        "symbol": symbol,
        "name": record["name"] if isinstance(record.get("name"), str) else symbol,
        "exchange": exchange,
        "currency": currency,
        "price": price,
        "changePct": number(record.get("changePercentage")),
        "volume": positive(record.get("volume")),
        "marketCap": positive(record.get("marketCap")),
        "yearHigh": high,
        "yearLow": low,
        "fromHighPct": percent_from(price, high),
        "fromLowPct": percent_from(price, low),
        "marketTimestamp": market_timestamp(record.get("timestamp")),
        "marketDate": None,
        "retrievedAt": retrieved_at,
    }


def date_shape(value):
    return isinstance(value, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", value)


def normalise_eod(raw, symbol, retrieved_at):
    valid = sorted(
        (
            r
            for r in records(raw, symbol)
            if date_shape(r.get("date")) and positive(r.get("price")) is not None
        ),
        key=lambda r: r["date"],
        reverse=True,
    )
    if not valid:
        raise ProviderError(404, "NO_QUOTE", "No end-of-day price was returned for this ticker.")
    latest = valid[0]
    previous = next((r for r in valid if r["date"] < latest["date"]), None)
    return {
        "source": SOURCE,
        "dataType": "end-of-day",
        "symbol": symbol,
        "name": symbol,
        "exchange": None,
        "currency": None,
        "price": latest["price"],
        "changePct": percent_from(latest["price"], previous["price"]) if previous else None,
        "volume": positive(latest.get("volume")),
        "marketCap": None,
        "yearHigh": None,
        "yearLow": None,
        "fromHighPct": None,
        "fromLowPct": None,
        "marketTimestamp": None,
        "marketDate": latest["date"],
        "retrievedAt": retrieved_at,
    }


def normalise_price_history(raw, symbol):
    points = {}
    for row in records(raw, symbol):
        day = row.get("date")
        if not date_shape(day) or positive(row.get("price")) is None:
            continue
        try:
            if date.fromisoformat(day).isoformat() != day:
                continue
        except ValueError:
            continue
        points[day] = {"date": day, "price": row["price"]}
    if len(points) < 2:
        raise ProviderError(
            404, "NO_HISTORY", "Fewer than two historical closing prices were available."
        )
    return [points[day] for day in sorted(points)]


class FmpClient:
    """Fetch and normalize permitted FMP datasets under shared cache and quota limits."""

    def __init__(
        self,
        api_key="",
        *,
        http=None,
        now=now_ms,
        ttl_ms=60_000,
        max_entries=100,
        take_request=lambda: None,
    ):
        self.key = api_key.strip()
        self.configured = bool(self.key)
        self.http = (
            http
            if http is not None
            else httpx.Client(timeout=12, follow_redirects=False, trust_env=False)
        )
        self.now = now
        self.ttl_ms = ttl_ms
        self.take_request = take_request
        self.quotes = SingleFlightCache(now, max_entries)
        self.histories = SingleFlightCache(now, max_entries)

    def validate(self, value):
        symbol = parse_symbol(value)
        if not self.configured:
            raise ProviderError(
                503, "NOT_CONFIGURED", "Add your FMP API key to server/.env and restart BUY."
            )
        return symbol

    def get(self, endpoint, symbol, **parameters):
        # Never include the API key or upstream response in logs or exceptions.
        params = {"symbol": symbol, "apikey": self.key}
        params.update({k: str(v) for k, v in parameters.items() if k != "days"})
        if endpoint.startswith("historical-price-eod/"):
            params["from"] = iso_time(self.now() - parameters.get("days", 14) * DAY)[:10]
            params["to"] = iso_time(self.now())[:10]
        self.take_request()
        try:
            response = self.http.get(
                BASE + endpoint,
                params=params,
                headers={"Accept": "application/json"},
                timeout=12,
                follow_redirects=False,
            )
        except httpx.TimeoutException:
            raise ProviderError(
                504, "PROVIDER_TIMEOUT", "Market data request timed out. Try again."
            ) from None
        except httpx.HTTPError:
            raise ProviderError(
                502, "PROVIDER_UNREACHABLE", "Unable to reach the market data provider."
            ) from None
        status = response.status_code
        if status == 401:
            raise ProviderError(
                401, "INVALID_API_KEY", "FMP rejected your API key. Check server/.env."
            )
        if status in (402, 403):
            raise ProviderError(
                403, "ENDPOINT_RESTRICTED", "Your FMP plan does not permit this endpoint."
            )
        if status == 429:
            raise ProviderError(429, "RATE_LIMITED", "FMP request limit reached. Try again later.")
        if not response.is_success:
            raise ProviderError(
                502, "PROVIDER_ERROR", "The market data provider returned an error."
            )
        try:
            data = response.json()
        except ValueError:
            raise ProviderError(
                502, "INVALID_DATA", "The provider returned an unreadable response."
            ) from None
        if not isinstance(data, list):
            raise ProviderError(
                502, "INVALID_DATA", "The provider did not return the expected stock data."
            )
        return data

    def load_quote(self, symbol, allow_fallback):
        """Use an explicitly labelled EOD fallback only when the caller permits it."""
        try:
            raw = self.get("quote", symbol)
            return normalise_quote(raw, symbol, iso_time(self.now()))
        except ProviderError as error:
            if not allow_fallback or error.code != "ENDPOINT_RESTRICTED":
                raise
            raw = self.get("historical-price-eod/light", symbol)
            return normalise_eod(raw, symbol, iso_time(self.now()))

    def quote(self, value):
        symbol = self.validate(value)
        quote, cached = self.quotes.get(symbol, lambda: self.load_quote(symbol, True), self.ttl_ms)
        return {**quote, "cached": cached}

    def scan_quote(self, value):
        symbol = self.validate(value)
        result, _ = self.quotes.get(
            symbol,
            lambda: self.load_quote(symbol, False),
            self.ttl_ms,
            valid=lambda quote: quote["dataType"] == "quote",
        )
        # A concurrent interactive lookup may have returned EOD data. It cannot
        # qualify for scanning or trigger another fallback call.
        if result["dataType"] != "quote":
            raise ProviderError(
                403, "ENDPOINT_RESTRICTED", "Your FMP plan does not permit this endpoint."
            )
        return result

    def load_history(self, symbol):
        """Try the full historical range, with a shorter plan-compatible fallback."""
        years = 20
        try:
            points = normalise_price_history(
                self.get("historical-price-eod/light", symbol, days=7305), symbol
            )
        except ProviderError as error:
            if error.code not in (
                "ENDPOINT_RESTRICTED",
                "NO_HISTORY",
                "PROVIDER_ERROR",
                "INVALID_DATA",
            ):
                raise
            years = 5
            points = normalise_price_history(
                self.get("historical-price-eod/light", symbol, days=1827), symbol
            )
        return {
            "symbol": symbol,
            "requestedYears": years,
            "points": points,
            "from": points[0]["date"],
            "to": points[-1]["date"],
            "retrievedAt": iso_time(self.now()),
            "source": SOURCE,
        }

    def price_history(self, value):
        symbol = self.validate(value)
        result, _ = self.histories.get(symbol, lambda: self.load_history(symbol), 6 * 60 * 60_000)
        return result

    def research(self, value):
        """Collect independent financial datasets, retaining partial coverage and issues."""
        symbol = self.validate(value)
        annual = {"period": "annual", "limit": 5}
        datasets = [
            ("profile", "profile", {}),
            ("ratiosTtm", "ratios-ttm", {}),
            ("ratiosAnnual", "ratios", annual),
            ("history", "historical-price-eod/full", {"days": 370}),
            ("income", "income-statement", annual),
            ("balance", "balance-sheet-statement", annual),
            ("cashFlow", "cash-flow-statement", annual),
        ]
        data, issues = {}, []
        for name, endpoint, params in datasets:
            try:
                data[name] = self.get(endpoint, symbol, **params)
            except ProviderError as error:
                if error.code in (
                    "INVALID_API_KEY",
                    "RATE_LIMITED",
                    "PROVIDER_UNREACHABLE",
                    "PROVIDER_TIMEOUT",
                    "LOCAL_BUDGET",
                ):
                    raise
                data[name] = []
                issues.append({"dataset": name, "code": error.code})
        return {"data": data, "issues": issues}
