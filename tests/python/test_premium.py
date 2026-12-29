"""Simulate Stripe and Supabase. Never load a real billing key."""

import pytest
from conftest import OWNER_ID, PRIVACY

from backend.app import create_app
from backend.premium import Premium

GUEST = {"Authorization": "Bearer other"}


@pytest.fixture
def live(auth, monkeypatch):
    monkeypatch.setenv("BUY_PREMIUM", "live")
    monkeypatch.setenv("STRIPE_SECRET_KEY", "rk_live_fixture")
    monkeypatch.setenv("STRIPE_PRICE_ID", "price_fixture")
    monkeypatch.setenv("BUY_BILLING_SECRET", "a" * 64)
    row = {"state": "eligible"}

    def record(self, operation="read", **fields):
        if operation == "trial":
            row["state"] = "trial"
        if operation == "sync":
            row["state"] = "paid" if fields["period_end"] else "locked"
        if operation == "bind":
            row["customer"] = fields["stripe_customer"]
        return row.copy()

    monkeypatch.setattr(Premium, "record", record)
    client = create_app(
        demo=True, auth=auth, owner_id=OWNER_ID, beta_mode="invited", privacy=PRIVACY
    ).test_client()
    return client, row


def test_gates(live):
    client, row = live
    assert client.get("/api/account").status_code == 401
    assert (
        "premium" not in client.get("/api/account", headers={"Authorization": "Bearer owner"}).json
    )
    assert client.get("/api/status?billing=return", headers=GUEST).status_code == 402
    assert client.get("/api/account", headers=GUEST).json["premium"]["state"] == "eligible"
    assert client.post("/api/billing/trial", headers=GUEST).json["state"] == "trial"
    assert client.get("/api/status", headers=GUEST).status_code == 200
    row["state"] = "locked"
    assert client.post("/api/billing/trial", headers=GUEST).status_code == 409
    assert client.get("/api/status", headers=GUEST).status_code == 402
    row["state"] = "invited"
    assert "premium" not in client.get("/api/account", headers=GUEST).json
    assert client.post("/api/billing/checkout", headers=GUEST).status_code == 403
    row["state"] = "blocked"
    assert client.get("/api/account", headers=GUEST).status_code == 403


def test_tip_is_separate(live, monkeypatch):
    client, row = live
    assert client.post("/api/billing/tip", headers=GUEST, json={"amount": 5}).status_code == 402
    row["state"] = "invited"
    calls = []

    def stripe(self, path, fields, key):
        calls.append(fields)
        return {"url": "https://checkout.stripe.com/example"}

    monkeypatch.setattr(Premium, "stripe", stripe)
    for amount in (True, 0, 500, "5"):
        assert (
            client.post("/api/billing/tip", headers=GUEST, json={"amount": amount}).status_code
            == 400
        )
    assert client.post("/api/billing/tip", headers=GUEST, json={"amount": 5}).status_code == 200
    assert (
        calls[0]["mode"] == "payment"
        and calls[0]["line_items[0][price_data][unit_amount]"] == "500"
    )
    assert row == {"state": "invited"}


@pytest.mark.parametrize(
    "status,invoice,price,expected",
    [
        ("active", "paid", "price_fixture", 200),
        ("paused", "paid", "price_fixture", 402),
        ("active", "open", "price_fixture", 402),
        ("active", "paid", "other", 402),
    ],
)
def test_verified_access(live, monkeypatch, status, invoice, price, expected):
    client, row = live
    row.update(customer="cus_123", state="locked")
    monkeypatch.setattr(
        Premium,
        "subscriptions",
        lambda self, c: [
            {
                "customer": c,
                "status": status,
                "latest_invoice": {"status": invoice},
                "items": {"data": [{"current_period_end": 2000000000, "price": {"id": price}}]},
            }
        ],
    )
    assert client.get("/api/status", headers=GUEST).status_code == expected
    assert "cus_123" not in client.get("/api/account", headers=GUEST).text


def test_subscription(live, monkeypatch):
    client, row = live
    row["state"] = "trial"
    calls = []

    def stripe(self, path, fields=None, key=None):
        calls.append((path, fields))
        if path.startswith("prices/"):
            return {
                "active": True,
                "currency": "usd",
                "unit_amount": 1000,
                "recurring": {"interval": "month", "interval_count": 1, "usage_type": "licensed"},
            }
        if path == "customers":
            return {"id": "cus_123"}
        if fields is None:
            return {"data": []}
        return {"url": "https://checkout.stripe.com/example"}

    monkeypatch.setattr(Premium, "stripe", stripe)
    assert (
        client.post(
            "/api/billing/checkout", headers=GUEST, json={"price": "fake", "customer": "cus_other"}
        ).status_code
        == 200
    )
    assert calls[-1][1]["customer"] == "cus_123"
    assert calls[-1][1]["line_items[0][price]"] == "price_fixture"
    assert calls[-1][1]["mode"] == "subscription"
    assert row["state"] == "trial"
