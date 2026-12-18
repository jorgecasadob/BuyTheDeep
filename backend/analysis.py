"""Calculate the existing BUY financial/technical metrics and strategy gates.

Preserve the original response fields and scoring weights. In particular,
missing financial data and unavailable institutional ownership never pass a gate.
"""

import re
from statistics import median

from .common import clamp, iso_time, now_ms, number, positive, records, round2
from .config import EMA_DAYS, MIN_MARKET_CAP

DATE_PATTERN = re.compile(r"\d{4}-\d{2}-\d{2}")


def ema(values, length=21):
    """Seed an exponential moving average with the first complete window."""
    if (
        type(length) is not int
        or length < 1
        or len(values) < length
        or any(number(v) is None for v in values)
    ):
        return None
    value = sum(values[:length]) / length
    factor = 2 / (length + 1)
    for close in values[length:]:
        value += factor * (close - value)
    return value


def atr(rows, length=14):
    """Compute Wilder-smoothed daily true range from chronological OHLC rows."""
    if type(length) is not int or length < 1 or len(rows) < length + 1:
        return None
    ranges = []
    for previous, row in zip(rows, rows[1:]):
        high, low, close = row.get("high"), row.get("low"), previous.get("close")
        if any(number(v) is None for v in (high, low, close)) or high < low:
            return None
        ranges.append(max(high - low, abs(high - close), abs(low - close)))
    value = sum(ranges[:length]) / length
    for true_range in ranges[length:]:
        value = (value * (length - 1) + true_range) / length
    return value


def yearly(rows, symbol):
    """Keep the most recent record per valid fiscal year."""
    result = {}
    for row in records(rows, symbol):
        date = row.get("date")
        if (
            not isinstance(date, str)
            or not DATE_PATTERN.fullmatch(date)
            or row.get("period") not in (None, "", "FY")
        ):
            continue
        year = str(row.get("fiscalYear") or date[:4])
        if not re.fullmatch(r"\d{4}", year):
            continue
        if year not in result or date > result[year]["date"]:
            result[year] = row
    return result


def daily(rows, symbol):
    """Deduplicate valid daily observations and return them oldest first."""
    result = {}
    for row in records(rows, symbol):
        date = row.get("date")
        if (
            isinstance(date, str)
            and DATE_PATTERN.fullmatch(date)
            and positive(row.get("close")) is not None
        ):
            result[date] = {
                "date": date,
                **{key: number(row.get(key)) for key in ("close", "high", "low", "volume")},
            }
    return [result[date] for date in sorted(result)]


def text(value):
    return value if isinstance(value, str) and value.strip() else None


def score_part(label, maximum, points, note):
    return {
        "label": label,
        "max": maximum,
        "points": None if points is None else round2(clamp(points, 0, maximum)),
        "note": note,
    }


def gate(label, state, detail):
    return {"label": label, "state": state, "detail": detail}


def gate_state(value):
    return "unknown" if value is None else "pass" if value else "fail"


def financial_history(data, symbol):
    """Join statements only on the same fiscal year; never impute other years."""
    income = yearly(data.get("income"), symbol)
    balance = yearly(data.get("balance"), symbol)
    cash_flow = yearly(data.get("cashFlow"), symbol)
    rows = []
    for year in sorted(set(income) | set(balance) | set(cash_flow), reverse=True)[:5]:
        inc, bal, cf = (d.get(year, {}) for d in (income, balance, cash_flow))

        # A filing can switch reporting currency between years or statements.
        def unit(row):
            code = (text(row.get("reportedCurrency")) or "").strip().upper()
            return code if re.fullmatch("[A-Z]{3}", code) else None

        units = {unit(row) for row in (inc, bal, cf) if row}
        rows.append(
            {
                "year": year,
                "date": inc.get("date") or bal.get("date") or cf.get("date"),
                "currency": next(iter(units)) if len(units) == 1 else None,
                "incomeCurrency": unit(inc),
                "balanceCurrency": unit(bal),
                "cashFlowCurrency": unit(cf),
                **{key: number(inc.get(key)) for key in ("revenue", "netIncome", "ebitda", "eps")},
                "assets": number(bal.get("totalAssets")),
                "liabilities": number(bal.get("totalLiabilities")),
                "debt": number(bal.get("totalDebt")),
                "cash": number(bal.get("cashAndCashEquivalents")),
                "freeCashFlow": number(cf.get("freeCashFlow")),
                "operatingCashFlow": number(cf.get("operatingCashFlow")),
            }
        )
    return rows


