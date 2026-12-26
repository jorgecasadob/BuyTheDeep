"""Gunicorn WSGI entry point for the hosted research beta."""

from .runtime import create_wsgi_app

app = create_wsgi_app()
