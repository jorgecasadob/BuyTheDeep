"""API integration and hosted protection, exercised through Flask's HTTP client."""

import json
from pathlib import Path

import pytest
from conftest import ACCEPTED, MISSING, OWNER_ID, PRIVACY, PUBLIC

from backend.app import create_app, create_hosted_app
from backend.common import AuthError
from backend.config import RISK_DISCLOSURE_VERSION
from backend.demo import DemoClient

OWNER = {"Authorization": "Bearer owner"}
OTHER = {"Authorization": "Bearer other"}
MARKET_ROUTES = [
    ("GET", "/api/news"),
    ("GET", "/api/status"),
    ("GET", "/api/scan"),
    ("POST", "/api/scan"),
    ("GET", "/api/quote?symbol=DEMO01"),
    ("GET", "/api/analyse?symbol=DEMO01"),
    ("GET", "/api/history?symbol=DEMO01"),
]


class NoCalls:
    configured = True

    def __getattr__(self, _name):
        raise AssertionError("Provider called without permission")


def test_every_market_route_locked_before_risk_acceptance(auth):
    auth.accounts["Bearer owner"]["riskDisclosure"] = dict(MISSING)
    client = create_app(auth=auth, client=NoCalls()).test_client()
    for method, route in MARKET_ROUTES:
        anonymous = client.open(route, method=method)
        assert anonymous.status_code == 401
        unaccepted = client.open(route, method=method, headers=OWNER)
        assert unaccepted.status_code == 403
        assert unaccepted.json["code"] == "RISK_ACCEPTANCE_REQUIRED"
        assert unaccepted.headers["Cache-Control"] == "no-store"
    assert client.get("/api/account", headers=OWNER).status_code == 200
    invalid = {"accepted": True, "version": RISK_DISCLOSURE_VERSION, "accountId": "another-account"}
    assert (
        client.post("/api/account/risk-disclosure", json=invalid, headers=OWNER).status_code == 400
    )
    invalid["accountId"] = OWNER_ID
    invalid["accepted"] = 1
    assert (
        client.post("/api/account/risk-disclosure", json=invalid, headers=OWNER).status_code == 400
    )
    invalid["accepted"] = True
    assert (
        client.post("/api/account/risk-disclosure", json=invalid, headers=OWNER).json[
            "riskDisclosure"
        ]
        == ACCEPTED
    )
    assert client.get("/api/status", headers=OWNER).status_code == 200


def test_local_and_owner_only_api_contracts(auth):
    client = create_app(auth=auth, client=DemoClient()).test_client()
    assert client.get("/api/auth/config").json == PUBLIC
    assert client.get("/api/account", headers=OWNER).json["id"] == OWNER_ID
    quote = client.get("/api/quote?symbol=DEMO01", headers=OWNER).json
    assert quote["simulated"] is True
    result = client.get("/api/analyse?symbol=DEMO01", headers=OWNER).json
    assert len(result["financials"]) == 5
    assert result["score"]["state"] == "incomplete"
    history = client.get("/api/history?symbol=DEMO01", headers=OWNER).json
    assert history["points"][-1]["price"] == quote["price"]
    assert client.get("/api/quote?symbol=DEMO01&symbol=DEMO02", headers=OWNER).status_code == 400
    assert client.get("/api/unrecognised", headers=OWNER).json["code"] == "NOT_FOUND"
    hosted = create_app(demo=True, auth=auth, owner_id=OWNER_ID, client=NoCalls()).test_client()
    config = hosted.get("/api/auth/config").json
    assert config["registrationEnabled"] is False
    assert config["betaMode"] == "owner"
    assert hosted.get("/api/quote?symbol=DEMO01", headers=OWNER).json["code"] == "OUTSIDE_ARCHIVE"
    assert hosted.get("/api/account", headers=OTHER).status_code == 403
    auth.accounts["Bearer owner"]["email"] = "changed@example.test"
    assert hosted.get("/api/account", headers=OWNER).json["emailChangeEnabled"] is True
    auth.accounts["Bearer other"]["email"] = "owner@example.test"
    assert hosted.get("/api/account", headers=OTHER).status_code == 403


