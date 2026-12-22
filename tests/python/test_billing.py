"""Local sandbox billing contract; mocked Stripe REST, no actual money or network."""

import hashlib
import hmac
import json
import sqlite3

import httpx
import pytest
from conftest import MISSING, OTHER_ID, OWNER_ID, PRIVACY

from backend.app import create_app
from backend.billing import ANIMAL_CARE_PLEDGE, API_VERSION, BillingSandbox, StripeTestAPI

OWNER = {"Authorization": "Bearer owner"}
OTHER = {"Authorization": "Bearer other"}
SECRET = "whsec_test123"
STAMP = 1800000000
CHECKOUT = "https://checkout.stripe.com/c/pay/cs_test_fake"
PORTAL = "https://billing.stripe.com/p/session/test_fake"
INVOICE = "https://invoice.stripe.com/i/test_fake"
PRICE = {
    "id": "price_test123",
    "livemode": False,
    "active": True,
    "billing_scheme": "per_unit",
    "currency": "eur",
    "unit_amount": 1000,
    "recurring": {"interval": "month", "interval_count": 1, "usage_type": "licensed"},
}


class FakeStripe:
    def __init__(self):
        self.calls = []
        self.customers = {}
        self.subs = {}
        self.open = set()
        self.bad_url = False

    def call(self, method, path, *, fields=None, key=None):
        fields = fields or {}
        self.calls.append((method, path, fields, key))
        if path == "prices/price_test123":
            return PRICE.copy()
        if path == "customers":
            assert key.startswith("btd-sandbox-customer-")
            account = fields["metadata[buy_account_id]"]
            assert account in {OWNER_ID, OTHER_ID}
            customer = self.customers.setdefault(account, f"cus_{len(self.customers) + 1}")
            return {"id": customer}
        customer = fields["customer"]
        assert customer in self.customers.values()
        if path == "subscriptions" and method == "GET":
            return {"data": self.subs.get(customer, []), "has_more": False}
        if path == "subscriptions" and method == "POST":
            assert fields["collection_method"] == "send_invoice"
            assert fields["payment_settings[payment_method_types][0]"] == "customer_balance"
            assert (
                fields[
                    "payment_settings[payment_method_options][customer_balance][bank_transfer][eu_bank_transfer][country]"
                ]
                == "ES"
            )
            sub = self.subscription(customer, paid=False, bank=True)
            self.subs[customer] = [sub]
            return sub
        if path == "checkout/sessions" and method == "GET":
            return {
                "has_more": False,
                "data": [{"customer": customer, "status": "open", "url": CHECKOUT}]
                if customer in self.open
                else [],
            }
        if path == "checkout/sessions" and method == "POST":
            assert fields["mode"] == "subscription"
            assert fields["line_items[0][price]"] == PRICE["id"]
            assert fields["success_url"] == "http://localhost:5173/?billing=return"
            assert key.startswith("btd-sandbox-")
            self.open.add(customer)
            return {
                "url": "https://checkout.stripe.com.evil.example/fake" if self.bad_url else CHECKOUT
            }
        if path == "billing_portal/sessions":
            return {"url": PORTAL}
        raise AssertionError(path)

    def subscription(self, customer, *, paid, bank=False, status="active"):
        return {
            "customer": customer,
            "status": status,
            "collection_method": "send_invoice" if bank else "charge_automatically",
            "items": {"data": [{"price": {"id": PRICE["id"]}}]},
            "latest_invoice": {
                "status": "paid" if paid else "open",
                "amount_paid": 1000 if paid else 0,
                "hosted_invoice_url": INVOICE,
            },
        }


@pytest.fixture
def sandbox(tmp_path):
    api = FakeStripe()
    billing = BillingSandbox(
        api,
        PRICE["id"],
        SECRET,
        "http://localhost:5173",
        tmp_path / "ledger.sqlite",
        bank_transfer=True,
        now=lambda: STAMP,
    )
    return billing, api


def client_for(auth, sandbox):
    return create_app(auth=auth, local_demo=True, billing=sandbox[0]).test_client()


def post(client, route, headers=OWNER, **kwargs):
    return client.post("/api/billing/" + route, headers=headers, **kwargs)


def status(client, headers=OWNER):
    return client.get("/api/billing/status", headers=headers)


def test_default_and_hosted_billing_stays_disabled(auth, sandbox, monkeypatch):
    monkeypatch.delenv("BUY_BILLING_SANDBOX", raising=False)
    local = create_app(auth=auth, local_demo=True).test_client()
    assert "billingSandbox" not in local.get("/api/account", headers=OWNER).json
    assert status(local).status_code == 404
    monkeypatch.setenv("BUY_BILLING_SANDBOX", "1")
    hosted = create_app(
        auth=auth,
        demo=True,
        local_demo=True,
        owner_id=OWNER_ID,
        beta_mode="invited",
        privacy=PRIVACY,
        billing=sandbox[0],
    ).test_client()
    assert "billingSandbox" not in hosted.get("/api/account", headers=OWNER).json
    assert status(hosted).status_code == 404
    assert post(hosted, "webhook", headers={}).status_code == 401
    assert not sandbox[1].calls


def test_endpoints_require_verified_account_and_disclosure(auth, sandbox):
    client = client_for(auth, sandbox)
    assert client.get("/api/account", headers=OWNER).json["billingSandbox"] is True
    assert status(client, {}).status_code == 401
    assert post(client, "checkout", headers={}).status_code == 401
    auth.accounts["Bearer owner"]["riskDisclosure"] = MISSING.copy()
    assert status(client).status_code == 403
    assert post(client, "checkout").status_code == 403
    assert not sandbox[1].calls


