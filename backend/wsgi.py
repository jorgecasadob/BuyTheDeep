"""Gunicorn WSGI entry point for the hosted fictional-data preview."""

from .runtime import create_wsgi_app

app = create_wsgi_app()
