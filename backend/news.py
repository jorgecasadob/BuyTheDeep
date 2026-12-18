"""Public releases only. No account data, provider secrets or user-supplied URLs."""

import json
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor, wait
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit
from xml.etree import ElementTree
from zoneinfo import ZoneInfo

import httpx

FEEDS = {
    "Calendar": "https://www.bls.gov/schedule/news_release/bls.ics",
    "Fed": "https://www.federalreserve.gov/feeds/press_monetary.xml",
    "BLS employment": "https://www.bls.gov/feed/empsit.rss",
    "BLS CPI": "https://www.bls.gov/feed/cpi.rss",
}
ISSUERS = {
    "NVIDIA": "0001045810",
    "Coinbase": "0001679788",
    "Apple": "0000320193",
    "Microsoft": "0000789019",
}


def release(source, data):
    """Use only dated RSS entries with a link back to the publishing agency."""
    if b"<!ENTITY" in data.upper() or b"\x00" in data:
        return None
    root = ElementTree.fromstring(data)
    for item in root.findall(".//{*}item"):
        link = (item.findtext("{*}link") or "").strip()
        title = " ".join((item.findtext("{*}title") or "").split())
        target = urlsplit(link)
        if target.scheme != "https" or target.netloc != urlsplit(FEEDS[source]).netloc or not title:
            continue
        try:
            date = parsedate_to_datetime(item.findtext("{*}pubDate") or "").astimezone(timezone.utc)
        except (ValueError, TypeError, OverflowError):
            continue
        return dict(source=source, title=title[:250], url=link, date=date.date().isoformat())
    return None


def filing(company, data):
    """Summarise the latest 8-K by filing type. Never republish the underlying document."""
    recent = json.loads(data)["filings"]["recent"]
    for i, form in enumerate(recent["form"]):
        if form != "8-K":
            continue
        accession = recent["accessionNumber"][i]
        if not re.fullmatch(r"[0-9]{10}-[0-9]{2}-[0-9]{6}", accession):
            continue
        url = f"https://www.sec.gov/Archives/edgar/data/{int(ISSUERS[company])}/{accession.replace('-', '')}/{accession}-index.htm"
        earnings = "2.02" in recent["items"][i].split(",")
        return dict(
            source="SEC",
            title=company,
            kind="results" if earnings else "filing",
            date=recent["filingDate"][i],
            url=url,
        )
    return None


def upcoming(data, now):
    """Choose the next jobs or inflation release by its actual scheduled instant."""
    events = []
    calendar = re.sub(r"\r?\n[ \t]", "", data.decode()).replace("\r", "")
    for event in calendar.split("BEGIN:VEVENT")[1:]:
        event = event.partition("END:VEVENT")[0]
        if "STATUS:CANCELLED" in event:
            continue
        name = re.search(r"^SUMMARY:(Employment Situation|Consumer Price Index)\b", event, re.M)
        start = re.search(r'^DTSTART(?:;TZID="?([^"\n;:]+)"?)?:(\d{8}T\d{6})(Z?)$', event, re.M)
        if not name or not start:
            continue
        if start[3]:
            zone = timezone.utc
        elif start[1] in ("America/New_York", "US/Eastern", "Eastern Standard Time"):
            zone = ZoneInfo("America/New_York")
        else:
            continue
        when = (
            datetime.strptime(start[2], "%Y%m%dT%H%M%S")
            .replace(tzinfo=zone)
            .astimezone(timezone.utc)
        )
        if now < when <= now + timedelta(days=45):
            events.append((when, name[1]))
    if events:
        when, title = min(events)
        return dict(
            source="BLS",
            title=title,
            kind="scheduled",
            at=when.isoformat(),
            date=when.date().isoformat(),
            url="https://www.bls.gov/schedule/",
        )
    return None


def fetch(source):
    deadline = time.monotonic() + 6
    url = FEEDS.get(source) or f"https://data.sec.gov/submissions/CIK{ISSUERS[source]}.json"
    try:
        # Fixed destinations, bounded transfer, no redirects and no auth headers.
        with httpx.stream(
            "GET", url, timeout=3, headers={"User-Agent": "BuyTheDeep caroni.financials@gmail.com"}
        ) as response:
            response.raise_for_status()
            buf = bytearray()
            for chunk in response.iter_bytes():
                buf.extend(chunk)
                if len(buf) > 2_000_000 or time.monotonic() >= deadline:
                    return None
        if source == "Calendar":
            return upcoming(buf, datetime.now(timezone.utc))
        row = release(source, bytes(buf)) if source in FEEDS else filing(source, buf)
        if (
            row
            and 0
            <= (
                datetime.now(timezone.utc).date()
                - datetime.strptime(row["date"], "%Y-%m-%d").date()
            ).days
            <= 45
        ):
            return row
    except (
        httpx.HTTPError,
        ImportError,
        ValueError,
        KeyError,
        IndexError,
        TypeError,
        ElementTree.ParseError,
        LookupError,
        AttributeError,
    ):
        return None
    return None


class Bulletin:
    """Serve cached results immediately. Only one refresh can run per worker."""

    def __init__(self):
        self.items = []
        self.by_feed = {}
        self.until = 0
        self.lock = threading.Lock()
        self.refreshing = False

    def read(self):
        with self.lock:
            if not self.refreshing and time.monotonic() >= self.until:
                self.refreshing = True
                threading.Thread(target=self._refresh, daemon=True).start()
            now = datetime.now(timezone.utc)
            visible = [
                item
                for item in self.items
                if (not item.get("at") or datetime.fromisoformat(item["at"]) > now)
                and item["date"] >= (now.date() - timedelta(days=45)).isoformat()
            ]

            return visible, 8 if self.refreshing else max(1, int(self.until - time.monotonic()) + 1)

    def _refresh(self):
        updates = {}
        try:
            with ThreadPoolExecutor(max_workers=4) as pool:
                tasks = {pool.submit(fetch, source): source for source in (*FEEDS, *ISSUERS)}
                done, pending = wait(tasks, timeout=7)
                for task in pending:
                    task.cancel()
                for task in done:
                    if not task.exception() and (row := task.result()):
                        updates[tasks[task]] = row
                with self.lock:
                    if updates:
                        # Keep the last good item per feed, including separate SEC issuers.
                        # read() still filters expired events and old releases.
                        self.by_feed.update(updates)
                        self.items = sorted(
                            self.by_feed.values(),
                            key=lambda x: (x["date"], x["source"], x["title"]),
                            reverse=True,
                        )
                    self.until = time.monotonic() + (900 if updates else 120)
            # Drain late requests before allowing another pool to start.
        finally:
            with self.lock:
                self.refreshing = False
