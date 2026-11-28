"""RNF-009 / Ley 1581: el registro exige aceptar términos y guarda fecha y versión."""
from app.core.config import settings
from tests.conftest import PASSWORD


def _data(username: str, **extra) -> dict:
    return {"email": f"{username}@mail.com", "username": username, "password": PASSWORD} | extra


def test_register_requires_accepting_terms(client):
    missing = client.post("/api/auth/register", json=_data("sin_terminos"))
    assert missing.status_code == 422
    refused = client.post("/api/auth/register", json=_data("sin_terminos", accepted_terms=False))
    assert refused.status_code == 422 and "Términos" in refused.text


def test_register_stores_terms_version_and_date(client):
    created = client.post("/api/auth/register", json=_data("con_terminos", accepted_terms=True))
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["terms_version"] == settings.TERMS_VERSION
    assert body["terms_accepted_at"] is not None


def test_admin_created_users_do_not_need_terms(client, make_user):
    user, _ = make_user()
    assert user["terms_version"] is None
