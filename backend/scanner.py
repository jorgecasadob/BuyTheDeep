"""The automatic two-stage market scanner.

One background thread per application shares progress across requests. Quote
filters precede detailed research; blocking provider errors halt further calls.
"""

from copy import deepcopy
from threading import RLock, Thread

from .common import ProviderError, iso_time, now_ms, number, parse_time, positive
from .config import SCAN_SETTINGS, UNIVERSE
from .storage import DAY

# Only report data is versioned. The independent request budget must survive upgrades.
SCAN_SCHEMA = 2
BLOCKING = {
    "INVALID_API_KEY",
    "RATE_LIMITED",
    "NOT_CONFIGURED",
    "PROVIDER_UNREACHABLE",
    "PROVIDER_TIMEOUT",
    "INVALID_RESPONSE",
    "REQUEST_FAILED",
    "LOCAL_BUDGET",
    "INTERNAL_ERROR",
}


def initial_screen(quote, settings):
    missing = []
    if quote.get("currency") != "USD":
        missing.append("USD currency not established")
    for key, label in (
        ("marketCap", "market cap"),
        ("price", "price"),
        ("yearHigh", "52-week high"),
    ):
        if positive(quote.get(key)) is None:
            missing.append(label)
    if missing:
        return {
            "status": "unavailable",
            "reason": "Quote unavailable: " + ", ".join(missing),
            "discount": None,
        }
    discount = (1 - quote["price"] / quote["yearHigh"]) * 100
    if quote["marketCap"] < settings["minMarketCap"]:
        return {"status": "filtered", "reason": "Below market-cap threshold", "discount": discount}
    if discount + 1e-8 < settings["minDiscount"]:
        return {"status": "filtered", "reason": "Below discount threshold", "discount": discount}
    return {
        "status": "shortlisted",
        "reason": "Initial price and size filters passed",
        "discount": discount,
    }


def sorted_results(rows):
    def rank(row):
        analysis = row.get("analysis") or {}
        score = analysis.get("score") or {}
        if score.get("state") == "passes-gates":
            priority = -1
        elif score.get("state") == "incomplete":
            priority = 0
        elif analysis:
            priority = 1
        else:
            priority = {"shortlisted": 2, "filtered": 3}.get(row.get("status"), 4)
        points = number(score.get("earnedPoints"))
        discount = number(row.get("discount"))
        return (
            priority,
            -(points if points is not None else -1),
            -(discount if discount is not None else float("-inf")),
            row["symbol"],
        )

    return sorted(rows, key=rank)


def idle_state():
    return {
        "stage": "idle",
        "rows": [],
        "completedQuotes": 0,
        "completedAnalyses": 0,
        "plannedAnalyses": 0,
        "stopReason": "",
        "startedAt": None,
        "finishedAt": None,
    }


def next_scan(state):
    """Retry network interruptions after five minutes. Preserve daily quota stops."""
    if not state.get("finishedAt"):
        return None
    if state.get("stage") == "stopped" and state.get("retryable"):
        finished = parse_time(state["finishedAt"])
        if finished is not None:
            return finished + 300_000
    return parse_time(state["startedAt"]) + DAY


