"""Preparación para producción (sección 10): almacenamiento, migraciones, pool, correos, salud y orígenes."""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import pytest
from sqlalchemy.pool import NullPool

from app.core.config import Settings, settings
from app.db.session import build_engine_options
from app.Services import mailer, storage
from tests.conftest import PASSWORD, auth_headers
from tests.test_profile import PNG

BACKEND = Path(__file__).resolve().parents[1]


# Almacenamiento


@pytest.fixture
def memory_storage():
    backend = storage.MemoryStorage()
    storage.set_backend(backend)
    yield backend
    storage.set_backend(None)


def test_avatar_on_external_storage(client, make_user, memory_storage):
    _, headers = make_user()
    me = client.put("/api/users/me/avatar", files={"file": ("a.png", PNG, "image/png")}, headers=headers).json()
    url = me["avatar_url"]
    assert url.startswith("https://cdn.prueba.local/avatars/") and url.endswith(".png")
    key = url.removeprefix("https://cdn.prueba.local/")
    assert memory_storage.objects[key] == (PNG, "image/png")
    client.delete("/api/users/me/avatar", headers=headers)
    assert key not in memory_storage.objects


def test_avatar_replace_on_external_storage_removes_previous(client, make_user, memory_storage):
    """Reemplazar la foto con el backend s3 borra el objeto anterior y deja una URL absoluta compartible."""
    _, headers = make_user()
    first = client.put("/api/users/me/avatar", files={"file": ("a.png", PNG, "image/png")}, headers=headers).json()["avatar_url"]
    second = client.put("/api/users/me/avatar", files={"file": ("b.png", PNG, "image/png")}, headers=headers).json()["avatar_url"]

    assert first != second
    assert list(memory_storage.objects) == [second.removeprefix("https://cdn.prueba.local/")]
    # La URL no depende del disco del backend: cualquier equipo que lea la base la puede cargar
    assert second.startswith("https://")
    assert client.get("/api/users/me", headers=headers).json()["avatar_url"] == second

    client.delete("/api/users/me/avatar", headers=headers)
    assert memory_storage.objects == {}
    assert client.get("/api/users/me", headers=headers).json()["avatar_url"] is None


def test_storage_keeps_validations(memory_storage):
    with pytest.raises(Exception, match="Formato no permitido"):
        storage.save_image(b"no es una imagen", "avatars")
    with pytest.raises(Exception, match="vacío"):
        storage.save_image(b"", "avatars")
    assert memory_storage.objects == {}


def test_s3_backend_uses_bucket_and_public_url():
    calls = []

    class FakeClient:
        def put_object(self, **kwargs):
            calls.append(("put", kwargs))

        def delete_object(self, **kwargs):
            calls.append(("delete", kwargs))

    s3 = storage.S3Storage("techzone", "https://media.techzone.test/", None, "k", "s", client=FakeClient())
    url = s3.save("products/x.png", PNG, "image/png")
    assert url == "https://media.techzone.test/products/x.png"
    assert calls[0][1]["Bucket"] == "techzone" and calls[0][1]["Key"] == "products/x.png"
    s3.delete("/uploads/otro.png")  # URL de otro backend: se ignora
    s3.delete(url)
    assert calls[-1] == ("delete", {"Bucket": "techzone", "Key": "products/x.png"})


def test_local_backend_ignores_paths_outside_root(tmp_path):
    local = storage.LocalStorage(tmp_path / "uploads")
    outside = tmp_path / "secreto.txt"
    outside.write_text("no borrar")
    local.delete("/uploads/../secreto.txt")
    assert outside.exists()
    url = local.save("avatars/a.png", PNG, "image/png")
    assert url == "/uploads/avatars/a.png"
    local.delete(url)
    assert not (tmp_path / "uploads" / "avatars" / "a.png").exists()


# Correos


def test_sync_email_mode_and_resend_failure_do_not_break_registration(client, monkeypatch):
    monkeypatch.setattr(settings, "EMAIL_SEND_MODE", "sync")

    def broken(to, subject, body):
        raise RuntimeError("Resend caído")

    monkeypatch.setattr(mailer, "send_email", broken)
    data = {"email": "cp029@mail.com", "username": "cp029", "password": PASSWORD, "accepted_terms": True}
    assert client.post("/api/auth/register", json=data).status_code == 201  # CP-029
    assert client.post("/api/auth/forgot-password", json={"email": "cp029@mail.com"}).status_code == 202


