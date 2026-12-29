"""Hosted billing. Only verified Stripe state can unlock a subscription."""

import os
import re
import time
from urllib.parse import urlsplit

import httpx
from flask import g, jsonify, request

from .reviews import rpc

HOME = "https://buythedeep.app/"
ACTIONS = {"/api/billing/" + action for action in ("trial", "checkout", "portal", "refresh")}


class Premium:
    def __init__(self, auth):
        self.auth = auth
        self.key = os.environ["STRIPE_SECRET_KEY"]
        self.price = os.environ["STRIPE_PRICE_ID"]
        self.proof = os.environ["BUY_BILLING_SECRET"]
        if not (
            re.fullmatch(r"[sr]k_live_[A-Za-z0-9]+", self.key)
            and re.fullmatch(r"price_[A-Za-z0-9]+", self.price)
            and re.fullmatch(r"[a-f0-9]{64}", self.proof)
        ):
            raise ValueError("Invalid live billing configuration")

    def record(self, operation="read", **fields):
        return rpc(
            self.auth,
            "buy_billing",
            {"proof": self.proof, "operation": operation, **fields},
            request.headers["Authorization"][7:],
        )

    def stripe(self, path, fields=None, key=None):
        headers = {"Authorization": "Bearer " + self.key, "Stripe-Version": "2025-03-31.basil"}
        if key:
            headers["Idempotency-Key"] = key
        response = httpx.request(
            "POST" if fields is not None else "GET",
            "https://api.stripe.com/v1/" + path,
            headers=headers,
            data=fields,
            timeout=8,
            follow_redirects=False,
        )
        response.raise_for_status()
        result = response.json()
        if result.get("livemode") is False:
            raise ValueError("Expected live Stripe")
        return result

    def subscriptions(self, customer):
        return self.stripe(
            f"subscriptions?customer={customer}&status=all&limit=100&expand[]=data.latest_invoice"
        )["data"]

    def sync(self, customer):
        end = max(
            (
                item["current_period_end"]
                for sub in self.subscriptions(customer)
                if sub["customer"] == customer
                and sub["status"] == "active"
                and (sub.get("latest_invoice") or {}).get("status") == "paid"
                and not sub.get("pause_collection")
                for item in sub["items"]["data"]
                if item["price"]["id"] == self.price
            ),
            default=None,
        )
        return self.record("sync", stripe_customer=customer, period_end=end)

    def access(self):
        row = self.record()
        if row.get("customer") and (
            row["state"] == "locked" or (request.path == "/api/account" and row["state"] == "trial")
        ):
            try:
                row = self.sync(row["customer"])
            except Exception:
                row["unavailable"] = True
        return row

    def checkout(self, row):
        price = self.stripe("prices/" + self.price)
        if not (
            price["active"]
            and price["currency"] == "usd"
            and price["unit_amount"] == 1000
            and price["recurring"]["interval"] == "month"
            and price["recurring"]["interval_count"] == 1
            and price["recurring"]["usage_type"] == "licensed"
        ):
            raise ValueError("Unexpected plan")
        person = g.account["id"]
        customer = row.get("customer")
        if not customer:
            created = self.stripe(
                "customers",
                {"metadata[account]": person, "email": g.account["email"]},
                "buy-customer-" + person,
            )
            customer = self.record("bind", stripe_customer=created["id"])["customer"]
        if any(
            s["status"] not in ("canceled", "incomplete_expired")
            for s in self.subscriptions(customer)
        ):
            return self.portal(customer)
        for session in self.stripe(f"checkout/sessions?customer={customer}&status=open")["data"]:
            if (
                session.get("client_reference_id") == person
                and session.get("metadata", {}).get("plan") == self.price
            ):
                return session
        return self.stripe(
            "checkout/sessions",
            {
                "mode": "subscription",
                "customer": customer,
                "client_reference_id": person,
                "metadata[plan]": self.price,
                "line_items[0][price]": self.price,
                "line_items[0][quantity]": "1",
                "success_url": HOME + "?billing=return",
                "cancel_url": HOME + "?billing=cancel",
                "custom_text[submit][message]": "Caroni Trading commits 30% of gross subscription payments to animal welfare in Madrid, Spain.",
            },
            f"buy-checkout-{customer}-{self.price}-{int(time.time()) // 1800}",
        )

    def portal(self, customer):
        return self.stripe(
            "billing_portal/sessions",
            {"customer": customer, "return_url": HOME + "?billing=return"},
        )

    def tip(self, amount):
        return self.stripe(
            "checkout/sessions",
            {
                "mode": "payment",
                "line_items[0][price_data][currency]": "usd",
                "line_items[0][price_data][unit_amount]": str(amount * 100),
                "line_items[0][price_data][product_data][name]": "Buy The Deep · One-time tip for research tools",
                "line_items[0][quantity]": "1",
                "success_url": HOME + "?tip=return",
                "cancel_url": HOME + "?tip=cancel",
                "custom_text[submit][message]": "Optional project support. No subscription or change in access.",
            },
            f"buy-tip-{g.account['id']}-{amount}-{int(time.time()) // 300}",
        )

    def register(self, app):
        @app.post("/api/billing/<action>")
        def billing(action):
            row = getattr(g, "premium", {})
            customer = row.get("customer")
            try:
                if action == "tip":
                    data = request.get_json(silent=True)
                    amount = data.get("amount") if isinstance(data, dict) else None
                    if type(amount) is not int or amount not in (3, 5, 10):
                        return jsonify(error="Invalid amount"), 400
                    result = self.tip(amount)
                elif not row or request.path not in ACTIONS or row.get("unavailable"):
                    return jsonify(error="Unavailable"), 403
                elif action == "trial" and row["state"] == "eligible":
                    return jsonify(state=self.record("trial")["state"])
                elif action == "refresh" and customer:
                    return jsonify(state=self.sync(customer)["state"])
                elif action == "portal" and customer:
                    result = self.portal(customer)
                elif action == "checkout" and row["state"] in ("trial", "locked"):
                    result = self.checkout(row)
                else:
                    return jsonify(error="Unavailable"), 409
                url = urlsplit(result["url"])
                if url.scheme != "https" or url.netloc not in (
                    "checkout.stripe.com",
                    "billing.stripe.com",
                ):
                    raise ValueError("Invalid redirect")
                return jsonify(url=result["url"])
            except Exception:
                return jsonify(error="Billing temporarily unavailable"), 503