class MarketScanner:
    """Coordinate a shared two-stage scan and publish progress snapshots safely."""

    def __init__(
        self,
        client,
        research,
        store=None,
        budget=None,
        now=now_ms,
        universe=UNIVERSE,
        settings=None,
    ):
        self.client, self.research, self.store, self.budget = client, research, store, budget
        self.now, self.universe = now, tuple(universe)
        self.settings = dict(SCAN_SETTINGS if settings is None else settings)
        self.lock = RLock()
        self.pending = False
        self.state = idle_state()
        saved = store.read() if store else None
        if (
            isinstance(saved, dict)
            and saved.get("schema") == SCAN_SCHEMA
            and saved.get("finishedAt")
            and isinstance(saved.get("rows"), list)
            and saved.get("stage") in ("complete", "stopped")
            and parse_time(saved.get("startedAt")) is not None
        ):
            self.state = {k: v for k, v in saved.items() if k != "schema"}

    def snapshot(self):
        """Return a detached result with current quota and refresh eligibility."""
        with self.lock:
            state = deepcopy(self.state)
            eligible = next_scan(state)
            return {
                **state,
                "rows": sorted_results(state["rows"]),
                "universeSize": len(self.universe),
                "settings": dict(self.settings),
                "budget": self.budget.status() if self.budget else None,
                "nextScanAt": iso_time(eligible) if eligible is not None else None,
            }

    def start(self):
        """Start at most one scan and reuse eligible cached results."""
        with self.lock:
            eligible = next_scan(self.state)
            if self.pending or (eligible is not None and self.now() < eligible):
                return self.snapshot()
            if not self.client.configured:
                raise ProviderError(503, "NOT_CONFIGURED", "Add the FMP API key and restart BUY.")
            rows = [
                {
                    "symbol": symbol,
                    "status": "pending",
                    "reason": "Waiting for initial quote",
                    "quote": None,
                    "discount": None,
                    "analysis": None,
                }
                for symbol in self.universe
            ]
            self.state = {
                **idle_state(),
                "stage": "quotes",
                "rows": rows,
                "startedAt": iso_time(self.now()),
            }
            self.pending = True
            try:
                Thread(target=self.run, name="market-scan", daemon=True).start()
            except Exception:
                self.pending = False
                raise
            return self.snapshot()

    def publish(self, progress):
        # Never publish mutable rows while the worker is editing them.
        with self.lock:
            self.state = deepcopy(progress)

    def run(self):
        """Screen quotes, analyse shortlisted companies and preserve incomplete results."""
        with self.lock:
            progress = deepcopy(self.state)
        rows = progress["rows"]
        stop = ""
        try:
            # Stage one: quote-only screening.
            for row in rows:
                try:
                    row["quote"] = self.client.scan_quote(row["symbol"])
                    row.update(initial_screen(row["quote"], self.settings))
                    progress["completedQuotes"] += 1
                except ProviderError as error:
                    stop = str(error) if error.code in BLOCKING else ""
                    if error.code in ("PROVIDER_TIMEOUT", "PROVIDER_UNREACHABLE"):
                        progress["retryable"] = True
                    row.update(status="pending" if stop else "error", reason=str(error))
                    if not stop:
                        progress["completedQuotes"] += 1
                progress["stopReason"] = stop
                self.publish(progress)
                if stop:
                    break
            # Stage two: research only the most discounted eligible stocks.
            if not stop:
                candidates = sorted(
                    (r for r in rows if r["status"] == "shortlisted"),
                    key=lambda r: (-r["discount"], r["symbol"]),
                )
                chosen = candidates[: self.settings["maxAnalyses"]]
                progress.update(stage="analysis", plannedAnalyses=len(chosen))
                self.publish(progress)
                for row in chosen:
                    try:
                        analysis = self.research.analyse(row["symbol"], quote=row["quote"])
                        row.update(
                            analysis=analysis,
                            status="analysed",
                            reason="Fails one or more strategy gates"
                            if analysis["score"]["state"] == "fails-gates"
                            else "Provisional assessment; full qualification pending",
                        )
                        progress["completedAnalyses"] += 1
                    except ProviderError as error:
                        stop = str(error) if error.code in BLOCKING else ""
                        if error.code in ("PROVIDER_TIMEOUT", "PROVIDER_UNREACHABLE"):
                            progress["retryable"] = True
                        row["reason"] = str(error)
                        if not stop:
                            row["status"] = "analysis-error"
                            progress["completedAnalyses"] += 1
                    progress["stopReason"] = stop
                    self.publish(progress)
                    if stop:
                        break
                for row in candidates[self.settings["maxAnalyses"] :]:
                    row["reason"] = "Price candidate; detailed analysis deferred to conserve quota"
            progress.update(
                stage="stopped" if stop else "complete",
                stopReason=stop,
                finishedAt=iso_time(self.now()),
            )
            progress["rows"] = sorted_results(rows)
            if self.store:
                self.store.write({**progress, "schema": SCAN_SCHEMA})
        except Exception:
            progress.update(
                stage="stopped",
                stopReason="The scanner stopped unexpectedly. Results may be incomplete.",
                finishedAt=iso_time(self.now()),
            )
        finally:
            with self.lock:
                self.state = progress
                self.pending = False
