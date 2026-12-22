"""Opt-in LOCAL Stripe test-mode sandbox; never grants an app entitlement.

Uses the already locked httpx dependency and Stripe's hosted surfaces. Stripe
is authoritative for billing status. The local ledger binds verified account
IDs to Stripe customers and records authenticated webhook receipts, not cards.
"""

import hashlib
import hmac
import json
import os
import re
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import urlsplit

import httpx
from flask import g, jsonify, request

from .common import ApiError

WEBHOOK_PATH = "/api/billing/webhook"
API_VERSION = "2026-12-16.endive"
# Keep the preview and Stripe's hosted payment page on the same approved wording.
ANIMAL_CARE_PLEDGE = {
    "en": (
        "When paid subscriptions launch, Caroni Trading LLC will donate 30% of each "
        "gross subscription payment to animal welfare foundations that care for stray "
        "dogs in Madrid, Spain. This won’t change what you pay."
    ),
    "es": (
        "Cuando lancemos las suscripciones de pago, Caroni Trading LLC donará el 30 % "
        "del importe bruto de cada pago de suscripción a fundaciones de protección animal "
        "que cuidan de perros callejeros en Madrid, España. No pagarás nada extra."
    ),
}
RETURN_ORIGINS = {"http://localhost:5173", "http://127.0.0.1:5173"}
EVENTS = {
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "checkout.session.async_payment_failed",
    "customer.subscription.created",
    "customer.subscription.updated",
    "customer.subscription.deleted",
    "invoice.paid",
    "invoice.payment_failed",
    "invoice.finalized",
}
TERMINAL = {"canceled", "incomplete_expired"}


def unavailable():
    return ApiError(503, "BILLING_UNAVAILABLE", "Test billing is temporarily unavailable.")


def stripe_id(value, prefix):
    if not isinstance(value, str) or not re.fullmatch(prefix + r"_[A-Za-z0-9]+", value):
        raise unavailable()
    return value


def stripe_url(value, *hosts):
    try:
        parsed = urlsplit(value)
        if parsed.scheme == "https" and parsed.netloc in hosts and parsed.path.startswith("/"):
            return value
    except (ValueError, TypeError, AttributeError):
        pass
    raise unavailable()


class StripeTestAPI:
    def __init__(self, secret, http=None):
        if not re.fullmatch(r"(?:sk|rk)_test_[A-Za-z0-9]+", secret):
            raise ValueError("Billing sandbox needs a Stripe test secret key, never a live key.")
        self.http = http or httpx.Client(timeout=15, follow_redirects=False, trust_env=False)
        self.secret = secret

    def call(self, method, path, *, fields=None, key=None):
        headers = {"Authorization": "Bearer " + self.secret, "Stripe-Version": API_VERSION}
        if key:
            headers["Idempotency-Key"] = key
        try:
            response = self.http.request(
                method,
                "https://api.stripe.com/v1/" + path,
                headers=headers,
                **({"params": fields} if method == "GET" else {"data": fields}),
            )
            response.raise_for_status()
            result = response.json()
            if not isinstance(result, dict) or result.get("livemode") is True:
                raise ValueError("Invalid sandbox result")
            return result
        except (httpx.HTTPError, ValueError, TypeError):
            raise unavailable() from None


