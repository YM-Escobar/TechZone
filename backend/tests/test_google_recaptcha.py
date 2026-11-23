"""Inicio de sesión con Google (ID token simulado) y verificación reCAPTCHA (verificador simulado)."""
import httpx
import pytest

from app.core.config import settings
from app.Services import google_auth, recaptcha
from tests.conftest import PASSWORD, auth_headers


@pytest.fixture
def google_token(monkeypatch):
    """Simula verify_oauth2_token: el «credential» es una clave de este diccionario."""
    accounts: dict[str, dict] = {}

    def fake_verify(credential: str) -> dict:
        if credential not in accounts:
            raise ValueError("Token inválido")
        return accounts[credential]

    monkeypatch.setattr(google_auth, "verify_google_credential", fake_verify)

    def _make(email: str, sub: str, verified: bool = True, name: str | None = "Ana Pérez") -> str:
        credential = f"credencial-{sub}"
        accounts[credential] = {"sub": sub, "email": email, "email_verified": verified, "name": name}
        return credential
    return _make


def _me(client, tokens: dict) -> dict:
    return client.get("/api/users/me", headers={"Authorization": f"Bearer {tokens['access_token']}"}).json()


def test_new_google_account_requires_terms_then_is_created(client, admin, google_token):
    credential = google_token("ana.perez@gmail.com", "sub-ana")
    needs_terms = client.post("/api/auth/google", json={"credential": credential})
    assert needs_terms.status_code == 428
    assert "Términos" in needs_terms.json()["detail"]

    tokens = client.post("/api/auth/google", json={"credential": credential, "accepted_terms": True}).json()
    me = _me(client, tokens)
    assert me["email"] == "ana.perez@gmail.com" and me["username"] == "ana.perez"
    assert me["is_verified"] and me["auth_provider"] == "google" and me["google_linked"]
    assert me["has_password"] is False and me["terms_version"] == settings.TERMS_VERSION

    # Segunda vez: entra directo, sin pedir términos
    again = client.post("/api/auth/google", json={"credential": credential})
    assert again.status_code == 200

    logs = client.get("/api/admin/audit", params={"action": "login_google", "actor_id": me["id"]}, headers=admin).json()
    assert logs["total"] == 2


def test_google_links_existing_account_by_email(client, make_user, google_token):
    user, _ = make_user()
    tokens = client.post("/api/auth/google", json={"credential": google_token(user["email"], "sub-existente")}).json()
    me = _me(client, tokens)
    assert me["id"] == user["id"] and me["google_linked"] and me["auth_provider"] == "password"
    # Sigue pudiendo entrar con su contraseña
    auth_headers(client, user["username"])


def test_google_username_is_unique(client, make_user, google_token):
    user, _ = make_user()
    tokens = client.post("/api/auth/google", json={
        "credential": google_token(f"{user['username']}@otro.com", "sub-duplicado"), "accepted_terms": True,
    }).json()
    assert _me(client, tokens)["username"] == f"{user['username']}2"


def test_google_rejects_invalid_or_unverified(client, google_token):
    assert client.post("/api/auth/google", json={"credential": "credencial-falsa"}).status_code == 400
    unverified = google_token("sinverificar@gmail.com", "sub-sinverificar", verified=False)
    response = client.post("/api/auth/google", json={"credential": unverified, "accepted_terms": True})
    assert response.status_code == 400 and "verificado" in response.json()["detail"]


def test_google_inactive_account_is_blocked(client, admin, make_user, google_token):
    user, _ = make_user()
    client.patch(f"/api/admin/users/{user['id']}/status", json={"is_active": False}, headers=admin)
    assert client.post("/api/auth/google", json={"credential": google_token(user["email"], "sub-inactivo")}).status_code == 403


def test_google_disabled_without_client_id(client, monkeypatch, google_token):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "")
    assert client.post("/api/auth/google", json={"credential": google_token("x@gmail.com", "sub-x")}).status_code == 400


