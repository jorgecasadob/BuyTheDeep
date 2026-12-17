"""Mock Supabase's actual HTTP boundary; verify caller token, filters and cache."""

import json

import httpx
import pytest
from conftest import NOW, OWNER_ID, PUBLIC, token

from backend.auth import SupabaseAuth, read_auth_config
from backend.common import AuthError
from backend.config import RISK_DISCLOSURE_VERSION


class SupabaseFixture:
    def __init__(self):
        self.calls = []
        self.user = {
            "id": OWNER_ID,
            "email": "owner@example.test",
            "email_confirmed_at": "2026-01-01",
        }
        self.profile = {
            "id": OWNER_ID,
            "first_name": "Fixture",
            "last_name": "User",
            "username": "fixture",
            "age": 30,
            "country_code": "ES",
            "sex": "male",
        }
        self.risk = {"version": RISK_DISCLOSURE_VERSION, "accepted_at": "2026-12-16T12:00:00.000Z"}
        self.user_status = 200
        self.risk_status = 200
        self.member = True
        self.ready = True
        self.insert_persists = True

    def response(self, request):
        self.calls.append(request)
        assert request.url.host == "fixture.supabase.co"
        assert request.headers["apikey"] == PUBLIC["publishableKey"]
        path = request.url.path
        if path == "/rest/v1/rpc/buy_beta_signup_ready":
            assert "authorization" not in request.headers
            return httpx.Response(200, json=self.ready)
        assert request.headers["authorization"].startswith("Bearer ")
        if path == "/auth/v1/user":
            return httpx.Response(self.user_status, json=self.user)
        if path == "/rest/v1/profiles":
            assert request.url.params["id"] == "eq." + OWNER_ID
            return httpx.Response(200, json=[] if self.profile is None else [self.profile])
        if path == "/rest/v1/risk_disclaimer_acceptances":
            if request.method == "POST":
                assert json.loads(request.content) == {"version": RISK_DISCLOSURE_VERSION}
                if self.insert_persists:
                    self.risk = {
                        "version": RISK_DISCLOSURE_VERSION,
                        "accepted_at": "2026-12-17T12:00:00.000Z",
                    }
                return httpx.Response(201)
            assert request.url.params["user_id"] == "eq." + OWNER_ID
            assert request.url.params["version"] == "eq." + RISK_DISCLOSURE_VERSION
            return httpx.Response(self.risk_status, json=[] if self.risk is None else [self.risk])
        if path == "/rest/v1/rpc/buy_beta_has_access":
            assert json.loads(request.content) == {}
            return httpx.Response(200, json=self.member)
        raise AssertionError("Unexpected endpoint")

    def auth(self, now=lambda: NOW):
        return SupabaseAuth(
            PUBLIC["url"],
            PUBLIC["publishableKey"],
            http=httpx.Client(transport=httpx.MockTransport(self.response)),
            now=now,
        )


@pytest.mark.parametrize(
    "url,key",
    [
        ("http://fixture.supabase.co", "sb_publishable_x"),
        ("https://fixture.supabase.co.evil.example", "sb_publishable_x"),
        ("https://user@fixture.supabase.co", "sb_publishable_x"),
        ("https://fixture.supabase.co/path", "sb_publishable_x"),
        ("https://fixture.supabase.co", "sb_secret_x"),
        ("https://fixture.supabase.co", "legacy-jwt"),
    ],
)
def test_unsafe_config_rejected(url, key):
    assert read_auth_config(url, key) is None


def test_verified_identity_cache_expiry_and_fresh_reads():
    fixture = SupabaseFixture()
    clock = [NOW]
    auth = fixture.auth(lambda: clock[0])
    header = token(NOW / 1000 + 1)
    account = auth.verify(header)
    assert account["id"] == OWNER_ID  # not the JWT's untrusted sub
    assert account["countryCode"] == "ES" and account["sex"] == "male"
    assert len(fixture.calls) == 3
    assert auth.verify(header) == account
    assert len(fixture.calls) == 3
    auth.verify(header, fresh=True)
    assert len(fixture.calls) == 6
    clock[0] += 1001
    with pytest.raises(AuthError, match="invalid or expired"):
        auth.verify(header)
    assert len(fixture.calls) == 9


@pytest.mark.parametrize(
    "change,code",
    [
        ({"user_status": 401}, "AUTH_INVALID"),
        ({"user_status": 429}, "AUTH_UNAVAILABLE"),
        ({"user_status": 500}, "AUTH_UNAVAILABLE"),
        ({"profile": None}, "PROFILE_REQUIRED"),
        ({"profile": {"id": "someone-else", "age": 30}}, "PROFILE_REQUIRED"),
        ({"profile": {"id": OWNER_ID, "age": 17}}, "PROFILE_REQUIRED"),
        ({"risk_status": 404}, "RISK_DISCLOSURE_UNAVAILABLE"),
        (
            {"risk": {"version": RISK_DISCLOSURE_VERSION, "accepted_at": "invalid"}},
            "RISK_DISCLOSURE_UNAVAILABLE",
        ),
        ({"user": {"id": OWNER_ID, "email": "fixture@example.test"}}, "AUTH_INVALID"),
    ],
)
def test_rejects_bad_auth_and_missing_schema(change, code):
    fixture = SupabaseFixture()
    for key, value in change.items():
        setattr(fixture, key, value)
    with pytest.raises(AuthError) as error:
        fixture.auth().verify(token())
    assert error.value.code == code


def test_legacy_profile_and_no_unacknowledged_cache():
    fixture = SupabaseFixture()
    fixture.profile["country_code"] = None
    fixture.profile["sex"] = None
    fixture.risk = None
    auth = fixture.auth()
    first = auth.verify(token())
    assert first["countryCode"] is None and first["riskDisclosure"]["acceptedAt"] is None
    result = auth.accept_risk(token(), first)
    assert result["acceptedAt"] == "2026-12-17T12:00:00.000Z"
    assert auth.verify(token())["riskDisclosure"] == result
    assert auth.accept_risk(token(), first) == result
    writes = [r for r in fixture.calls if r.method == "POST"]
    assert len(writes) == 1


def test_missing_risk_insert_fails_closed():
    fixture = SupabaseFixture()
    fixture.risk = None
    fixture.insert_persists = False
    auth = fixture.auth()
    account = auth.verify(token())
    with pytest.raises(AuthError) as error:
        auth.accept_risk(token(), account)
    assert error.value.code == "RISK_ACCEPTANCE_FAILED"
    assert auth.verify(token())["riskDisclosure"]["acceptedAt"] is None


def test_beta_rpc_check_uses_only_verified_caller_token():
    fixture = SupabaseFixture()
    auth = fixture.auth()
    assert auth.beta_signup_ready() is True
    assert auth.is_beta_member(token()) is True
    fixture.member = False
    assert auth.is_beta_member(token()) is False
    fixture.member = {"unexpected": True}
    with pytest.raises(AuthError) as error:
        auth.is_beta_member(token())
    assert error.value.code == "BETA_ACCESS_UNAVAILABLE"


def test_invalid_token_and_config_before_network():
    fixture = SupabaseFixture()
    with pytest.raises(AuthError) as error:
        fixture.auth().verify("Bearer bogus")
    assert error.value.code == "AUTH_REQUIRED"
    auth = SupabaseAuth("", "", http=httpx.Client(transport=httpx.MockTransport(fixture.response)))
    with pytest.raises(AuthError) as error:
        auth.verify(token())
    assert error.value.code == "AUTH_NOT_CONFIGURED"
    assert not fixture.calls
