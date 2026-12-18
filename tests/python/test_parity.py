"""Compare complete reports, all demo histories, ranking and constants to JS."""

import hashlib
import json
import subprocess
import time

import pytest

from backend.analysis import analyse_research, atr, ema
from backend.config import (
    COUNTRY_CODES,
    EMA_DAYS,
    MIN_MARKET_CAP,
    MIN_OWNERSHIP_PCT,
    RISK_DISCLOSURE_VERSION,
    SCAN_SETTINGS,
    UNIVERSE,
)
from backend.demo import DEMO_UNIVERSE, DemoClient
from backend.research import ResearchService
from backend.scanner import MarketScanner


@pytest.fixture(scope="module")
def reference():
    return json.loads(
        subprocess.check_output(["node", "tests/reference-python.mjs"], text=True, timeout=30)
    )


def equal_json(actual, expected, path="root"):
    """Match exact types/keys/text; tolerate only tiny floating point differences."""
    if type(expected) in (float, int):
        assert type(actual) in (float, int), path
        assert actual == pytest.approx(expected, rel=1e-12, abs=1e-9), path
    elif isinstance(expected, dict):
        assert isinstance(actual, dict) and set(actual) == set(expected), path
        for key in expected:
            equal_json(actual[key], expected[key], path + "." + key)
    elif isinstance(expected, list):
        assert isinstance(actual, list) and len(actual) == len(expected), path
        for i, (a, b) in enumerate(zip(actual, expected)):
            equal_json(a, b, f"{path}[{i}]")
    else:
        assert type(actual) is type(expected) and actual == expected, path


def fixed_now():
    return 1797508800000


def test_identical_constants(reference):
    assert list(UNIVERSE) == reference["universe"]
    assert len(UNIVERSE) == len(set(UNIVERSE)) == 70
    assert SCAN_SETTINGS == reference["settings"]
    assert COUNTRY_CODES == set(reference["countryCodes"])
    assert RISK_DISCLOSURE_VERSION == reference["riskVersion"]
    assert (EMA_DAYS, MIN_MARKET_CAP, MIN_OWNERSHIP_PCT) == tuple(
        reference["strategy"][k]
        for k in ("emaDays", "minMarketCapUsd", "minInstitutionalOwnershipPct")
    )


@pytest.mark.parametrize("index", range(24))
def test_demo_quote_history_and_analysis_parity(reference, index):
    expected = reference["reports"][index]
    client = DemoClient(now=fixed_now)
    symbol = expected["symbol"]
    quote = client.quote(symbol)
    data = client.research(symbol)
    equal_json(quote, expected["quote"])
    equal_json(data["data"], expected["data"])
    equal_json(analyse_research(quote, **data, now=fixed_now), expected["report"])
    history = client.price_history(symbol)
    actual_hash = hashlib.sha256(
        "\n".join(f"{p['date']}:{p['price']:.2f}" for p in history["points"]).encode()
    ).hexdigest()
    assert actual_hash == expected["hash"]


@pytest.mark.parametrize("index", range(6))
def test_missing_negative_special_sector_and_year_order(reference, index):
    quote = reference["reports"][0]["quote"]
    variant = reference["variantReports"][index]
    actual = analyse_research(quote, variant["data"], now=fixed_now)
    equal_json(actual, variant["report"])
    assert actual["score"]["state"] != "passes-gates"


def wait(scanner):
    for _ in range(500):
        state = scanner.snapshot()
        if state["finishedAt"]:
            return state
        time.sleep(0.005)
    pytest.fail("Scanner did not complete")


def test_complete_scanner_parity(reference):
    client = DemoClient(now=fixed_now)
    scanner = MarketScanner(
        client, ResearchService(client, now=fixed_now), now=fixed_now, universe=DEMO_UNIVERSE
    )
    scanner.start()
    result = wait(scanner)
    equal_json(result, reference["scan"])


def test_indicator_reference_values():
    assert ema([1, 2, 3], 2) == 2.5
    assert ema([1], 21) is None
    assert ema([True] * 30) is None
    assert atr([{"high": 102, "low": 98, "close": 100}] * 30) == 4
    assert atr([]) is None


@pytest.mark.parametrize(
    ("prior", "currency", "growth"),
    [(2024, "USD", 100), (2023, "USD", None), (2024, "EUR", None), (2024, None, None)],
)
def test_comparable_statements(prior, currency, growth):
    quote = {"symbol": "AAA", "price": 50}
    latest = dict(symbol="AAA", date="2025-12-31", reportedCurrency="USD", revenue=200, ebitda=100)
    previous = dict(latest, date=f"{prior}-12-31", reportedCurrency=currency, revenue=100)
    balance = dict(latest, reportedCurrency="JPY", totalDebt=300, cashAndCashEquivalents=100)
    data = dict(
        income=[latest, previous],
        balance=[balance],
        profile=[dict(symbol="AAA", sector="Technology")],
    )
    report = analyse_research(quote, data)
    assert report["metrics"]["revenueGrowth"] == growth
    assert report["metrics"]["debtRatio"] is None
    assert report["financialCurrency"] is None
    assert report["financials"][0]["balanceCurrency"] == "JPY"
    balance["reportedCurrency"] = "USD"
    assert analyse_research(quote, data)["metrics"]["debtRatio"] == 2
