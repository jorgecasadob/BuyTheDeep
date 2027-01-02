"""STAGING QA ONLY. Never merge this entry point or its test fixtures into main."""
import os

from .runtime import load_environment
from .app import create_hosted_app

load_environment()
if (
    os.getenv("BUY_STAGING_QA") != "1"
    or os.getenv("SUPABASE_URL") != "https://mglfeotpsurixmeabcfb.supabase.co"
    or os.getenv("BUY_PREMIUM") == "live"
    or any(os.getenv(k) for k in ("FMP_API_KEY", "BREVO_API_KEY", "STRIPE_SECRET_KEY"))
):
    raise RuntimeError("The staging-only build requires the isolated test database and no live integrations.")

# A non-user UUID prevents an owner bypass. The notice below is explicitly a
# non-binding QA fixture, not approval of the operator's production legal copy.
app = create_hosted_app(
    owner_email="",
    owner_id="00000000-0000-4000-8000-000000000001",
    beta_mode="invited",
    privacy={
        "controller": "STAGING QA ONLY — non-binding test fixture",
        "contact": "caroni.financials@gmail.com",
        "mailProvider": "Supabase staging email",
        "reviewed": True,  # satisfies the existing technical config gate in staging only
    },
)
