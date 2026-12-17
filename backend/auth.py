"""Verify caller identity through Supabase Auth and user-scoped PostgREST.

Every database call uses the caller's verified bearer token, not a service-role
key. The API never interprets an unverified JWT as identity.
"""

import base64
import hashlib
import json
import os
import re
from urllib.parse import urlsplit

import httpx

from .cache import SingleFlightCache
from .common import AuthError, now_ms, number, parse_time
from .config import COUNTRY_CODES, RISK_DISCLOSURE_VERSION, SEX_OPTIONS

BEARER = re.compile(r"Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+")


def read_auth_config(url="", key=""):
    try:
        parsed = urlsplit(url.strip())
        if (
            parsed.scheme != "https"
            or not re.fullmatch(r"[a-z0-9]+\.supabase\.co", parsed.hostname or "")
            or parsed.netloc.lower() != parsed.hostname
            or parsed.path not in ("", "/")
            or parsed.query
            or parsed.fragment
            or "?" in url
            or "#" in url
            or not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", key.strip())
        ):
            return None
        return {"url": "https://" + parsed.hostname, "key": key.strip()}
    except (ValueError, AttributeError):
        return None


def accepted(record):
    return (
        isinstance(record, dict)
        and record.get("version") == RISK_DISCLOSURE_VERSION
        and parse_time(record.get("acceptedAt")) is not None
    )


def valid_acceptance(payload, account_id):
    return (
        isinstance(payload, dict)
        and payload.get("accepted") is True
        and payload.get("version") == RISK_DISCLOSURE_VERSION
        and isinstance(account_id, str)
        and bool(account_id)
        and payload.get("accountId") == account_id
    )


def credentials_error():
    return AuthError(
        401, "AUTH_INVALID", "Your session is invalid or expired. Please sign in again."
    )


def unavailable():
    return AuthError(503, "AUTH_UNAVAILABLE", "Authentication service is temporarily unavailable.")