def test_invited_beta_checks_membership_each_time(auth):
    client = create_app(
        demo=True, auth=auth, owner_id=OWNER_ID, beta_mode="invited", privacy=PRIVACY
    ).test_client()
    assert client.get("/api/auth/config").json["registrationEnabled"] is True
    assert client.get("/api/auth/config").json["privacy"] == {
        k: v for k, v in PRIVACY.items() if k != "reviewed"
    }
    assert client.get("/api/quote?symbol=MSFT", headers=OTHER).status_code == 200
    auth.member = False
    assert client.get("/api/quote?symbol=MSFT", headers=OTHER).json["code"] == "BETA_PRIVATE"
    assert client.post("/api/scan", headers=OTHER).status_code == 403
    assert auth.membership_calls == 3
    assert client.get("/api/quote?symbol=MSFT", headers=OWNER).status_code == 200
    auth.ready = False
    assert client.get("/api/auth/config").json["registrationEnabled"] is False


@pytest.mark.parametrize(
    "override",
    [
        {"owner_id": "", "owner_email": "owner@example.test"},
        {"privacy": {**PRIVACY, "reviewed": False}},
        {"privacy": {**PRIVACY, "contact": "not-an-email"}},
        {"beta_mode": "public"},
    ],
)
def test_invited_startup_fails_closed(auth, override):
    options = dict(demo=True, auth=auth, owner_id=OWNER_ID, beta_mode="invited", privacy=PRIVACY)
    with pytest.raises(ValueError):
        create_app(**{**options, **override})


def test_invitation_errors_never_expose_raw_details(auth):
    def fail(_header):
        raise AuthError(
            503,
            "BETA_ACCESS_UNAVAILABLE",
            "Beta access could not be verified. Please try again later.",
        )

    auth.is_beta_member = fail
    client = create_app(
        demo=True, auth=auth, owner_id=OWNER_ID, beta_mode="invited", privacy=PRIVACY
    ).test_client()
    assert client.get("/api/account", headers=OTHER).status_code == 503


def test_hosted_static_security_and_demo_override(auth, tmp_path):
    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("<html>fixture app</html>")
    (dist / "assets").mkdir()
    (dist / "assets" / "app-foo.js").write_text("fixture")
    (tmp_path / ".env").write_text("SECRET=private")
    (dist / ".hidden").write_text("private")
    (dist / "escape").symlink_to(tmp_path / ".env")

    class NoStore:
        def read(self):
            raise AssertionError("Hosted must not read live cache")

    # Explicit live client, budget and store cannot override the demo.
    client = create_hosted_app(
        auth=auth,
        owner_id=OWNER_ID,
        dist=dist,
        client=NoCalls(),
        scan_store=NoStore(),
        budget=NoStore(),
    ).test_client()
    result = client.get("/")
    assert result.status_code == 200
    assert result.headers["Cache-Control"] == "no-store"
    assert "https://fixture.supabase.co" in result.headers["Content-Security-Policy"]
    assert result.headers["X-Frame-Options"] == "DENY"
    assert result.headers["Referrer-Policy"] == "no-referrer"
    policy = result.headers["Content-Security-Policy"]
    assert (
        "frame-src https://www.tradingview-widget.com/embed-widget/market-quotes/ https://www.tradingview-widget.com/embed-widget/mini-symbol-overview/;"
        in policy
    )
    assert "script-src 'self';" in policy
    assert client.get("/healthz").text == "ok"
    assert "immutable" in client.get("/assets/app-foo.js").headers["Cache-Control"]
    for path in ("/.hidden", "/server/.env", "/../.env", "/%2e%2e/.env", "/escape"):
        response = client.get(path)
        assert response.status_code == 404 and "private" not in response.text
    for method, path in MARKET_ROUTES:
        assert client.open(path, method=method).status_code == 401
    assert (
        client.get("/api/quote?symbol=NVDA", headers=OWNER).json["source"]
        == "Larxel · S&P 500 Stocks · 2024-12-20"
    )
    assert client.get("/api/scan", headers=OWNER).json["budget"] is None
    with pytest.raises(ValueError, match="Missing production build"):
        create_hosted_app(auth=auth, owner_id=OWNER_ID, dist=Path(tmp_path / "missing"))


def test_malformed_and_oversize_acceptance(auth):
    client = create_app(auth=auth, client=NoCalls()).test_client()
    response = client.post(
        "/api/account/risk-disclosure", data="{", content_type="application/json", headers=OWNER
    )
    assert response.status_code == 400 and response.json["code"] == "INVALID_REQUEST"
    response = client.post(
        "/api/account/risk-disclosure",
        data=json.dumps({"x": "a" * 3000}),
        content_type="application/json",
        headers=OWNER,
    )
    assert response.status_code == 413 and response.json["code"] == "INVALID_REQUEST"


