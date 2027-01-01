"""Loopback-only browser test server; never load credentials or contact real services.

The real Flask app and compiled frontend run unchanged. An in-memory provider
emulates only the Supabase HTTP contracts used by the browser and Python API.
This does not replace testing the actual database policies or SMTP delivery.
"""

import base64
import json
import os
import time
from collections import Counter
from datetime import datetime, timezone
from threading import RLock
from uuid import uuid4

import httpx
from flask import jsonify, request

from backend.app import create_hosted_app
from backend.auth import SupabaseAuth

os.environ["BETA_WHATSAPP_NUMBER"] = "+1 202 555 0142"
OWNER_ID = "10000000-0000-4000-8000-000000000001"
OWNER_EMAIL = "owner@example.test"
PASSWORD = "Test-only-password-123"
NEW_PASSWORD = "New-test-password-456"
PROVIDER_URL = "https://fixture.supabase.co"
PUBLISHABLE_KEY = "sb_publishable_fixture"
NOW = "2026-01-01T00:00:00Z"


class Fixture:
    """Isolate users, sessions, invitations and records in test-process memory."""

    def __init__(self):
        self.lock = RLock()
        self.users, self.passwords, self.tokens = {}, {}, {}
        self.profiles, self.risks, self.trades = {}, {}, {}
        self.mail = []
        self.pending_emails = {}
        self.community_votes = {}
        self.invites = {"guest@example.test"}
        self.members = set()
        self.add_user(
            OWNER_EMAIL,
            PASSWORD,
            {
                "first_name": "Test",
                "last_name": "Owner",
                "username": "test_owner",
                "age": 35,
                "country_code": "ES",
                "sex": "male",
            },
            OWNER_ID,
            confirmed=True,
        )

    def add_user(self, email, password, metadata, user_id=None, *, confirmed=False):
        user_id = user_id or str(uuid4())
        user = {
            "id": user_id,
            "aud": "authenticated",
            "role": "authenticated",
            "email": email,
            "email_confirmed_at": NOW if confirmed else None,
            "created_at": NOW,
            "updated_at": NOW,
            "app_metadata": {"provider": "email", "providers": ["email"]},
            "user_metadata": metadata,
        }
        self.users[user_id] = user
        self.passwords[user_id] = password
        self.profiles[user_id] = {"id": user_id, **metadata}
        return user

    def find(self, email):
        return next((u for u in self.users.values() if u["email"] == email), None)

    def session(self, user):
        # These tokens are fixture-only and are accepted only from our issuance map.
        def encode(data):
            return base64.urlsafe_b64encode(json.dumps(data).encode()).decode().rstrip("=")

        expiry = int(time.time()) + 3600
        token = (
            encode({"alg": "HS256", "typ": "JWT"})
            + "."
            + encode({"sub": user["id"], "exp": expiry, "jti": str(uuid4())})
            + ".fixture"
        )
        self.tokens[token] = user["id"]
        return {
            "access_token": token,
            "token_type": "bearer",
            "expires_in": 3600,
            "expires_at": expiry,
            "refresh_token": "fixture-refresh",
            "user": user,
        }

    @staticmethod
    def error(code, message, status=400):
        return status, {"code": code, "error_code": code, "message": message, "msg": message}

    def handle(self, method, path, query, headers, body):
        """Route the simulated HTTP requests under the same lock as test controls."""
        with self.lock:
            return self.dispatch(method, path, query, headers, body or {})

    def dispatch(self, method, path, query, headers, body):
        token = headers.get("authorization", "").removeprefix("Bearer ")
        user_id = self.tokens.get(token)
        user = self.users.get(user_id)
        # Authentication and invitation lifecycle.
        if path == "/auth/v1/token" and method == "POST":
            candidate = self.find(body.get("email"))
            if (
                not candidate
                or self.passwords[candidate["id"]] != body.get("password")
                or not candidate["email_confirmed_at"]
            ):
                return self.error("invalid_credentials", "Invalid login credentials")
            return 200, self.session(candidate)
        if path == "/auth/v1/signup" and method == "POST":
            email = body.get("email")
            group = body["data"].pop("group_invite", None) == "a" * 64
            if (not group and email not in self.invites) or self.find(email):
                return self.error("signup_disabled", "Invitation required")
            if body["data"].get("acknowledgements") != {
                "policies": "2026-12-21.1",
                "agreement": "2026-12-18.1",
                "risk": "2026-12-16.1",
            }:
                return self.error("signup_disabled", "Missing agreements")
            new = self.add_user(email, body["password"], body["data"])
            self.risks[(new["id"], "2026-12-16.1")] = {
                "version": "2026-12-16.1",
                "accepted_at": NOW,
            }
            self.mail.append({"kind": "confirmation", "email": email})
            return 200, new
        if path == "/auth/v1/recover" and method == "POST":
            if self.find(body.get("email")):
                self.mail.append({"kind": "recovery", "email": body["email"]})
            return 200, {}
        if path == "/rest/v1/rpc/buy_signup_v2_ready":
            return 200, True
        if not user:
            return self.error("bad_jwt", "Authentication required", 401)
        if path == "/auth/v1/user":
            if method == "PUT":
                if "password" in body:
                    self.passwords[user_id] = body["password"]
                if "email" in body:
                    self.pending_emails[user_id] = body["email"]
                    self.mail.append({"kind": "email_change", "email": body["email"]})
            return 200, user
        if path == "/auth/v1/logout":
            self.tokens.pop(token, None)
            return 204, None
        if path == "/rest/v1/rpc/community_picks":
            if (
                not user["email_confirmed_at"]
                or (user_id != OWNER_ID and user_id not in self.members)
                or (user_id, "2026-12-16.1") not in self.risks
            ):
                return self.error("42501", "Insufficient privilege", 403)
            period = datetime.now(timezone.utc).strftime("%Y-%m")
            votes = self.community_votes.setdefault(period, {})
            own = votes.setdefault(user_id, set())
            action, symbol = body.get("action"), body.get("symbol")
            if action not in {"list", "like", "unlike"}:
                return self.error("22023", "Invalid action")
            if action != "list":
                if body.get("expected_period") != period or not symbol:
                    return self.error("22023", "Invalid period or symbol")
                if action == "like":
                    if symbol not in own and len(own) >= 3:
                        return self.error("23514", "Community pick limit reached")
                    own.add(symbol)
                else:
                    own.discard(symbol)
            totals = Counter(ticker for member_votes in votes.values() for ticker in member_votes)
            leaders = [
                {"symbol": ticker, "count": count}
                for ticker, count in sorted(totals.items(), key=lambda row: (-row[1], row[0]))
                if count >= 3
            ]
            return 200, {"period": period, "myLikes": sorted(own), "leaders": leaders}
        if path == "/rest/v1/rpc/research_ideas":
            ideas = user.setdefault("ideas_fixture", [])
            if body["action"] == "submit":
                ideas.append(
                    {"symbol": body["symbol"], "horizon": body["timeframe"], "reviewed": False}
                )
            return 200, {"manager": False, "ideas": ideas}
        if path == "/rest/v1/rpc/caroni_board":
            return 200, {"manager": False, "positions": []}
        if path == "/rest/v1/rpc/caroni_history":
            return 200, {"rows": []}
        if path == "/rest/v1/rpc/buy_beta_has_access":
            return 200, user_id in self.members

        # Database reads/writes are scoped to the token, even in this fake service.
        # The real RLS policies are separately checked by SQL and integration tests.
        table = path.removeprefix("/rest/v1/")
        single = "vnd.pgrst.object" in headers.get("accept", "")
        if table == "profiles":
            row = self.profiles[user_id]
            if query.get("id", "eq." + user_id) != "eq." + user_id:
                return 200, []
            if method == "PATCH":
                row.update(body)
            return 200, row if single else [row]
        if table == "risk_disclaimer_acceptances":
            key = (user_id, query.get("version", "").removeprefix("eq."))
            if method == "POST":
                key = (user_id, body["version"])
                self.risks.setdefault(
                    key,
                    {
                        "version": body["version"],
                        "accepted_at": datetime.now(timezone.utc).isoformat(),
                    },
                )
                return 201, None
            return 200, [self.risks[key]] if key in self.risks else []
        if table == "trading_log":
            rows = [
                row
                for row in self.trades.values()
                if row["user_id"] == user_id
                and query.get("id", "eq." + row["id"]) == "eq." + row["id"]
                and query.get("user_id", "eq." + user_id) == "eq." + user_id
                and (query.get("closed_on") != "is.null" or row["closed_on"] is None)
            ]
            if method == "POST":
                row = {
                    **body,
                    "id": str(uuid4()),
                    "user_id": user_id,
                    "created_at": datetime.now(timezone.utc).isoformat(),
                    "closed_on": None,
                    "return_pct": None,
                }
                self.trades[row["id"]] = row
                return 201, row if single else [row]
            if method == "PATCH":
                for row in rows:
                    row.update(body)
            if method == "DELETE":
                for row in rows:
                    del self.trades[row["id"]]
            rows.sort(key=lambda row: row["created_at"], reverse=True)
            if single:
                return (200, rows[0]) if len(rows) == 1 else self.error("PGRST116", "No row", 406)
            return 200, rows
        return self.error("unsupported", f"Unimplemented fixture route: {path}", 404)

    def httpx_response(self, req):
        status, data = self.handle(
            req.method,
            req.url.path,
            dict(req.url.params),
            req.headers,
            json.loads(req.content) if req.content else {},
        )
        return httpx.Response(status, json=data) if data is not None else httpx.Response(status)