def test_google_only_account_can_create_password(client, google_token):
    tokens = client.post("/api/auth/google", json={
        "credential": google_token("solo.google@gmail.com", "sub-solo"), "accepted_terms": True,
    }).json()
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}
    assert client.post("/api/users/me/password", json={"new_password": "debil"}, headers=headers).status_code == 422
    created = client.post("/api/users/me/password", json={"new_password": "Propia123!"}, headers=headers)
    assert created.status_code == 200
    assert client.get("/api/users/me", headers=headers).json()["has_password"] is True
    auth_headers(client, "solo.google@gmail.com", "Propia123!")
    # Ya no puede «crear» otra vez
    assert client.post("/api/users/me/password", json={"new_password": "Otra123!!"}, headers=headers).status_code == 409


# reCAPTCHA


@pytest.fixture
def recaptcha_on(monkeypatch):
    monkeypatch.setattr(settings, "RECAPTCHA_ENABLED", True)
    monkeypatch.setattr(settings, "RECAPTCHA_SECRET_KEY", "secreto")
    calls: list[dict] = []

    def fake_siteverify(token, ip):
        calls.append({"token": token, "ip": ip})
        if token == "caido":
            raise httpx.ConnectTimeout("sin red")
        return {"success": token == "token-valido", "error-codes": [] if token == "token-valido" else ["invalid-input-response"]}

    monkeypatch.setattr(recaptcha, "_siteverify", fake_siteverify)
    return calls


@pytest.fixture
def user_before_recaptcha(make_user):
    """Usuario creado antes de activar reCAPTCHA (make_user inicia sesión sin token)."""
    return make_user()[0]


def test_recaptcha_blocks_login_without_valid_token(client, user_before_recaptcha, recaptcha_on):
    user = user_before_recaptcha
    data = {"username": user["username"], "password": PASSWORD}
    for token in (None, "token-malo", "caido"):
        body = data | ({"recaptcha_token": token} if token else {})
        response = client.post("/api/auth/login", data=body)
        assert response.status_code == 400
        assert response.json()["detail"] == recaptcha.FAILED_MESSAGE
    ok = client.post("/api/auth/login", data=data | {"recaptcha_token": "token-valido"})
    assert ok.status_code == 200
    assert recaptcha_on[-1] == {"token": "token-valido", "ip": "testclient"}


def test_recaptcha_on_register_and_forgot_password(client, recaptcha_on):
    new = {"email": "robot@mail.com", "username": "robot_no", "password": PASSWORD, "accepted_terms": True}
    assert client.post("/api/auth/register", json=new).status_code == 400
    assert client.post("/api/auth/register", json=new | {"recaptcha_token": "token-valido"}).status_code == 201
    assert client.post("/api/auth/forgot-password", json={"email": "robot@mail.com"}).status_code == 400
    forgot = client.post("/api/auth/forgot-password", json={"email": "robot@mail.com", "recaptcha_token": "token-valido"})
    assert forgot.status_code == 202


def test_google_flow_does_not_require_recaptcha(client, recaptcha_on, google_token):
    credential = google_token("sin.captcha@gmail.com", "sub-captcha")
    assert client.post("/api/auth/google", json={"credential": credential, "accepted_terms": True}).status_code == 200


def test_siteverify_request_shape(monkeypatch):
    sent = {}

    class FakeResponse:
        def raise_for_status(self):
            pass

        def json(self):
            return {"success": True}

    def fake_post(url, data, timeout):
        sent.update(url=url, data=data, timeout=timeout)
        return FakeResponse()

    monkeypatch.setattr(settings, "RECAPTCHA_SECRET_KEY", "secreto")
    monkeypatch.setattr(recaptcha.httpx, "post", fake_post)
    assert recaptcha._siteverify("abc", "1.2.3.4") == {"success": True}
    assert sent == {
        "url": "https://www.google.com/recaptcha/api/siteverify",
        "data": {"secret": "secreto", "response": "abc", "remoteip": "1.2.3.4"},
        "timeout": 5.0,
    }
