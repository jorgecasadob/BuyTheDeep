"""Owner actions use the signed-in caller. Only the database selects recipients."""

import os
from uuid import UUID

import httpx
from flask import g, jsonify, request


def rpc(auth, name, payload, token=None):
    response = auth.request("POST", "/rest/v1/rpc/" + name, token, json=payload)
    if response.status_code != 200:
        raise ValueError("Review unavailable")
    return response.json()


def welcome(item):
    spanish = item["lang"] == "es"
    subject = "¡Bienvenido a Buy The Deep!" if spanish else "Welcome to Buy The Deep!"
    message = (
        "¡Ya tienes acceso a la beta privada! Inicia sesión con el correo y la contraseña "
        "que usaste al registrarte.\n\nIniciar sesión"
        if spanish
        else "Your private beta access is approved! Sign in with the email and password "
        "you chose when you registered.\n\nSign in"
    )
    footer = (
        "Caroni Trading LLC\nMiami, Florida\n\n"
        + ("Síguenos" if spanish else "Follow us")
        + "\nInstagram @caroni_trading — https://www.instagram.com/caroni_trading/"
        + "\nX @CaroniTrading — https://x.com/CaroniTrading"
    )
    response = httpx.post(
        "https://api.brevo.com/v3/smtp/email",
        headers={"api-key": os.environ["BREVO_API_KEY"]},
        json={
            "sender": {"name": "Buy The Deep", "email": "caroni.financials@gmail.com"},
            "to": [{"email": item["email"]}],
            "subject": subject,
            "textContent": message + "\nhttps://buy-the-deep.onrender.com/\n\n" + footer,
        },
        timeout=10,
        follow_redirects=False,
    )
    if response.status_code != 201 or not response.json().get("messageId"):
        raise ValueError("Delivery not confirmed")


def register_reviews(app, auth, beta):
    @app.post("/api/beta/review")
    def review():
        if not (beta and beta.invited and g.beta_owner):
            return jsonify(error="Forbidden"), 403
        data = request.get_json(silent=True)
        if not isinstance(data, dict) or data.get("action") not in ("list", "approve", "retry"):
            return jsonify(error="Invalid action"), 400
        token = request.headers["Authorization"][7:]
        action = data["action"]
        if not os.getenv("BREVO_API_KEY"):
            return jsonify(error="Unavailable"), 503
        try:
            if action == "list":
                return jsonify(rpc(auth, "buy_review", {"action": "list"}, token))
            person = str(UUID(str(data.get("id"))))
            item = rpc(auth, "buy_review", {"action": action, "person": person}, token)
        except Exception:
            return jsonify(error="Refresh and check status"), 409
        # The approval transaction has committed. A failed delivery can be retried
        # without approving again. Never expose provider responses in the browser.
        try:
            welcome(item)
        except Exception:
            return jsonify(status="unconfirmed"), 202
        try:
            rpc(auth, "buy_review", {"action": "sent", "person": person}, token)
        except Exception:
            return jsonify(status="unrecorded"), 202
        return jsonify(status="sent")
