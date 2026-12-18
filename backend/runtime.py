"""Process entry points for local Vite development and hosted WSGI.

Reuse server/.env and the existing local budget files. Production is always
fictional and uses exactly one worker process to share scanner/cache state.
"""

import os

from dotenv import load_dotenv

from .app import ROOT, create_app, create_hosted_app
from .fmp import FmpClient
from .storage import JsonStore, RequestBudget


def load_environment():
    # Environment variables supplied by Render take precedence over local files.
    load_dotenv(ROOT / "server" / ".env", override=False, interpolate=False)


def hosted():
    return os.getenv("RENDER") == "true" or os.getenv("NODE_ENV") == "production"


def create_runtime_app():
    load_environment()
    if hosted():
        return create_hosted_app()
    # Local rehearsal keeps Supabase auth but never opens the live API ledger.
    if os.getenv("BUY_LOCAL_DEMO") == "1":
        return create_app(local_demo=True)
    budget = RequestBudget(store=JsonStore(ROOT / "server" / ".request-budget.local"))
    client = FmpClient(os.getenv("FMP_API_KEY", ""), take_request=budget.take)
    return create_app(
        client=client, budget=budget, scan_store=JsonStore(ROOT / "server" / ".market-scan.local")
    )


def create_wsgi_app():
    load_environment()
    return create_hosted_app()


def main():
    load_environment()
    port = int(os.getenv("PORT", "3001"))
    if not 1 <= port <= 65535:
        raise ValueError("PORT must be a valid TCP port.")
    hosted_mode = hosted()
    app = create_runtime_app()
    app.run(
        host="0.0.0.0" if hosted_mode else "127.0.0.1",
        port=port,
        threaded=True,
        debug=False,
        use_reloader=False,
    )


if __name__ == "__main__":
    main()
