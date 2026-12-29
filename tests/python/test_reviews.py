"""Private queue and delivery boundary. No messages leave the fixture."""

import httpx
import pytest
from conftest import OTHER_ID, OWNER_ID, PRIVACY

from backend.app import create_app

PATH = "/api/beta/review"
OWNER = {"Authorization": "Bearer owner"}
GUEST = {"Authorization": "Bearer other"}


@pytest.fixture
def client(auth, monkeypatch):
    monkeypatch.setenv("BREVO_API_KEY", "fake-test-key")
    return create_app(
        demo=True, auth=auth, owner_id=OWNER_ID, beta_mode="invited", privacy=PRIVACY
    ).test_client()


def test_owner_only(auth, client, monkeypatch):
    assert client.post(PATH, json={}).status_code == 401
    assert client.post(PATH, headers=GUEST, json={"action": "list"}).status_code == 403
    assert client.get("/api/account", headers=OWNER).json["reviewer"]
    assert "reviewer" not in client.get("/api/account", headers=GUEST).json
    monkeypatch.delenv("BREVO_API_KEY")
    assert client.post(PATH, headers=OWNER, json={"action": "list"}).status_code == 503


def test_pending(auth, client, monkeypatch):
    auth.member = False

    def call(method, path, token=None, json=None):
        assert path in ("/rest/v1/rpc/buy_review_open", "/rest/v1/rpc/buy_review_pending")
        return httpx.Response(200, json=True)

    monkeypatch.setattr(auth, "request", call, raising=False)
    assert client.get("/api/auth/config").json["applications"]
    assert client.get("/api/account", headers=GUEST).json["code"] == "PENDING"
    assert client.get("/api/scan", headers=GUEST).status_code == 403


@pytest.mark.parametrize("language,status", [("en", 201), ("es", 201), ("es", 401)])
def test_send(auth, client, monkeypatch, language, status):
    actions = []

    def call(method, path, token, json):
        assert token == "owner" and path == "/rest/v1/rpc/buy_review"
        actions.append(json["action"])
        return httpx.Response(200, json={"email": "guest@example.test", "lang": language})

    def send(url, headers, json, **options):
        assert url == "https://api.brevo.com/v3/smtp/email"
        assert json["to"] == [{"email": "guest@example.test"}]
        assert ("Iniciar sesión" if language == "es" else "Sign in") in json["textContent"]
        assert "https://buythedeep.app/" in json["textContent"].splitlines()
        footer = json["textContent"].split("Caroni Trading LLC\nMiami, Florida\n\n")[1]
        assert footer.splitlines() == [
            "Síguenos" if language == "es" else "Follow us",
            "Instagram @caroni_trading — https://www.instagram.com/caroni_trading/",
            "X @CaroniTrading — https://x.com/CaroniTrading",
        ]
        assert headers["api-key"] == "fake-test-key"
        return httpx.Response(status, json={"messageId": "test"})

    monkeypatch.setattr(auth, "request", call, raising=False)
    monkeypatch.setattr(httpx, "post", send)
    res = client.post(
        PATH,
        headers=OWNER,
        json={"action": "approve", "id": OTHER_ID, "email": "wrong@example.test"},
    )
    assert res.json["status"] == ("sent" if status == 201 else "unconfirmed")
    assert actions == (["approve", "sent"] if status == 201 else ["approve"])