fixture = Fixture()
auth = SupabaseAuth(
    PROVIDER_URL,
    PUBLISHABLE_KEY,
    http=httpx.Client(transport=httpx.MockTransport(fixture.httpx_response)),
)
app = create_hosted_app(
    auth=auth,
    owner_id=OWNER_ID,
    beta_mode="invited",
    privacy={
        "controller": "Test controller",
        "contact": "support@example.test",
        "mailProvider": "Simulated email",
        "reviewed": True,
    },
)


app.view_functions["news"] = lambda: jsonify(
    [
        {
            "source": "Fed",
            "title": "Sample policy release",
            "date": "2026-12-16",
            "url": "https://www.federalreserve.gov/",
        }
    ]
)


@app.route("/__test/supabase/<path:path>", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
def provider_bridge(path):
    """Only Playwright's intercepted provider requests use this loopback route."""
    status, data = fixture.handle(
        request.method,
        "/" + path,
        request.args.to_dict(),
        {k.lower(): v for k, v in request.headers},
        request.get_json(silent=True),
    )
    return (jsonify(data), status) if data is not None else ("", status)


@app.post("/__test/control")
def control():
    """Simulate confirmation/recovery and expose only ephemeral assertions."""
    body = request.get_json()
    with fixture.lock:
        if body.get("action") == "confirm":
            user = fixture.find(body["email"])
            user["email_confirmed_at"] = NOW
            fixture.members.add(user["id"])
            return jsonify(ok=True)
        if body.get("action") == "recover":
            return jsonify(fixture.session(fixture.find(body["email"])))
        if body.get("action") == "revoke":
            fixture.members.discard(fixture.find(body["email"])["id"])
            return jsonify(ok=True)
        return jsonify(
            mail=fixture.mail,
            trades=list(fixture.trades.values()),
            profiles=list(fixture.profiles.values()),
            acknowledgements=len(fixture.risks),
        )


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("TEST_PORT", "43991")), threaded=True)