def analyse_research(quote, data, issues=None, now=now_ms):
    """Build the financial report, scorecard, explicit gates and coverage summary."""
    symbol = quote["symbol"]
    profile = next(iter(records(data.get("profile"), symbol)), {})
    ttm = next(iter(records(data.get("ratiosTtm"), symbol)), {})
    financials = financial_history(data, symbol)
    latest = financials[0] if financials else {}
    previous = financials[1] if len(financials) > 1 else {}
    sector = text(profile.get("sector"))
    financial_sector = sector is not None and bool(re.search("financial|real estate", sector, re.I))
    normal_sector = sector is not None and not financial_sector

    # Technical measures and historical P/E, based on available observations.
    rows = daily(data.get("history"), symbol)
    last = rows[-1] if rows else {}
    ema21 = ema([row["close"] for row in rows], EMA_DAYS)
    ema_offset = (quote["price"] / ema21 - 1) * 100 if positive(ema21) else None
    atr14 = atr(rows)
    atr_pct = (
        atr14 / last["close"] * 100 if atr14 is not None and positive(last.get("close")) else None
    )
    pe = number(ttm.get("priceToEarningsRatioTTM"))
    pe_history = [
        row["priceToEarningsRatio"]
        for row in yearly(data.get("ratiosAnnual"), symbol).values()
        if positive(row.get("priceToEarningsRatio")) is not None
    ]
    median_pe = median(pe_history) if len(pe_history) >= 3 else None
    high, low = positive(quote.get("yearHigh")), positive(quote.get("yearLow"))
    valid_range = high is not None and low is not None and high > low
    drawdown = max(0, (1 - quote["price"] / high) * 100) if valid_range else None
    range_position = clamp((quote["price"] - low) / (high - low)) * 100 if valid_range else None
    market_cap = positive(quote.get("marketCap"))
    if market_cap is None and profile.get("currency") == "USD":
        market_cap = positive(profile.get("marketCap"))
    revenue_growth = (
        (latest["revenue"] / previous["revenue"] - 1) * 100
        if previous
        and int(latest["year"]) == int(previous["year"]) + 1
        and latest.get("incomeCurrency")
        and latest["incomeCurrency"] == previous["incomeCurrency"]
        and positive(previous.get("revenue"))
        and number(latest.get("revenue")) is not None
        else None
    )
    debt_ratio = (
        (latest["debt"] - latest["cash"]) / latest["ebitda"]
        if normal_sector
        and latest.get("incomeCurrency")
        and latest["incomeCurrency"] == latest["balanceCurrency"]
        and positive(latest.get("ebitda"))
        and number(latest.get("debt")) is not None
        and number(latest.get("cash")) is not None
        else None
    )
    profit = latest.get("netIncome")
    fcf = latest.get("freeCashFlow") if normal_sector else None

    # The weights and thresholds intentionally match the v0.8.7 JavaScript engine.
    parts = [
        score_part(
            "Profitability",
            10,
            None if profit is None else 10 if profit > 0 else 0,
            "Latest annual net income is positive.",
        ),
        score_part(
            "Free cash flow",
            10,
            None if fcf is None else 10 if fcf > 0 else 0,
            "Positive annual FCF; financial and real-estate sectors need separate analysis.",
        ),
        score_part(
            "Debt sustainability",
            10,
            None if debt_ratio is None else 10 * clamp((4 - debt_ratio) / 2.5),
            "Net debt / annual EBITDA: full points at ≤1.5×; zero at ≥4×.",
        ),
        score_part(
            "52-week drawdown",
            15,
            None if drawdown is None else 15 * clamp((drawdown - 10) / 25),
            "10% to 35% drawdown from high.",
        ),
        score_part(
            "52-week low proximity",
            10,
            None if range_position is None else 10 * clamp((60 - range_position) / 45),
            "Full points within bottom 15% of range; zero above 60%.",
        ),
        score_part(
            "Valuation",
            20,
            None
            if pe is None
            else 0
            if pe <= 0
            else None
            if median_pe is None
            else 20 * clamp((1.25 - pe / median_pe) / 0.65),
            "Trailing P/E compared with median of at least three positive annual P/E readings.",
        ),
        score_part(
            "EMA 21 deviation",
            10,
            None if ema_offset is None else 10 * clamp(-ema_offset / 12),
            "Price below daily EMA 21; full points at 12% below.",
        ),
        score_part(
            "Volatility",
            10,
            None
            if atr_pct is None
            else 10
            * (
                clamp(atr_pct / 2)
                if atr_pct < 2
                else 1
                if atr_pct <= 5
                else clamp((10 - atr_pct) / 5)
            ),
            "ATR14 / last daily close; target band 2–5%. Excess volatility is penalised.",
        ),
        score_part(
            "Institutional ownership",
            5,
            None,
            "Required ownership data unavailable on current plan.",
        ),
    ]
    available = [part for part in parts if part["points"] is not None]
    available_points = sum(part["max"] for part in available)
    earned_points = round2(sum(part["points"] for part in available))
    cap_known = market_cap is not None and "USD" in (quote.get("currency"), profile.get("currency"))
    gates = [
        gate(
            "Market cap ≥ $10B",
            gate_state(market_cap >= MIN_MARKET_CAP if cap_known else None),
            "Initial large-cap requirement.",
        ),
        gate(
            "Institutional ownership > 50%",
            "unknown",
            "Mandatory; owner percentage is not available.",
        ),
        gate(
            "Positive trailing P/E",
            gate_state(None if pe is None else pe > 0),
            "Negative earnings do not meet the profitability rule.",
        ),
        gate(
            "Latest fiscal-year profit",
            gate_state(None if profit is None else profit > 0),
            "Annual net income must be positive.",
        ),
        gate(
            "Latest fiscal-year FCF",
            gate_state(None if fcf is None else fcf > 0),
            "Positive FCF for non-financial companies; specialised sectors require a different model.",
        ),
    ]
    states = {item["state"] for item in gates}
    state = (
        "fails-gates"
        if "fail" in states
        else "incomplete"
        if "unknown" in states or available_points < 100
        else "passes-gates"
    )
    return {
        "quote": quote,
        "profile": {
            "name": text(profile.get("companyName")) or quote.get("name"),
            "sector": sector,
            "industry": text(profile.get("industry")),
            "description": text(profile.get("description")),
            "beta": number(profile.get("beta")),
            "currency": text(profile.get("currency")) or quote.get("currency"),
        },
        "metrics": {
            "marketCap": market_cap,
            "pe": pe,
            "medianPe": median_pe,
            "peHistoryCount": len(pe_history),
            "revenueGrowth": revenue_growth,
            "debtRatio": debt_ratio,
            "ema21": ema21,
            "emaOffset": ema_offset,
            "atr14": atr14,
            "atrPct": atr_pct,
            "drawdown": drawdown,
            "rangePosition": range_position,
            "sharesOwned": None,
            "historyCount": len(rows),
            "lastDailyDate": last.get("date"),
        },
        "financials": financials,
        "financialCurrency": latest.get("currency"),
        "history": [{"date": row["date"], "close": row["close"]} for row in rows],
        "score": {
            "parts": parts,
            "earnedPoints": earned_points,
            "availablePoints": available_points,
            "maxPoints": 100,
            "state": state,
            "gates": gates,
        },
        "issues": issues if issues is not None else [],
        "analysedAt": iso_time(now()),
    }
