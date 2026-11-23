from app.core.config import settings
from app.Services import mailer


def test_html_email_has_logo_and_links(monkeypatch):
    monkeypatch.setattr(settings, "EMAIL_LOGO_URL", "https://cdn.example.com/logo.png")
    body = "Hola <b>Ana</b>,\n\nEntra a https://techzone.test/verificar?token=abc\n\nFin"
    html = mailer.render_html("Asunto <x>", body)
    assert 'src="https://cdn.example.com/logo.png"' in html and 'alt="TechZone"' in html
    assert "&lt;b&gt;Ana&lt;/b&gt;" in html and "Asunto &lt;x&gt;" in html
    assert '<a href="https://techzone.test/verificar?token=abc"' in html


def test_logo_defaults_to_frontend(monkeypatch):
    monkeypatch.setattr(settings, "EMAIL_LOGO_URL", "")
    monkeypatch.setattr(settings, "FRONTEND_URL", "https://techzone.test/")
    assert mailer.email_logo_url() == "https://techzone.test/brand/logo-email.png"
