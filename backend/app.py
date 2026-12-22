"""Flask API and hosted frontend.

Route contracts match the Express reference. Middleware checks identity, private
beta membership and risk acknowledgement before the provider is ever called.
"""

import os
from pathlib import Path

from flask import Flask, abort, g, jsonify, request, send_from_directory
from werkzeug.exceptions import HTTPException, RequestEntityTooLarge

from .archive import SOURCE, STOCKS, ArchiveClient
from .auth import SupabaseAuth, accepted, valid_acceptance
from .beta import hosted_beta_config, privacy_from_env
from .billing import WEBHOOK_PATH, BillingSandbox, register_billing
from .common import ApiError, AuthError
from .fmp import FmpClient
from .news import Bulletin
from .research import ResearchService
from .reviews import register_reviews, rpc
from .scanner import MarketScanner

ROOT = Path(__file__).resolve().parents[1]
RISK_REQUIRED = "Accept the current investment risk disclaimer before using market research."


def create_app(
    *,
    client=None,
    scan_store=None,
    budget=None,
    auth=None,
    demo=False,
    local_demo=False,
    owner_email="",
    owner_id="",
    beta_mode="owner",
    privacy=None,
    dist=None,
    billing=None,
):
    # Wire providers and services once per application, sharing their in-memory caches.
    auth = auth if auth is not None else SupabaseAuth()
    beta = None
    if demo:
        # Hosted mode always overrides any supplied live client and persistence.
        beta = hosted_beta_config(auth, owner_email, owner_id, beta_mode, privacy)
    if demo or local_demo:
        client, scan_store, budget = ArchiveClient(), None, None
    elif client is None:
        client = FmpClient(
            os.getenv("FMP_API_KEY", ""), take_request=budget.take if budget else lambda: None
        )
    research = ResearchService(client)
    scanner = MarketScanner(
        client,
        research,
        store=scan_store,
        budget=budget,
        **({"universe": STOCKS} if demo or local_demo else {}),
    )

    app = Flask(__name__, static_folder=None)
    app.json.sort_keys = False
    app.config["MAX_CONTENT_LENGTH"] = 2048
    app.extensions["scanner"] = scanner
    # Billing is deliberately local-demo-only, including when a hosted env is misconfigured.
    billing = (
        (billing or BillingSandbox.from_env(ROOT / "server" / ".billing-sandbox.local"))
        if local_demo and not demo
        else None
    )
    if billing:
        register_billing(app, billing)

    def api_request():
        return request.path == "/api" or request.path.startswith("/api/")

    def error_response(status, code, message):
        return jsonify(code=code, message=message), status

    # Shared HTTP security policy: protected API responses must not be cached.
    @app.after_request
    def headers(response):
        if api_request():
            response.headers["Cache-Control"] = "no-store"
        if dist is not None:
            response.headers.update(
                {
                    "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' "
                    + auth.public_config["url"]
                    + "; img-src 'self' data:; font-src 'self'; frame-src https://www.tradingview-widget.com/embed-widget/market-quotes/ https://www.tradingview-widget.com/embed-widget/mini-symbol-overview/; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
                    "Referrer-Policy": "no-referrer",
                    "X-Content-Type-Options": "nosniff",
                    "X-Frame-Options": "DENY",
                    "X-Robots-Tag": "noindex, nofollow",
                }
            )
        return response

    # Every protected route passes identity, beta membership and risk checks first.
    @app.before_request
    def authorise():
        if billing and request.path == WEBHOOK_PATH and request.method == "POST":
            # Only the signed Stripe webhook bypasses Supabase; allow its larger payload.
            request.max_content_length = 256 * 1024
            return None
        if not api_request() or (
            request.path == "/api/auth/config" and request.method in ("GET", "HEAD")
        ):
            return None
        try:
            header = request.headers.get("Authorization")
            g.account = auth.verify(header, fresh=request.path == "/api/account")
            if demo:
                g.beta_owner = beta.is_owner(g.account)
                if not g.beta_owner and (
                    not beta.invited or auth.is_beta_member(header) is not True
                ):
                    if (
                        beta.invited
                        and request.path == "/api/account"
                        and os.getenv("BREVO_API_KEY")
                    ):
                        if rpc(auth, "buy_review_pending", {}, header[7:]) is True:
                            return error_response(
                                403,
                                "PENDING",
                                "Your email is verified. We will email you when your beta access is approved.",
                            )
                    raise AuthError(
                        403,
                        "BETA_PRIVATE",
                        "An active private beta invitation is required for this account."
                        if beta.invited
                        else "This hosted preview is restricted to the project owner.",
                    )
        except AuthError as error:
            return error_response(error.status, error.code, str(error))
        except Exception:
            return error_response(
                503, "AUTH_UNAVAILABLE", "Authentication service is temporarily unavailable."
            )
        # Account retrieval and acceptance remain accessible before acknowledgement.
        if (request.path, request.method) in (
            ("/api/account", "GET"),
            ("/api/account", "HEAD"),
            ("/api/account/risk-disclosure", "POST"),
        ):
            return None
        if not accepted(g.account.get("riskDisclosure")):
            return error_response(403, "RISK_ACCEPTANCE_REQUIRED", RISK_REQUIRED)
        return None

    # Translate internal exceptions into stable, safe public API responses.
    @app.errorhandler(ApiError)
    def safe_error(error):
        if error.code == "LOCAL_BUDGET" and budget is not None:
            return jsonify(
                code=error.code, message=str(error), budget=budget.status()
            ), error.status
        return error_response(error.status, error.code, str(error))

    @app.errorhandler(HTTPException)
    def http_error(error):
        if api_request():
            if error.code == 413:
                return error_response(413, "INVALID_REQUEST", "Invalid request.")
            if error.code in (404, 405):
                return error_response(404, "NOT_FOUND", "Unknown API route.")
            return error_response(400, "INVALID_REQUEST", "Invalid request.")
        return error

    @app.errorhandler(Exception)
    def unexpected(_error):
        # Never return or log provider credentials, auth tokens or upstream data.
        if api_request():
            message = (
                "Unexpected company analysis error."
                if request.path == "/api/analyse"
                else "Unexpected server error."
            )
            return error_response(500, "INTERNAL_ERROR", message)
        return "Unexpected server error.", 500

    # Account bootstrap and disclosure endpoints are available before risk acceptance.
    register_reviews(app, auth, beta)

    @app.get("/api/auth/config")
    def auth_config():
        if not demo:
            return jsonify(auth.public_config)
        ready = False
        if beta.invited:
            try:
                ready = auth.beta_signup_ready() is True
            except Exception:
                pass
        result = {
            **auth.public_config,
            "registrationEnabled": ready,
            "betaMode": "invited" if beta.invited else "owner",
        }
        if beta.invited:
            result["privacy"] = beta.privacy
            if ready and os.getenv("BREVO_API_KEY"):
                try:
                    result["applications"] = rpc(auth, "buy_review_open", {}) is True
                except Exception:
                    result["registrationEnabled"] = False
        return jsonify(result)

    def account_response(account):
        if local_demo and not demo:
            return {
                **account,
                "dataMode": "demo",
                "betaMode": "local",
                **({"billingSandbox": True} if billing else {}),
            }
        if not demo:
            return account
        return {
            **account,
            "dataMode": "demo",
            "betaMode": "invited" if beta.invited else "owner",
            **(
                {"reviewer": True}
                if g.beta_owner and beta.invited and os.getenv("BREVO_API_KEY")
                else {}
            ),
            "emailChangeEnabled": bool(beta.owner_id) or not g.beta_owner,
        }

    @app.get("/api/account")
    def account():
        return jsonify(account_response(g.account))

    @app.post("/api/account/risk-disclosure")
    def acknowledge():
        if request.content_length is not None and request.content_length > 2048:
            raise RequestEntityTooLarge()
        payload = request.get_json(silent=False) if request.is_json else None
        if not valid_acceptance(payload, g.account["id"]):
            return error_response(
                400,
                "RISK_ACCEPTANCE_REQUIRED",
                "Review and explicitly accept the current risk disclaimer for your signed-in account.",
            )
        try:
            disclosure = auth.accept_risk(request.headers.get("Authorization"), g.account)
            if not accepted(disclosure):
                raise ValueError("Missing acknowledgement")
            return jsonify(account_response({**g.account, "riskDisclosure": disclosure}))
        except AuthError as error:
            return error_response(error.status, error.code, str(error))
        except Exception:
            return error_response(
                503,
                "RISK_ACCEPTANCE_FAILED",
                "Unable to save your acknowledgement. Please try again.",
            )

    # Market research routes delegate to the scanner, quote and analysis services.
    bulletin = Bulletin()

    @app.get("/api/news")
    def news():
        rows, retry = bulletin.read()
        response = jsonify(rows)
        response.headers["X-News-Poll-Seconds"] = str(retry)
        return response

    @app.get("/api/status")
    def status():
        return jsonify(
            provider=SOURCE if demo or local_demo else "Financial Modeling Prep",
            configured=client.configured,
        )

    @app.get("/api/scan")
    def scan_status():
        return jsonify(scanner.snapshot())

    @app.post("/api/scan")
    def start_scan():
        return jsonify(scanner.start())

    def symbol():
        # Reject ambiguous/repeated query arguments rather than silently accepting one.
        values = request.args.getlist("symbol")
        return values[0] if len(values) == 1 else None

    @app.get("/api/quote")
    def quote():
        return jsonify(client.quote(symbol()))

    @app.get("/api/analyse")
    def analyse():
        return jsonify(research.analyse(symbol()))

    @app.get("/api/history")
    def history():
        return jsonify(client.price_history(symbol()))

    if dist is not None:
        if not demo:
            raise ValueError("Hosted frontend must use the historical data provider.")
        directory = Path(dist).resolve()
        if not (directory / "index.html").is_file():
            raise ValueError("Missing production build. Run npm run build first.")

        @app.get("/healthz")
        def health():
            return "ok", 200, {"Content-Type": "text/plain; charset=utf-8"}

        @app.get("/")
        def index():
            response = send_from_directory(directory, "index.html", max_age=0)
            response.headers["Cache-Control"] = "no-store"
            return response

        @app.get("/<path:asset>")
        def assets(asset):
            # Reject dotfiles, traversal and anything outside the compiled output.
            if api_request():
                abort(404)

            parts = Path(asset).parts
            target = (directory / asset).resolve()
            if (
                any(part.startswith(".") for part in parts)
                or not target.is_relative_to(directory)
                or not target.is_file()
            ):
                abort(404)
            response = send_from_directory(
                directory, asset, max_age=31536000 if asset.startswith("assets/") else 0
            )
            if asset.startswith("assets/"):
                response.cache_control.immutable = True
            return response

    return app


def create_hosted_app(**options):
    """Build the hosted historical application from its environment configuration."""
    configuration = {
        "owner_email": os.getenv("BETA_OWNER_EMAIL", ""),
        "owner_id": os.getenv("BETA_OWNER_ID", ""),
        "beta_mode": os.getenv("BETA_ACCESS_MODE", "owner"),
        "privacy": privacy_from_env(),
        "dist": ROOT / "dist",
    }
    configuration.update(options)
    configuration["demo"] = True
    return create_app(**configuration)
