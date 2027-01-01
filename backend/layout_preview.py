"""Disposable layout-review provider. Synthetic records only; never merge into main."""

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

OWNER_ID = "10000000-0000-4000-8000-000000000001"
# Configured only on the disposable preview service; never put credentials in Git.
OWNER_EMAIL = os.environ.get("LAYOUT_PREVIEW_EMAIL", "reviewer@example.test").strip().lower()
PASSWORD = os.environ["LAYOUT_PREVIEW_PASSWORD"]
if not OWNER_EMAIL or "@" not in OWNER_EMAIL:
    raise ValueError("A valid layout review email is required.")
# The preview contains synthetic data only. Production Auth rules are unchanged.
if len(PASSWORD) < 16:
    raise ValueError("A layout review password of at least 16 characters is required.")
PROVIDER_URL = "https://fixture.supabase.co"
PUBLISHABLE_KEY = "sb_publishable_fixture"
NOW = "2026-01-01T00:00:00Z"


class Fixture:
    """Isolate users, sessions, invitations and records in test-process memory."""

    def __init__(self):
        self.lock = RLock()
        self.users, self.passwords, self.tokens = {}, {}, {}
        self.expiries = {}
        self.profiles, self.risks, self.trades = {}, {}, {}
        self.mail = []
        self.pending_emails = {}
        self.community_votes = {}
        self.invites = set()
        self.members = set()
        self.add_user(
            OWNER_EMAIL,
            PASSWORD,
            {
                "first_name": "Layout",
                "last_name": "Reviewer",
                "username": "layout_reviewer",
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
        self.expiries[token] = expiry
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
        user_id = self.tokens.get(token) if self.expiries.get(token, 0) > time.time() else None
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
        if path == "/rest/v1/rpc/buy_signup_v2_ready":
            return 200, False
        if not user:
            return self.error("bad_jwt", "Authentication required", 401)
        if path == "/auth/v1/user":
            return 200, user
        if path == "/auth/v1/logout":
            self.tokens.pop(token, None)
            self.expiries.pop(token, None)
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

# The only deployed WSGI app uses an in-memory provider, historical market
# archive and a single synthetic account. Do not copy production credentials.
from backend.config import RISK_DISCLOSURE_VERSION

fixture = Fixture()
fixture.risks[(OWNER_ID, RISK_DISCLOSURE_VERSION)] = {
    "version": RISK_DISCLOSURE_VERSION,
    "accepted_at": NOW,
}
period = datetime.now(timezone.utc).strftime("%Y-%m")
fixture.community_votes[period] = {
    "sample-1": {"AMD", "MSFT"},
    "sample-2": {"AMD", "MSFT"},
    "sample-3": {"AMD", "MSFT"},
    "sample-4": {"AMD"},
}
auth = SupabaseAuth(
    PROVIDER_URL,
    PUBLISHABLE_KEY,
    http=httpx.Client(transport=httpx.MockTransport(fixture.httpx_response)),
)
app = create_hosted_app(auth=auth, owner_id=OWNER_ID, beta_mode="owner")
origin = os.environ["RENDER_EXTERNAL_URL"].rstrip("/")
if not origin.startswith("https://") or not origin.endswith(".onrender.com"):
    raise ValueError("Layout preview requires its isolated Render HTTPS origin.")
original_auth_config = app.view_functions["auth_config"]

def preview_auth_config():
    response = original_auth_config()
    data = response.get_json()
    data["url"] = origin
    return jsonify(data)

app.view_functions["auth_config"] = preview_auth_config
app.view_functions["news"] = lambda: jsonify([])

@app.route("/auth/v1/<path:path>", methods=["GET", "POST"])
def preview_auth(path):
    # No account creation, email, password changes, recovery, or test controls.
    allowed = (
        (path == "token" and request.method == "POST"
         and request.args.get("grant_type") == "password")
        or (path == "user" and request.method == "GET")
        or (path == "logout" and request.method == "POST")
    )
    if not allowed:
        return jsonify(message="Unavailable in layout review."), 403
    return provider_bridge("auth/v1/" + path)

@app.route("/rest/v1/<path:path>", methods=["GET", "POST", "PATCH", "DELETE"])
def preview_rest(path):
    if path == "profiles" and request.method != "GET":
        return jsonify(message="Profile editing unavailable in layout review."), 403
    return provider_bridge("rest/v1/" + path)

def provider_bridge(path):
    status, data = fixture.handle(
        request.method,
        "/" + path,
        request.args.to_dict(),
        {k.lower(): v for k, v in request.headers},
        request.get_json(silent=True),
    )
    response = jsonify(data) if data is not None else app.response_class()
    response.status_code = status
    response.headers["Cache-Control"] = "no-store"
    return response
