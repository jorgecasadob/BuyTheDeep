"""Public release parsing and caching without any third-party requests."""

import json
import threading
import time
from datetime import datetime, timedelta, timezone

import httpx
import pytest

from backend import news


def test_feeds_reject_nonagency_urls_and_missing_dates():
    rss = b"""<rss><channel><item><title>Jobs</title><link>https://www.bls.gov/jobs</link><pubDate>Wed, 16 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>"""
    assert news.release("BLS employment", rss)["date"] == "2026-12-16"
    assert news.release("Fed", rss) is None
    assert news.release("BLS CPI", rss.replace(b"pubDate", b"unknown")) is None
    assert news.release("BLS CPI", rss.replace(b"https:", b"http:")) is None


def test_filing_metadata():
    data = {
        "form": ["4", "8-K"],
        "accessionNumber": ["", "0001045810-26-000001"],
        "filingDate": ["", "2026-12-16"],
        "items": ["", "2.02,9.01"],
    }

    def read():
        return news.filing("NVIDIA", json.dumps({"filings": {"recent": data}}))

    assert read()["kind"] == "results"
    assert read()["url"].endswith("/0001045810-26-000001-index.htm")
    data["accessionNumber"][1] = "../other"
    assert read() is None


def wait_for_refresh(cache):
    deadline = time.monotonic() + 3
    while cache.refreshing:
        assert time.monotonic() < deadline
        time.sleep(0.01)


def test_single_background_refresh_and_outage_retry(monkeypatch):
    calls = []
    unblock = threading.Event()
    row = {
        "source": "Fed",
        "title": "Policy",
        "date": datetime.now(timezone.utc).date().isoformat(),
    }

    def fetch(source):
        calls.append(source)
        assert unblock.wait(2)
        if source == "Fed":
            return row

    monkeypatch.setattr(news, "fetch", fetch)
    cache = news.Bulletin()
    try:
        for _ in range(10):
            assert cache.read() == ([], 8)
    finally:
        unblock.set()
    wait_for_refresh(cache)
    assert cache.read()[0] == [row]
    assert len(calls) == len(news.FEEDS) + len(news.ISSUERS)
    monkeypatch.setattr(news, "fetch", lambda source: None)
    cache.until = 0
    assert cache.read() == ([row], 8)
    wait_for_refresh(cache)
    rows, retry = cache.read()
    assert rows == [row] and 0 < retry <= 120


def test_cache_hides_expired_events_and_old_releases():
    cache = news.Bulletin()
    cache.until = time.monotonic() + 100
    now = datetime.now(timezone.utc)
    cache.items = [
        {"date": now.date().isoformat(), "at": (now - timedelta(seconds=1)).isoformat()},
        {"date": (now - timedelta(days=46)).date().isoformat()},
    ]
    assert cache.read()[0] == []


@pytest.mark.parametrize("data", [None, b"<broken", b"x" * 2000001])
def test_invalid_or_timed_out_feed(monkeypatch, data):
    from contextlib import contextmanager

    @contextmanager
    def stream(method, url, **kwargs):
        if data is None:
            raise httpx.ReadTimeout("timeout")
        yield httpx.Response(200, content=data, request=httpx.Request(method, url))

    monkeypatch.setattr(httpx, "stream", stream)
    assert news.fetch("Fed") is None


def test_refresh_deadline_discards_late_results(monkeypatch):
    def timeout(tasks, timeout):
        assert timeout == 7
        return set(), set(tasks)

    monkeypatch.setattr(news, "wait", timeout)
    monkeypatch.setattr(news, "fetch", lambda source: {"source": source})
    cache = news.Bulletin()
    cache.read()
    wait_for_refresh(cache)
    assert cache.read()[0] == []


def test_schedule_uses_eastern_daylight_time_and_ignores_past_releases():
    ics = b"""BEGIN:VEVENT
SUMMARY:Employment Situation for June
DTSTART;TZID=America/New_York:20260703T083000
END:VEVENT"""
    assert (
        news.upcoming(ics, datetime(2026, 7, 2, tzinfo=timezone.utc))["at"]
        == "2026-07-03T12:30:00+00:00"
    )
    assert news.upcoming(ics, datetime(2026, 7, 4, tzinfo=timezone.utc)) is None


def test_partial_refresh_preserves_other_feeds_and_separate_issuers(monkeypatch):
    today = datetime.now(timezone.utc).date().isoformat()
    rows = {
        key: dict(source="SEC" if key != "Fed" else key, title=key, date=today)
        for key in ("Fed", "Apple", "NVIDIA")
    }
    monkeypatch.setattr(news, "fetch", rows.get)
    cache = news.Bulletin()
    cache._refresh()
    rows.clear()
    rows["Apple"] = dict(source="SEC", title="New Apple filing", date=today)
    cache._refresh()
    assert sorted(row["title"] for row in cache.read()[0]) == ["Fed", "NVIDIA", "New Apple filing"]