def test_local_practice_keeps_auth_and_ignores_live_provider(auth):
    client = create_app(
        auth=auth, local_demo=True, client=NoCalls(), budget=NoCalls(), scan_store=NoCalls()
    ).test_client()
    assert client.get("/api/scan").status_code == 401
    assert client.get("/api/account", headers=OWNER).json["betaMode"] == "local"
    assert client.get("/api/quote?symbol=NVDA", headers=OWNER).json["symbol"] == "NVDA"
    scan = client.get("/api/scan", headers=OWNER).json
    assert scan["universeSize"] == 70 and scan["budget"] is None


def test_local_budget_reports_next_call(auth):
    from backend.storage import RequestBudget

    budget = RequestBudget(limit=1, now=lambda: 0)
    budget.take()

    class Limited:
        def quote(self, symbol):
            budget.take()

    client = create_app(auth=auth, client=Limited(), budget=budget).test_client()
    response = client.get("/api/quote?symbol=DEMO01", headers=OWNER)
    assert response.status_code == 429
    assert response.json["budget"]["nextAvailableAt"].startswith("1970-01-02T00:00:00")


def test_whatsapp_only_for_verified_beta_members(auth, monkeypatch):
    client = create_app(
        demo=True, auth=auth, owner_id=OWNER_ID, beta_mode="invited", privacy=PRIVACY
    ).test_client()
    setting = "BETA_WHATSAPP_NUMBER"
    monkeypatch.delenv(setting, raising=False)
    assert "whatsappNumber" not in client.get("/api/account", headers=OTHER).json
    monkeypatch.setenv(setting, "+1 (202) 555-0142")
    assert "12025550142" not in client.get("/api/auth/config").get_data(as_text=True)
    assert "whatsappNumber" not in client.get("/api/auth/config").json
    assert client.get("/api/account").status_code == 401
    result = client.get("/api/account", headers=OTHER)
    assert result.json["whatsappNumber"] == "12025550142"
    assert result.headers["Cache-Control"] == "no-store"
    monkeypatch.setenv(setting, "12025550142?text=invalid")
    assert "whatsappNumber" not in client.get("/api/account", headers=OTHER).json
    monkeypatch.setenv(setting, "+12025550142")
    auth.accounts["Bearer other"]["riskDisclosure"] = dict(MISSING)
    assert "whatsappNumber" not in client.get("/api/account", headers=OTHER).json
    auth.member = False
    denied = client.get("/api/account", headers=OTHER)
    assert denied.status_code == 403
    assert "whatsappNumber" not in denied.json


def test_public_registration_config_defaults_off_and_fails_closed(auth, monkeypatch):
    docs = {
        "policies": "2027-01-02.99",
        "agreement": "2027-01-02.99",
        "risk": RISK_DISCLOSURE_VERSION,
    }
    calls = []

    def fixture_rpc(_auth, name, _payload, token=None):
        calls.append(name)
        return docs if name == "buy_public_signup_documents" else False

    monkeypatch.delenv("BUY_PUBLIC_REGISTRATION", raising=False)
    monkeypatch.delenv("BUY_PREMIUM", raising=False)
    monkeypatch.delenv("BREVO_API_KEY", raising=False)
    monkeypatch.setattr("backend.app.rpc", fixture_rpc)
    client = create_app(
        demo=True, auth=auth, owner_id=OWNER_ID, beta_mode="invited", privacy=PRIVACY
    ).test_client()
    assert "publicRegistrationDocuments" not in client.get("/api/auth/config").json
    assert "buy_public_signup_documents" not in calls
    monkeypatch.setenv("BUY_PUBLIC_REGISTRATION", "enabled")
    assert client.get("/api/auth/config").json["publicRegistrationDocuments"] == docs

    def missing_rpc(_auth, _name, _payload, token=None):
        raise ValueError("unavailable")

    monkeypatch.setattr("backend.app.rpc", missing_rpc)
    assert "publicRegistrationDocuments" not in client.get("/api/auth/config").json
    assert client.get("/api/account", headers=OWNER).status_code == 200
