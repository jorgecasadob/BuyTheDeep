"""One threaded WSGI worker keeps market cache and scanner state shared."""

import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(
    Path(__file__).resolve().parents[1] / "server" / ".env", override=False, interpolate=False
)

port = int(os.getenv("PORT", "3001"))
if not 1 <= port <= 65535:
    raise ValueError("PORT must be a valid TCP port.")
host = (
    "0.0.0.0"
    if os.getenv("RENDER") == "true" or os.getenv("NODE_ENV") == "production"
    else "127.0.0.1"
)
bind = f"{host}:{port}"
workers = 1
worker_class = "gthread"
threads = 8
timeout = 150
graceful_timeout = 30
# Access logs disabled: no request URLs or potentially sensitive query strings.
accesslog = None
# The application needs no Gunicorn administrative socket.
control_socket_disable = True
