"""Provider restrictions, fallback, caching, shared scan and persistent quota tests."""

from concurrent.futures import ThreadPoolExecutor
from threading import Event, Lock

import httpx
import pytest
from conftest import NOW
from test_parity import wait

from backend.common import ProviderError
from backend.fmp import FmpClient, normalise_quote, parse_symbol
from backend.research import ResearchService
from backend.scanner import MarketScanner, initial_screen
from backend.storage import DAY, JsonStore, RequestBudget

QUOTE = {
    "symbol": "AAPL",
    "name": "Fixture",
    "price": 70,
    "yearHigh": 100,
    "yearLow": 60,
    "marketCap": 100e9,
    "exchange": "NASDAQ",
    "changePercentage": -2,
    "timestamp": 1797508800,
}
HISTORY = [
    {"symbol": "AAPL", "date": "2025-01-03", "price": 70},
    {"symbol": "AAPL", "date": "2025-01-01", "price": 60},
    {"symbol": "AAPL", "date": "2025-02-31", "price": 999},
    {"symbol": "OTHER", "date": "2025-01-02", "price": 999},
]


def provider(handler, **options):
    return FmpClient(
        "test-private-key",
        http=httpx.Client(transport=httpx.MockTransport(handler)),
        now=lambda: NOW,
        **options,
    )


@pytest.mark.parametrize(
    "value", [None, "", "AAPL,MSFT", "https://evil.example", ["AAPL"], "AAPL?secret", "1A"]
)
def test_symbol_validation(value):
    with pytest.raises(ProviderError) as error:
        parse_symbol(value)
    assert error.value.code == "INVALID_SYMBOL"


def test_quote_normalization_and_missing_key():
    quote = normalise_quote([QUOTE], "AAPL", "2026-12-17T12:00:00.000Z")
    assert quote["currency"] == "USD"
    assert quote["fromHighPct"] == pytest.approx(-30)
    assert quote["fromLowPct"] == pytest.approx(100 / 6)
    assert quote["marketTimestamp"] == "2026-12-17T12:00:00.000Z"
    client = FmpClient(
        "",
        http=httpx.Client(
            transport=httpx.MockTransport(lambda _: pytest.fail("No network without key"))
        ),
    )
    with pytest.raises(ProviderError) as error:
        client.quote("AAPL")
    assert error.value.code == "NOT_CONFIGURED"


def test_fixed_endpoint_and_shared_inflight_quote():
    calls = []
    release = Event()
    started = Event()
    lock = Lock()

    def handler(request):
        with lock:
            calls.append(request)
        assert request.url.host == "financialmodelingprep.com"
        assert request.url.path == "/stable/quote"
        assert request.url.params["symbol"] == "AAPL"
        assert request.url.params["apikey"] == "test-private-key"
        started.set()
        assert release.wait(5)
        return httpx.Response(200, json=[QUOTE])

    client = provider(handler)
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = [pool.submit(client.quote, "aapl") for _ in range(8)]
        assert started.wait(5)
        release.set()
        results = [f.result(timeout=5) for f in futures]
    assert len(calls) == 1
    assert sum(not r["cached"] for r in results) == 1
    assert client.quote("AAPL")["cached"] is True


@pytest.mark.parametrize(
    "status,expected",
    [
        (401, "INVALID_API_KEY"),
        (429, "RATE_LIMITED"),
        (500, "PROVIDER_ERROR"),
        (302, "PROVIDER_ERROR"),
    ],
)
def test_sanitized_errors_and_no_redirect(status, expected):
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(
            status, json={"error": "test-private-key"}, headers={"Location": "https://evil.example"}
        )

    client = provider(handler)
    with pytest.raises(ProviderError) as error:
        client.quote("AAPL")
    assert error.value.code == expected
    assert "test-private-key" not in str(error.value)
    assert len(calls) == 1


def test_restricted_quote_fallback_only_for_interactive_lookup():
    calls = []

    def handler(request):
        calls.append(request.url.path)
        if request.url.path.endswith("/quote"):
            return httpx.Response(403)
        return httpx.Response(200, json=HISTORY[:2])

    client = provider(handler)
    result = client.quote("AAPL")
    assert result["dataType"] == "end-of-day"
    assert result["marketCap"] is None and result["yearHigh"] is None
    assert result["price"] == 70 and result["marketDate"] == "2025-01-03"
    with pytest.raises(ProviderError) as error:
        client.scan_quote("AAPL")
    assert error.value.code == "ENDPOINT_RESTRICTED"
    assert calls == ["/stable/quote", "/stable/historical-price-eod/light", "/stable/quote"]


def test_historical_range_fallback_real_dates_and_caching():
    calls = []

    def handler(request):
        calls.append(request.url)
        return httpx.Response(403) if len(calls) == 1 else httpx.Response(200, json=HISTORY)

    client = provider(handler)
    result = client.price_history("AAPL")
    assert result["requestedYears"] == 5
    assert result["from"] == "2025-01-01" and result["to"] == "2025-01-03"
    assert len(result["points"]) == 2
    assert calls[0].params["from"] < calls[1].params["from"]
    assert client.price_history("AAPL") == result
    assert len(calls) == 2


def test_research_partial_coverage_and_rate_limit_halt():
    paths = []

    def handler(request):
        paths.append(request.url.path)
        if request.url.path.endswith("/ratios-ttm"):
            return httpx.Response(403)
        if request.url.path.endswith("/income-statement"):
            assert request.url.params["period"] == "annual"
            assert request.url.params["limit"] == "5"
        return httpx.Response(200, json=[])

    client = provider(handler)
    result = client.research("AAPL")
    assert result["issues"] == [{"dataset": "ratiosTtm", "code": "ENDPOINT_RESTRICTED"}]
    assert len(paths) == 7
    calls = []

    def limited(request):
        calls.append(request)
        return httpx.Response(429)

    with pytest.raises(ProviderError) as error:
        provider(limited).research("AAPL")
    assert error.value.code == "RATE_LIMITED" and len(calls) == 1


