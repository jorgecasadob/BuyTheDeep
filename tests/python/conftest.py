"""Common deterministic fixtures. No FMP or Supabase network requests."""

import base64
import json
from pathlib import Path

import pytest

from backend.common import AuthError
from backend.config import RISK_DISCLOSURE_VERSION

ROOT = Path(__file__).resolve().parents[2]
NOW = 1797508800000
OWNER_ID = "01234567-89ab-cdef-0123-456789abcdef"
OTHER_ID = "12345678-89ab-cdef-0123-456789abcdef"
ACCEPTED = {"version": RISK_DISCLOSURE_VERSION, "acceptedAt": "2026-12-16T12:00:00.000Z"}
MISSING = {"version": RISK_DISCLOSURE_VERSION, "acceptedAt": None}
PUBLIC = {
    "configured": True,
    "url": "https://fixture.supabase.co",
    "publishableKey": "sb_publishable_fixture",
}
PRIVACY = {
    "controller": "Fixture Owner",
    "contact": "fixture@example.test",
    "mailProvider": "Fixture",
    "reviewed": True,
}


def token(exp=NOW / 1000 + 60):
    payload = (
        base64.urlsafe_b64encode(json.dumps({"exp": exp, "sub": "untrusted"}).encode())
        .decode()
        .rstrip("=")
    )
    return "Bearer abc." + payload + ".signature"


def account(user_id=OWNER_ID, disclosure=ACCEPTED):
    return {
        "id": user_id,
        "email": "owner@example.test" if user_id == OWNER_ID else "other@example.test",
        "firstName": "Fixture",
        "lastName": "User",
        "age": 30,
        "username": "fixture",
        "countryCode": "ES",
        "sex": None,
        "riskDisclosure": dict(disclosure),
    }


class FixtureAuth:
    public_config = PUBLIC

    def __init__(self):
        self.accounts = {"Bearer owner": account(), "Bearer other": account(OTHER_ID)}
        self.member = True
        self.ready = True
        self.membership_calls = 0

    def verify(self, header, fresh=False):
        if header not in self.accounts:
            raise AuthError(401, "AUTH_REQUIRED", "Sign in.")
        return self.accounts[header]

    def is_beta_member(self, header):
        self.membership_calls += 1
        return self.member

    def beta_signup_ready(self):
        return self.ready

    def accept_risk(self, header, user):
        self.accounts[header] = {**user, "riskDisclosure": dict(ACCEPTED)}
        return dict(ACCEPTED)


@pytest.fixture
def auth():
    return FixtureAuth()