def test_checkout_price_is_server_owned_and_reused(auth, sandbox):
    client = client_for(auth, sandbox)
    assert status(client).json == {
        "testMode": True,
        "animalCarePledge": ANIMAL_CARE_PLEDGE,
        "price": {"amountMinor": 1000, "currency": "EUR", "interval": "month"},
        "bankTransfer": True,
        "state": "none",
        "canManage": False,
    }
    result = post(
        client,
        "checkout",
        json={
            "price": "price_malicious",
            "customer": "cus_999",
            "accountId": OTHER_ID,
            "success_url": "https://example.test",
        },
    )
    assert result.json == {"url": CHECKOUT}
    assert post(client, "checkout").json == {"url": CHECKOUT}
    assert status(client).json["state"] == "checkout_open"
    assert post(client, "bank-transfer").status_code == 409
    assert post(client, "portal").json == {"url": PORTAL}
    assert status(client, OTHER).json["state"] == "none"
    assert post(client, "portal", headers=OTHER).status_code == 409
    assert list(sandbox[1].customers) == [OWNER_ID]
    assert len([c for c in sandbox[1].calls if c[:2] == ("POST", "checkout/sessions")]) == 1
    assert result.headers["Cache-Control"] == "no-store"


def test_bank_invoice_is_not_paid_until_stripe_confirms(auth, sandbox):
    client = client_for(auth, sandbox)
    result = post(client, "bank-transfer")
    assert result.json == {
        "state": "pending",
        "subscriptionStatus": "active",
        "invoiceUrl": INVOICE,
    }
    assert status(client).json["state"] == "pending"
    assert post(client, "bank-transfer").status_code == 409
    api = sandbox[1]
    customer = api.customers[OWNER_ID]
    api.subs[customer] = [api.subscription(customer, paid=True, bank=True)]
    assert status(client).json["state"] == "paid"
    api.subs[customer][0]["status"] = "past_due"
    assert status(client).json["state"] == "pending"
    assert "premium" not in client.get("/api/account", headers=OWNER).json


def signature(payload, stamp=STAMP):
    signed = str(stamp).encode() + b"." + payload
    return f"t={stamp},v1={hmac.new(SECRET.encode(), signed, hashlib.sha256).hexdigest()}"


def test_webhook_signed_raw_bytes_deduplicated_and_never_grants_access(auth, sandbox):
    client = client_for(auth, sandbox)
    raw = json.dumps(
        {
            "id": "evt_test123",
            "type": "invoice.paid",
            "livemode": False,
            "data": {"object": {"description": "a" * 4000}},
        }
    ).encode()
    for _ in range(2):
        response = post(client, "webhook", headers={"Stripe-Signature": signature(raw)}, data=raw)
        assert response.status_code == 200
    assert (
        post(
            client, "webhook", headers={"Stripe-Signature": signature(raw)}, data=raw + b" "
        ).status_code
        == 400
    )
    assert (
        post(
            client, "webhook", headers={"Stripe-Signature": signature(raw, STAMP - 301)}, data=raw
        ).status_code
        == 400
    )
    assert post(client, "webhook", headers={}, data=raw).status_code == 400
    live = json.dumps({"id": "evt_live123", "type": "invoice.paid", "livemode": True}).encode()
    assert (
        post(
            client, "webhook", headers={"Stripe-Signature": signature(live)}, data=live
        ).status_code
        == 400
    )
    with sqlite3.connect(sandbox[0].path) as db:
        assert db.execute("SELECT * FROM receipts").fetchall() == [("evt_test123", "invoice.paid")]
    assert status(client).json["state"] == "none"


def test_unsafe_stripe_redirect_rejected(auth, sandbox):
    sandbox[1].bad_url = True
    client = client_for(auth, sandbox)
    assert post(client, "checkout").status_code == 503


def test_stripe_http_transport_uses_test_key_version_and_no_live_keys():
    with pytest.raises(ValueError):
        StripeTestAPI("sk_live_abc")

    def handler(req):
        assert str(req.url) == "https://api.stripe.com/v1/checkout/sessions"
        assert req.headers["authorization"] == "Bearer sk_test_abc"
        assert req.headers["stripe-version"] == API_VERSION
        assert req.headers["idempotency-key"] == "request123"
        assert b"mode=subscription" in req.content
        return httpx.Response(200, json={"id": "cs_test_fake", "livemode": False})

    with httpx.Client(transport=httpx.MockTransport(handler)) as http:
        api = StripeTestAPI("sk_test_abc", http=http)
        assert (
            api.call(
                "POST", "checkout/sessions", fields={"mode": "subscription"}, key="request123"
            )["livemode"]
            is False
        )


@pytest.mark.parametrize(
    "language,expected,phrase",
    [
        ("en-US", "en", "30% of each gross subscription payment"),
        ("es-ES", "es", "30 % del importe bruto"),
        ("fr", "en", "stray dogs"),
    ],
)
def test_checkout_uses_same_pledge_as_preview(auth, sandbox, language, expected, phrase):
    client = client_for(auth, sandbox)
    preview = status(client).json["animalCarePledge"][expected]
    location = "Madrid, España" if expected == "es" else "Madrid, Spain"
    assert phrase in preview and location in preview and "Caroni Trading LLC" in preview
    response = post(
        client,
        "checkout",
        headers={**OWNER, "Accept-Language": language},
        json={"custom_text": "Override", "amount": 1},
    )
    assert response.status_code == 200
    fields = sandbox[1].calls[-1][2]
    assert fields["locale"] == expected
    assert fields["custom_text[submit][message]"] == preview
    assert fields["line_items[0][price]"] == PRICE["id"]
    assert fields["line_items[0][quantity]"] == 1