class BillingSandbox:
    @classmethod
    def from_env(cls, path):
        if os.getenv("BUY_BILLING_SANDBOX") != "1":
            return None
        return cls(
            StripeTestAPI(os.getenv("STRIPE_SECRET_KEY", "")),
            os.getenv("STRIPE_PRICE_ID", ""),
            os.getenv("STRIPE_WEBHOOK_SECRET", ""),
            os.getenv("BUY_BILLING_RETURN_ORIGIN", "http://localhost:5173"),
            path,
            bank_transfer=os.getenv("BUY_BILLING_BANK_TRANSFER") == "1",
            bank_country=os.getenv("BUY_BILLING_EU_BANK_COUNTRY", "ES"),
        )

    def __init__(
        self,
        api,
        price_id,
        webhook_secret,
        origin,
        path,
        *,
        bank_transfer=False,
        bank_country="ES",
        now=time.time,
    ):
        self.api = api
        self.price_id = stripe_id(price_id, "price")
        if not re.fullmatch(r"whsec_[A-Za-z0-9]+", webhook_secret) or origin not in RETURN_ORIGINS:
            raise ValueError(
                "Configure the test webhook secret and a supported localhost return origin."
            )
        self.webhook_secret, self.origin = webhook_secret, origin
        if bank_country not in {"BE", "DE", "ES", "FR", "IE", "NL"}:
            raise ValueError("Invalid Stripe EU virtual bank account country.")
        self.bank_transfer, self.bank_country, self.now = bank_transfer, bank_country, now
        self.path = Path(path)
        fd = os.open(self.path, os.O_CREAT | os.O_RDWR, 0o600)
        os.close(fd)
        os.chmod(self.path, 0o600)
        with self.transaction() as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS customers (account_id TEXT PRIMARY KEY, stripe_id TEXT NOT NULL UNIQUE)"
            )
            db.execute(
                "CREATE TABLE IF NOT EXISTS receipts (event_id TEXT PRIMARY KEY, event_type TEXT NOT NULL)"
            )

    @contextmanager
    def transaction(self):
        # Lock sandbox mutations across local threads/processes; no hosted deployment uses this DB.
        db = sqlite3.connect(self.path, timeout=30)
        try:
            db.execute("BEGIN IMMEDIATE")
            yield db
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    def price(self):
        result = self.api.call("GET", "prices/" + self.price_id)
        recurring = result.get("recurring") or {}
        if (
            result.get("id") != self.price_id
            or result.get("livemode") is not False
            or result.get("active") is not True
            or result.get("currency") not in {"eur", "gbp", "usd"}
            or type(result.get("unit_amount")) is not int
            or result["unit_amount"] <= 0
            or recurring.get("interval") not in {"month", "year"}
            or recurring.get("interval_count") != 1
            or recurring.get("usage_type") != "licensed"
            or result.get("billing_scheme") != "per_unit"
        ):
            raise unavailable()
        return {
            "amountMinor": result["unit_amount"],
            "currency": result["currency"].upper(),
            "interval": recurring["interval"],
        }

    def lookup(self, db, account):
        row = db.execute(
            "SELECT stripe_id FROM customers WHERE account_id=?", (account["id"],)
        ).fetchone()
        return stripe_id(row[0], "cus") if row else None

    def customer(self, db, account):
        found = self.lookup(db, account)
        if found:
            return found
        result = self.api.call(
            "POST",
            "customers",
            fields={"email": account["email"], "metadata[buy_account_id]": account["id"]},
            key="btd-sandbox-customer-" + account["id"],
        )
        customer = stripe_id(result.get("id"), "cus")
        db.execute("INSERT INTO customers VALUES (?, ?)", (account["id"], customer))
        return customer

    def subscriptions(self, customer):
        result = self.api.call(
            "GET",
            "subscriptions",
            fields={
                "customer": customer,
                "status": "all",
                "limit": 100,
                "expand[]": "data.latest_invoice",
            },
        )
        if result.get("has_more") is not False or not isinstance(result.get("data"), list):
            raise unavailable()
        if any(s.get("customer") != customer for s in result["data"]):
            raise unavailable()
        return [s for s in result["data"] if s.get("status") not in TERMINAL]

    def checkout_session(self, customer):
        result = self.api.call(
            "GET",
            "checkout/sessions",
            fields={
                "customer": customer,
                "status": "open",
                "limit": 100,
            },
        )
        if result.get("has_more") is not False or not isinstance(result.get("data"), list):
            raise unavailable()
        if len(result["data"]) > 1:
            raise unavailable()
        if not result["data"]:
            return None
        session = result["data"][0]
        if session.get("customer") != customer or session.get("status") != "open":
            raise unavailable()
        return stripe_url(session.get("url"), "checkout.stripe.com")

    def subscription_state(self, sub):
        items = sub.get("items", {}).get("data", [])
        if len(items) != 1 or items[0].get("price", {}).get("id") != self.price_id:
            raise unavailable()
        invoice = sub.get("latest_invoice") or {}
        if not isinstance(invoice, dict):
            raise unavailable()
        paid = (
            sub.get("status") == "active"
            and invoice.get("status") == "paid"
            and type(invoice.get("amount_paid")) is int
            and invoice["amount_paid"] > 0
        )
        result = {"state": "paid" if paid else "pending", "subscriptionStatus": sub.get("status")}
        if (
            sub.get("collection_method") == "send_invoice"
            and not paid
            and invoice.get("hosted_invoice_url")
        ):
            result["invoiceUrl"] = stripe_url(
                invoice["hosted_invoice_url"], "invoice.stripe.com", "pay.stripe.com"
            )
        return result

    def state(self, account):
        price = self.price()
        result = {
            "testMode": True,
            "animalCarePledge": ANIMAL_CARE_PLEDGE,
            "price": price,
            "bankTransfer": self.bank_transfer and price["currency"] == "EUR",
            "state": "none",
            "canManage": False,
        }
        with self.transaction() as db:
            customer = self.lookup(db, account)
            if not customer:
                return result
            result["canManage"] = True
            subs = self.subscriptions(customer)
            if len(subs) > 1:
                raise unavailable()
            if subs:
                return {**result, **self.subscription_state(subs[0])}
            if self.checkout_session(customer):
                result["state"] = "checkout_open"
        return result

    def start(self, account, bank=False, language="en"):
        price = self.price()
        if bank and (not self.bank_transfer or price["currency"] != "EUR"):
            raise ApiError(409, "BANK_DISABLED", "Test bank transfers are not enabled.")
        # Commit customer binding before creating a session/subscription. A failed checkout
        # retry cannot accidentally create an unrelated customer.
        with self.transaction() as db:
            customer = self.customer(db, account)
        with self.transaction():
            if self.subscriptions(customer):
                raise ApiError(
                    409, "BILLING_EXISTS", "A test subscription already exists. Manage it instead."
                )
            existing = self.checkout_session(customer)
            if existing:
                if bank:
                    raise ApiError(
                        409,
                        "CHECKOUT_OPEN",
                        "Finish the open test checkout before starting a bank transfer.",
                    )
                return {"url": existing}
            # List-before-create and the local transaction prevent concurrent starts. A
            # short stable Stripe idempotency window also covers an ambiguous API response.
            key = (
                f"btd-sandbox-{customer}-{'bank' if bank else 'checkout'}-{int(self.now()) // 900}"
            )
            if bank:
                sub = self.api.call(
                    "POST",
                    "subscriptions",
                    key=key,
                    fields={
                        "customer": customer,
                        "items[0][price]": self.price_id,
                        "collection_method": "send_invoice",
                        "days_until_due": 7,
                        "payment_settings[payment_method_types][0]": "customer_balance",
                        "payment_settings[payment_method_options][customer_balance][funding_type]": "bank_transfer",
                        "payment_settings[payment_method_options][customer_balance][bank_transfer][type]": "eu_bank_transfer",
                        "payment_settings[payment_method_options][customer_balance][bank_transfer][eu_bank_transfer][country]": self.bank_country,
                        "expand[]": "latest_invoice",
                    },
                )
                return self.subscription_state(sub)
            session = self.api.call(
                "POST",
                "checkout/sessions",
                key=key,
                fields={
                    "customer": customer,
                    "mode": "subscription",
                    "locale": language,
                    "custom_text[submit][message]": ANIMAL_CARE_PLEDGE[language],
                    "line_items[0][price]": self.price_id,
                    "line_items[0][quantity]": 1,
                    "client_reference_id": account["id"],
                    "success_url": self.origin + "/?billing=return",
                    "cancel_url": self.origin + "/?billing=return",
                },
            )
            return {"url": stripe_url(session.get("url"), "checkout.stripe.com")}

    def portal(self, account):
        with self.transaction() as db:
            customer = self.lookup(db, account)
        if not customer:
            raise ApiError(409, "BILLING_CUSTOMER_REQUIRED", "Start a test checkout first.")
        result = self.api.call(
            "POST",
            "billing_portal/sessions",
            fields={
                "customer": customer,
                "return_url": self.origin + "/?billing=return",
            },
        )
        return {"url": stripe_url(result.get("url"), "billing.stripe.com")}

    def webhook(self, raw, header):
        # Stripe signs the unmodified request bytes with a timestamp and HMAC-SHA256.
        # Reject replays outside the five-minute delivery tolerance; deduplicate within it.
        try:
            parts = [part.split("=", 1) for part in header.split(",")]
            timestamps = [v for k, v in parts if k == "t"]
            signatures = [v for k, v in parts if k == "v1"]
            if len(timestamps) != 1 or not signatures or abs(self.now() - int(timestamps[0])) > 300:
                raise ValueError()
            digest = hmac.new(
                self.webhook_secret.encode(), timestamps[0].encode() + b"." + raw, hashlib.sha256
            ).hexdigest()
            if not any(hmac.compare_digest(digest, sig) for sig in signatures):
                raise ValueError()
            event = json.loads(raw)
            if not isinstance(event, dict) or event.get("livemode") is not False:
                raise ValueError()
            if not re.fullmatch(r"evt_[A-Za-z0-9]+", event.get("id", "")):
                raise ValueError()
            if not isinstance(event.get("type"), str):
                raise ValueError()
        except (TypeError, ValueError, AttributeError, UnicodeError):
            raise ApiError(
                400, "WEBHOOK_INVALID", "Invalid test webhook signature or payload."
            ) from None
        if event["type"] in EVENTS:
            with self.transaction() as db:
                db.execute(
                    "INSERT OR IGNORE INTO receipts VALUES (?, ?)", (event["id"], event["type"])
                )
        # Events are only receipts. Status is freshly retrieved from Stripe, not derived
        # from a redirect, event order or browser data. No access is granted by this sandbox.
        return {"received": True}


def register_billing(app, billing):
    @app.get("/api/billing/status")
    def billing_status():
        return jsonify(billing.state(g.account))

    @app.post("/api/billing/checkout")
    def billing_checkout():
        language = request.accept_languages.best_match(["en", "es"], default="en")
        return jsonify(billing.start(g.account, language=language))

    @app.post("/api/billing/bank-transfer")
    def billing_bank():
        return jsonify(billing.start(g.account, bank=True))

    @app.post("/api/billing/portal")
    def billing_portal():
        return jsonify(billing.portal(g.account))

    @app.post(WEBHOOK_PATH)
    def billing_webhook():
        return jsonify(
            billing.webhook(request.get_data(), request.headers.get("Stripe-Signature", ""))
        )
