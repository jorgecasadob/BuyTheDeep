"""Protect historical cards from accidentally mixing in live or simulated inputs."""

import pytest

from backend.archive import AS_OF, STOCKS, ArchiveClient
from backend.common import ProviderError
from backend.research import ResearchService


def test_prices_are_real_dated_and_consistent():
    client = ArchiveClient()
    assert len(STOCKS) == 70
    assert client.quote("NVDA")["price"] == 134.70
    assert client.quote("AAPL")["price"] == 254.49
    assert client.quote("INTC")["price"] == 19.52
    for symbol, stock in STOCKS.items():
        days = [row[0] for row in stock["bars"]]
        assert len(set(days)) == 250 and days == sorted(days)
        assert all(
            0 < low <= close <= high and volume > 0 for _, close, high, low, volume in stock["bars"]
        )
        quote = client.quote(symbol)
        assert quote["marketDate"] == days[-1] == AS_OF
        assert not quote["simulated"] and not symbol.startswith("DEMO")
        assert client.price_history(symbol)["points"][-1]["price"] == quote["price"]
        assert quote["yearHigh"] == max(row[2] for row in stock["bars"])
        assert quote["yearLow"] == min(row[3] for row in stock["bars"])


def test_no_fabricated_fundamentals_or_unknown_tickers():
    client = ArchiveClient()
    with pytest.raises(ProviderError, match="Outside"):
        client.quote("DEMO01")
    report = ResearchService(client).analyse("INTC")
    assert report["financials"] == [] and report["metrics"]["pe"] is None
    assert report["score"]["state"] == "incomplete"
    assert report["metrics"]["ema21"] > 0 and report["metrics"]["atr14"] > 0
    assert sum(q["price"] <= q["yearHigh"] * 0.85 for q in map(client.quote, STOCKS)) >= 20


def test_research_ideas_match_archive_screen_and_amd_example():
    import re
    from pathlib import Path

    from backend.config import SCAN_SETTINGS
    from backend.scanner import initial_screen

    client = ArchiveClient()
    sql = (Path(__file__).parents[2] / "supabase" / "014_research_ideas.sql").read_text()
    allowed = set(
        re.findall(r"'([A-Z.]+)'", sql.split("symbol not in")[1].split("or timeframe")[0])
    )
    assert allowed == {
        symbol
        for symbol in STOCKS
        if initial_screen(client.quote(symbol), SCAN_SETTINGS)["status"] == "shortlisted"
    }
    score = ResearchService(client).analyse("AMD")["score"]
    assert (score["earnedPoints"], score["availablePoints"]) == (42.65, 45)


def test_community_picks_match_archive_screen():
    import re
    from pathlib import Path

    from backend.config import SCAN_SETTINGS
    from backend.scanner import initial_screen

    client = ArchiveClient()
    sql = (Path(__file__).parents[2] / "supabase" / "015_community_picks.sql").read_text()
    expected = {
        symbol
        for symbol in STOCKS
        if initial_screen(client.quote(symbol), SCAN_SETTINGS)["status"] == "shortlisted"
    }
    # Both the storage constraint and the RPC mutation allowlist must match.
    table_allowed = set(re.findall(r"'([A-Z.]+)'", sql.split("ticker in")[1].split(");")[0]))
    rpc_allowed = set(re.findall(r"'([A-Z.]+)'", sql.split("symbol not in")[1].split("then")[0]))
    assert table_allowed == rpc_allowed == expected