def test_provider_timeout_and_malformed_data():
    def timeout(request):
        raise httpx.ReadTimeout("secret", request=request)

    with pytest.raises(ProviderError) as error:
        provider(timeout).quote("AAPL")
    assert error.value.code == "PROVIDER_TIMEOUT" and "secret" not in str(error.value)
    for response in (httpx.Response(200, json={}), httpx.Response(200, text="invalid")):
        with pytest.raises(ProviderError) as error:
            provider(lambda _: response).quote("AAPL")
        assert error.value.code == "INVALID_DATA"


def test_persistent_request_budget_counts_before_calls(tmp_path):
    clock = [NOW]
    store = JsonStore(tmp_path / "budget.local")
    budget = RequestBudget(limit=2, now=lambda: clock[0], store=store)
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(403)

    client = provider(handler, take_request=budget.take)
    with pytest.raises(ProviderError):
        client.price_history("AAPL")
    assert len(calls) == 2
    restarted = RequestBudget(limit=2, now=lambda: clock[0], store=store)
    assert restarted.status()["used"] == 2
    with pytest.raises(ProviderError) as error:
        restarted.take()
    assert error.value.code == "LOCAL_BUDGET"
    clock[0] += DAY
    restarted.take()
    assert restarted.status()["used"] == 1
    assert store.path.stat().st_mode & 0o777 == 0o600


def test_scanner_reuses_persisted_result_and_research_cache(tmp_path):
    calls = []

    class Fixture:
        configured = True

        def scan_quote(self, symbol):
            calls.append(symbol)
            if symbol == "CCC":
                raise ProviderError(403, "ENDPOINT_RESTRICTED", "Plan restriction")
            return {
                **normalise_quote(
                    [{**QUOTE, "symbol": symbol, "price": 70 if symbol == "AAA" else 90}],
                    symbol,
                    "2026-12-17T12:00:00.000Z",
                )
            }

        quote = scan_quote

        def research(self, symbol):
            calls.append("research:" + symbol)
            return {"data": {}, "issues": []}

    client = Fixture()
    clock = [NOW]

    def now():
        return clock[0]

    research = ResearchService(client, now=now)
    store = JsonStore(tmp_path / "scan.local")
    options = dict(
        client=client, research=research, store=store, now=now, universe=("AAA", "BBB", "CCC")
    )
    scanner = MarketScanner(**options)
    scanner.start()
    scanner.start()
    result = wait(scanner)
    assert result["completedQuotes"] == 3 and result["completedAnalyses"] == 1
    assert result["rows"][0]["symbol"] == "AAA"
    assert calls == ["AAA", "BBB", "CCC", "research:AAA"]
    assert research.analyse("AAA")["cached"] is True
    restarted = MarketScanner(**options)
    assert restarted.start()["stage"] == "complete"
    assert len(calls) == 4
    clock[0] += 25 * 60 * 60_000
    restarted.start()
    wait(restarted)
    assert len(calls) == 8


def test_stop_on_local_quota_and_missing_quote_fields():
    class Limited:
        configured = True

        def scan_quote(self, symbol):
            raise ProviderError(429, "LOCAL_BUDGET", "Local safety limit")

    scanner = MarketScanner(Limited(), None, universe=("AAA", "BBB"))
    scanner.start()
    result = wait(scanner)
    assert result["stage"] == "stopped" and result["stopReason"] == "Local safety limit"
    assert result["completedQuotes"] == 0
    assert (
        initial_screen({"price": 70}, {"minMarketCap": 10e9, "minDiscount": 15})["status"]
        == "unavailable"
    )


@pytest.mark.parametrize(
    "code", ["PROVIDER_TIMEOUT", "PROVIDER_UNREACHABLE", "RATE_LIMITED", "LOCAL_BUDGET"]
)
def test_scanner_cooldown_survives_restart(tmp_path, code):
    calls = []
    clock = [NOW]

    class Provider:
        configured = True

        def scan_quote(self, symbol):
            calls.append(symbol)
            if len(calls) == 1:
                raise ProviderError(504, code, "Interrupted")
            return {**QUOTE, "currency": "USD", "price": 99}

    options = dict(
        client=Provider(),
        research=None,
        universe=("AAPL",),
        store=JsonStore(tmp_path / "retry.local"),
        now=lambda: clock[0],
    )
    scanner = MarketScanner(**options)
    scanner.start()
    result = wait(scanner)
    assert result["stage"] == "stopped"
    scanner = MarketScanner(**options)
    delay = DAY if code in ("RATE_LIMITED", "LOCAL_BUDGET") else 300_000
    clock[0] += delay - 1
    assert scanner.start()["nextScanAt"] == result["nextScanAt"]
    assert calls == ["AAPL"]
    clock[0] += 1
    scanner.start()
    assert wait(scanner)["stage"] == "complete"
    assert calls == ["AAPL", "AAPL"]


def test_legacy_scan_cache_cannot_restore_incomparable_financials(tmp_path):
    store = JsonStore(tmp_path / "old.local")
    store.write(
        dict(
            startedAt="2026-12-17T12:00:00Z",
            finishedAt="2026-12-17T12:01:00Z",
            stage="complete",
            rows=[{"symbol": "AAPL"}],
        )
    )
    scanner = MarketScanner(None, None, store=store)
    assert scanner.snapshot()["rows"] == []
