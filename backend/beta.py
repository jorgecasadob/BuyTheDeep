"""Hosted access policy. Invitations and privacy review remain mandatory."""

import os
import re
from dataclasses import dataclass

EMAIL = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+")
CONTACT = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")


def privacy_from_env():
    return {
        "controller": os.getenv("BETA_PRIVACY_CONTROLLER", ""),
        "contact": os.getenv("BETA_PRIVACY_EMAIL", ""),
        "mailProvider": os.getenv("BETA_MAIL_PROVIDER", ""),
        "reviewed": os.getenv("BETA_PRIVACY_REVIEWED") == "true",
    }


def normalize_privacy(input):
    if not isinstance(input, dict) or input.get("reviewed") is not True:
        return None
    controller, contact, provider = (
        str(input.get(k) or "").strip() for k in ("controller", "contact", "mailProvider")
    )
    if (
        not controller
        or len(controller) > 150
        or not provider
        or len(provider) > 100
        or not CONTACT.fullmatch(contact)
        or len(contact) > 254
    ):
        return None
    return {"controller": controller, "contact": contact, "mailProvider": provider}


@dataclass(frozen=True)
class BetaPolicy:
    """Immutable hosted access settings; stable owner identity takes precedence."""

    owner_email: str
    owner_id: str
    invited: bool
    privacy: dict | None

    def is_owner(self, account):
        return (
            account["id"].lower() == self.owner_id
            if self.owner_id
            else account["email"].lower() == self.owner_email
        )


def hosted_beta_config(auth, owner_email="", owner_id="", beta_mode="owner", privacy=None):
    """Fail closed if invited access lacks verified configuration and membership checks."""
    owner_email, owner_id = owner_email.strip().lower(), owner_id.strip().lower()
    if beta_mode not in ("owner", "invited"):
        raise ValueError("BETA_ACCESS_MODE must be owner or invited.")
    valid_owner = UUID.fullmatch(owner_id) if owner_id else EMAIL.fullmatch(owner_email)
    if not valid_owner or auth.public_config.get("configured") is not True:
        raise ValueError(
            "Hosted demo requires Supabase configuration and a valid BETA_OWNER_ID or BETA_OWNER_EMAIL."
        )
    invited = beta_mode == "invited"
    notice = normalize_privacy(privacy) if invited else None
    if invited and (
        not UUID.fullmatch(owner_id)
        or not notice
        or not callable(getattr(auth, "is_beta_member", None))
        or not callable(getattr(auth, "beta_signup_ready", None))
    ):
        raise ValueError(
            "Invited beta requires a stable BETA_OWNER_ID, reviewed privacy/contact configuration and database invitation checks."
        )
    return BetaPolicy(owner_email, owner_id, invited, notice)