def test_sync_email_times_out(monkeypatch):
    import time

    monkeypatch.setattr(settings, "EMAIL_SEND_MODE", "sync")
    monkeypatch.setattr(settings, "EMAIL_SYNC_TIMEOUT_SECONDS", 0.2)
    monkeypatch.setattr(mailer, "send_email", lambda to, subject, body: time.sleep(1))
    start = time.perf_counter()
    mailer._dispatch(None, "x@mail.com", "Asunto", "Cuerpo")
    assert time.perf_counter() - start < 0.8


def test_sync_mode_sends_before_responding(client, outbox, monkeypatch):
    monkeypatch.setattr(settings, "EMAIL_SEND_MODE", "sync")
    data = {"email": "sync@mail.com", "username": "sync_mail", "password": PASSWORD, "accepted_terms": True}
    client.post("/api/auth/register", json=data)
    assert any(mail["to"] == "sync@mail.com" for mail in outbox)


# Salud


def test_health_endpoints(client, monkeypatch):
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/health/db").json() == {"status": "ok", "database": "ok"}

    import app.main as main_module

    class Broken:
        def connect(self):
            raise RuntimeError("sin base")

    monkeypatch.setattr(main_module, "engine", Broken())
    response = client.get("/health/db")
    assert response.status_code == 503 and response.json()["database"] == "unreachable"


# Configuración


def test_pool_modes():
    pg = "postgresql+psycopg://u:p@host-pooler.neon.tech/db"
    default = build_engine_options(pg, "default")
    assert default["pool_pre_ping"] and default["pool_size"] == settings.DB_POOL_SIZE
    serverless = build_engine_options(pg, "serverless")
    assert serverless["poolclass"] is NullPool and serverless["connect_args"] == {"prepare_threshold": None}
    assert build_engine_options("sqlite:///x.db", "serverless")["poolclass"] is NullPool


def test_multiple_origins(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", "https://techzone.app, https://preview.techzone.app")
    monkeypatch.setenv("FRONTEND_URL", "https://techzone.app/,https://preview.techzone.app")
    loaded = Settings()
    assert loaded.CORS_ORIGINS == ["https://techzone.app", "https://preview.techzone.app"]
    assert loaded.frontend_base == "https://techzone.app"
    monkeypatch.setenv("CORS_ORIGINS", '["http://localhost:4321"]')
    assert Settings().CORS_ORIGINS == ["http://localhost:4321"]


# Arranque y migraciones (procesos aparte con bases nuevas)


def _run(code: str, env_extra: dict) -> subprocess.CompletedProcess:
    env = {**os.environ, **env_extra}
    return subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=env, capture_output=True, text=True, timeout=120)


def test_import_has_no_side_effects_and_startup_without_migrations():
    with tempfile.TemporaryDirectory() as tmp:
        db = Path(tmp) / "nueva.db"
        uploads = Path(tmp) / "uploads"
        env = {"DATABASE_URL": f"sqlite:///{db}", "UPLOAD_DIR": str(uploads), "RUN_MIGRATIONS_ON_STARTUP": "false"}
        result = _run("import app.main", env)
        assert result.returncode == 0, result.stderr
        assert not db.exists() and not uploads.exists()
        code = (
            "from fastapi.testclient import TestClient\n"
            "from sqlalchemy import inspect\n"
            "from app.main import app\n"
            "from app.db.session import engine\n"
            "with TestClient(app) as c:\n"
            "    assert c.get('/health').status_code == 200\n"
            "print(sorted(inspect(engine).get_table_names()))\n"
        )
        result = _run(code, env)
        assert result.returncode == 0, result.stderr
        assert result.stdout.strip().endswith("[]")  # la API arrancó sin crear tablas


def test_migrate_command_is_idempotent():
    with tempfile.TemporaryDirectory() as tmp:
        env = {"DATABASE_URL": f"sqlite:///{Path(tmp) / 'm.db'}", "FIRST_ADMIN_EMAIL": "root@techzone.com",
               "FIRST_ADMIN_PASSWORD": "Root12345!"}
        for _ in range(2):
            result = subprocess.run([sys.executable, "-m", "app.db.migrate"], cwd=BACKEND, env={**os.environ, **env},
                                    capture_output=True, text=True, timeout=120)
            assert result.returncode == 0, result.stderr
        check = _run(
            "from sqlalchemy import select, func\nfrom app.db.session import SessionLocal\nfrom app.Models.user import User\n"
            "with SessionLocal() as db: print(db.scalar(select(func.count()).select_from(User)))",
            env,
        )
        assert check.stdout.strip() == "1"


def test_login_still_works_after_profile_storage_switch(client, make_user):
    user, _ = make_user()
    auth_headers(client, user["username"])
