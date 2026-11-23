"""RN-001 (contraseña robusta), RN-004 (bloqueo por intentos) y RF-005 (auditoría)."""
from datetime import datetime, timezone

import pytest

from app.core.config import settings
from app.Schema.user_schema import check_password_strength
from app.Services.login_guard import LoginGuard
from tests.conftest import PASSWORD, auth_headers


@pytest.mark.parametrize("password, missing", [
    ("minusculas1!", "mayúscula"),
    ("MAYUSCULAS1!", "minúscula"),
    ("SinNumero!!", "número"),
    ("SinSimbolo12", "símbolo"),
])
def test_password_strength_rules(password, missing):
    with pytest.raises(ValueError, match=missing):
        check_password_strength(password)
    assert check_password_strength("Valida123!") == "Valida123!"


def test_register_rejects_weak_password(client):
    weak = client.post("/api/auth/register", json={"email": "debil@mail.com", "username": "debil", "password": "solominusculas"})
    assert weak.status_code == 422
    assert "mayúscula" in weak.text and "símbolo" in weak.text


def test_change_and_reset_password_require_strength(client, make_user):
    _, headers = make_user()
    weak = client.put("/api/users/me/password", json={"current_password": PASSWORD, "new_password": "abcdefgh"}, headers=headers)
    assert weak.status_code == 422
    assert client.post("/api/auth/reset-password", json={"token": "x", "new_password": "abcdefgh"}).status_code == 422


def _fail(client, login):
    return client.post("/api/auth/login", data={"username": login, "password": "Incorrecta1!"})


def test_account_locks_after_five_failures_and_unlocks(client, admin, make_user, monkeypatch):
    user, _ = make_user()
    for _ in range(settings.LOGIN_MAX_FAILURES):
        assert _fail(client, user["username"]).status_code == 401

    # Bloqueada aunque la contraseña sea correcta, y también por correo (misma cuenta)
    blocked = client.post("/api/auth/login", data={"username": user["username"], "password": PASSWORD})
    assert blocked.status_code == 429
    assert "Demasiados intentos" in blocked.json()["detail"]
    assert client.post("/api/auth/login", data={"username": user["email"], "password": PASSWORD}).status_code == 429

    # Otra cuenta desde la misma IP no se ve afectada
    other, _ = make_user()
    auth_headers(client, other["username"])

    # Al salir de la ventana se desbloquea sola
    monkeypatch.setattr(settings, "LOGIN_LOCK_WINDOW_MINUTES", 0)
    auth_headers(client, user["username"])

    actions = client.get("/api/admin/audit", params={"actor_id": user["id"]}, headers=admin).json()
    assert {"login_blocked", "login"} <= {log["action"] for log in actions["items"]}


def test_unknown_account_gets_same_lock_message(client):
    for _ in range(settings.LOGIN_MAX_FAILURES):
        assert _fail(client, "fantasma-xyz").status_code == 401
    assert _fail(client, "fantasma-xyz").status_code == 429


def test_ip_lock(client, make_user, monkeypatch):
    user, _ = make_user()
    monkeypatch.setattr(settings, "LOGIN_MAX_FAILURES", 100)
    monkeypatch.setattr(settings, "LOGIN_MAX_FAILURES_PER_IP", 3)
    # Ventana que empieza ahora, para no contar los fallos de otras pruebas desde la misma IP
    monkeypatch.setattr(LoginGuard, "_window_start", staticmethod(lambda now, start=datetime.now(timezone.utc): start))
    for n in range(3):
        _fail(client, f"cuenta-ip-{n}")
    assert client.post("/api/auth/login", data={"username": user["username"], "password": PASSWORD}).status_code == 429
    monkeypatch.setattr(LoginGuard, "_window_start", staticmethod(lambda now: now))
    auth_headers(client, user["username"])


def test_success_resets_failure_counter(client, make_user):
    user, _ = make_user()
    for _ in range(settings.LOGIN_MAX_FAILURES - 1):
        _fail(client, user["username"])
    auth_headers(client, user["username"])
    for _ in range(settings.LOGIN_MAX_FAILURES - 1):
        assert _fail(client, user["username"]).status_code == 401
    auth_headers(client, user["username"])


def test_audit_records_sensitive_actions(client, admin, make_user, make_product):
    user, headers = make_user()
    tokens = client.post("/api/auth/login", data={"username": user["username"], "password": PASSWORD}).json()
    client.post("/api/auth/logout", json={"refresh_token": tokens["refresh_token"]})
    client.put("/api/users/me/password", json={"current_password": PASSWORD, "new_password": "Cambiada123!"}, headers=headers)
    client.patch(f"/api/admin/users/{user['id']}/role", json={"role": "asesor"}, headers=admin)
    client.patch(f"/api/admin/users/{user['id']}/status", json={"is_active": False}, headers=admin)
    product = make_product()
    client.patch(f"/api/products/{product['id']}", json={"price": 10}, headers=admin)
    client.delete(f"/api/products/{product['id']}", headers=admin)

    logs = client.get("/api/admin/audit", params={"limit": 100}, headers=admin).json()["items"]
    mine = {log["action"] for log in logs if log["entity"] == "user" and log["entity_id"] == user["id"]}
    assert {"login", "logout", "password_change", "user_role_change", "user_status_change"} <= mine
    product_actions = {log["action"] for log in logs if log["entity"] == "product" and log["entity_id"] == product["id"]}
    assert product_actions == {"product_create", "product_update", "product_delete"}
    role_log = next(log for log in logs if log["action"] == "user_role_change" and log["entity_id"] == user["id"])
    assert role_log["actor"]["username"] == "admin" and role_log["details"] == {"from": "usuario", "to": "asesor"}
    assert role_log["ip"]


def test_audit_filters_and_permissions(client, admin, make_user):
    _, headers = make_user()
    assert client.get("/api/admin/audit", headers=headers).status_code == 403
    only_login = client.get("/api/admin/audit", params={"action": "login", "limit": 5}, headers=admin).json()
    assert only_login["items"] and all(log["action"] == "login" for log in only_login["items"])
    future = client.get("/api/admin/audit", params={"date_from": "2999-01-01T00:00:00"}, headers=admin).json()
    assert future["total"] == 0
    assert "product_delete" in client.get("/api/admin/audit/actions", headers=admin).json()