class SupabaseAuth:
    """Verify identity, load the caller’s private profile and enforce acknowledgement."""

    def __init__(
        self, url=None, key=None, *, http=None, now=now_ms, cache_ms=30_000, max_entries=300
    ):
        self.config = read_auth_config(
            os.getenv("SUPABASE_URL", "") if url is None else url,
            os.getenv("SUPABASE_PUBLISHABLE_KEY", "") if key is None else key,
        )
        self.public_config = (
            {"configured": False}
            if self.config is None
            else {
                "configured": True,
                "url": self.config["url"],
                "publishableKey": self.config["key"],
            }
        )
        self.http = (
            http
            if http is not None
            else httpx.Client(timeout=12, follow_redirects=False, trust_env=False)
        )
        self.now, self.cache_ms = now, cache_ms
        self.cache = SingleFlightCache(now, max_entries)

    def request(self, method, path, token=None, **options):
        # Fixed, validated project origin. Never forward a token on redirects.
        headers = {"apikey": self.config["key"]}
        if token:
            headers["Authorization"] = "Bearer " + token
        return self.http.request(
            method,
            self.config["url"] + path,
            headers=headers,
            timeout=12,
            follow_redirects=False,
            **options,
        )

    def single(self, table, columns, filters, token):
        response = self.request(
            "GET",
            "/rest/v1/" + table,
            token,
            params={"select": columns, **{k: "eq." + str(v) for k, v in filters.items()}},
        )
        response.raise_for_status()
        rows = response.json()
        if not isinstance(rows, list) or len(rows) > 1 or (rows and not isinstance(rows[0], dict)):
            raise ValueError("Invalid database response")
        return rows[0] if rows else None

    def read_risk(self, token, user_id):
        try:
            row = self.single(
                "risk_disclaimer_acceptances",
                "version,accepted_at",
                {"user_id": user_id, "version": RISK_DISCLOSURE_VERSION},
                token,
            )
            disclosure = {
                "version": RISK_DISCLOSURE_VERSION,
                "acceptedAt": row.get("accepted_at") if row else None,
            }
            if row is not None and (
                row.get("version") != RISK_DISCLOSURE_VERSION or not accepted(disclosure)
            ):
                raise ValueError("Invalid acknowledgement")
            return disclosure
        except Exception:
            raise AuthError(
                503,
                "RISK_DISCLOSURE_UNAVAILABLE",
                "Investment risk acknowledgement is unavailable. Ask the project owner to apply the database migration.",
            ) from None

    def load(self, token):
        # The Auth service, not the local JWT payload, verifies identity.
        try:
            response = self.request("GET", "/auth/v1/user", token)
        except Exception:
            raise unavailable() from None
        if response.status_code >= 500 or response.status_code == 429:
            raise unavailable()
        if not response.is_success:
            raise credentials_error()
        try:
            user = response.json()
            if not isinstance(user, dict):
                raise ValueError()
        except ValueError:
            raise unavailable() from None
        user_id = user.get("id")
        if (
            not isinstance(user_id, str)
            or not user_id
            or not user.get("email")
            or not user.get("email_confirmed_at")
        ):
            raise credentials_error()
        try:
            profile = self.single(
                "profiles",
                "id,first_name,last_name,age,username,country_code,sex",
                {"id": user_id},
                token,
            )
        except Exception:
            raise AuthError(
                503,
                "PROFILE_UNAVAILABLE",
                "Account profile is unavailable. Check the database setup.",
            ) from None
        if (
            not profile
            or profile.get("id") != user_id
            or type(profile.get("age")) is not int
            or not 18 <= profile["age"] <= 120
        ):
            raise AuthError(403, "PROFILE_REQUIRED", "A completed adult beta profile is required.")
        country = profile.get("country_code")
        return {
            "id": user_id,
            "email": user["email"],
            "firstName": profile.get("first_name"),
            "lastName": profile.get("last_name"),
            "age": profile["age"],
            "username": profile.get("username"),
            "countryCode": country
            if isinstance(country, str) and country in COUNTRY_CODES
            else None,
            "sex": profile.get("sex") if profile.get("sex") in SEX_OPTIONS else None,
            "riskDisclosure": self.read_risk(token, user_id),
        }

    def verify(self, header, fresh=False):
        """Validate a bearer session; cache only verified identity up to its expiry."""
        if not self.config:
            raise AuthError(
                503, "AUTH_NOT_CONFIGURED", "Configure Supabase on the BUY THE DEEP server."
            )
        if not isinstance(header, str) or len(header) > 10_000 or not BEARER.fullmatch(header):
            raise AuthError(401, "AUTH_REQUIRED", "Sign in to access BUY THE DEEP.")
        token = header[7:]
        digest = hashlib.sha256(token.encode()).hexdigest()
        expiry = 0

        def load():
            nonlocal expiry
            account = self.load(token)
            # Read exp only after remote verification. Never extend signed expiry.
            try:
                part = token.split(".")[1]
                seconds = json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))["exp"]
                expiry = seconds * 1000 if number(seconds) is not None else 0
            except (ValueError, KeyError, TypeError):
                expiry = 0
            if expiry <= self.now():
                raise credentials_error()
            return account

        account, _ = self.cache.get(
            digest,
            load,
            self.cache_ms,
            fresh=fresh,
            expiry=lambda account: (
                min(self.now() + self.cache_ms, expiry)
                if accepted(account["riskDisclosure"])
                else 0
            ),
        )
        return account

    def beta_signup_ready(self):
        """Expose registration only when the invitation RPC is available."""
        if not self.config:
            return False
        try:
            result = self.request("POST", "/rest/v1/rpc/buy_beta_signup_ready", json={})
            return result.is_success and result.json() is True
        except Exception:
            return False

    def is_beta_member(self, header):
        # RPC decides membership using auth.uid(), never a user-provided email or ID.
        try:
            result = self.request("POST", "/rest/v1/rpc/buy_beta_has_access", header[7:], json={})
            result.raise_for_status()
            value = result.json()
            if type(value) is not bool:
                raise ValueError()
            return value
        except Exception:
            raise AuthError(
                503,
                "BETA_ACCESS_UNAVAILABLE",
                "Beta access could not be verified. Please try again later.",
            ) from None

    def accept_risk(self, header, account):
        """Insert the current acknowledgement once and verify it was persisted."""
        token = header[7:]
        existing = self.read_risk(token, account["id"])
        if accepted(existing):
            return existing
        try:
            response = self.request(
                "POST",
                "/rest/v1/risk_disclaimer_acceptances",
                token,
                json={"version": RISK_DISCLOSURE_VERSION},
            )
            # A concurrent acknowledgement may already have inserted the immutable row.
            if not response.is_success and response.json().get("code") != "23505":
                raise ValueError()
        except Exception:
            raise AuthError(
                503,
                "RISK_ACCEPTANCE_FAILED",
                "Unable to save your acknowledgement. Please try again.",
            ) from None
        disclosure = self.read_risk(token, account["id"])
        if not accepted(disclosure):
            raise AuthError(
                503,
                "RISK_ACCEPTANCE_FAILED",
                "Unable to verify your acknowledgement. Please try again.",
            )
        return disclosure
