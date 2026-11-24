"""Asistente de preguntas frecuentes (sin IA): normalización, sinónimos, intenciones dinámicas y fallback."""
import pytest
from sqlalchemy import select

from app.core.config import settings
from app.db.seed_faq import load_entries, seed_faq
from app.db.seed_products import load_catalog, seed_products
from app.db.session import SessionLocal
from app.Models.chatbot import ChatUnanswered
from app.Services.chatbot.intents import detect_build_request, find_products, split_compat
from app.Services.chatbot.normalize import normalize, tokens
from tests.recommendation_catalog import seed_products as seed_catalog_objects


@pytest.fixture(scope="module")
def knowledge(client):
    with SessionLocal() as db:
        seed_products(db, load_catalog())
        seed_faq(db, load_entries())


def ask(client, text: str, route: str | None = None) -> dict:
    response = client.post("/api/chatbot/ask", json={"mensaje": text, "contexto_ruta": route})
    assert response.status_code == 200, response.text
    return response.json()


def test_normalization_and_synonyms():
    assert normalize("¿Cuánto cuesta la TARJETA DE VIDEO?") == "precio gpu"
    assert normalize("Fuente de poder para mi placa madre") == "psu motherboard"
    assert set(tokens("la memoria RAM y el board")) == {"ram", "motherboard"}
    assert normalize("Hola, ¿qué es el socket?") == "socket"


def test_seed_has_at_least_60_entries():
    entries = load_entries()
    assert len(entries) >= 60
    required = {"Primeros pasos", "Cuenta y seguridad", "PC Builder y compatibilidad", "Recomendador",
                "Asesorías", "Foro y comunidad", "Precios y tiendas", "Privacidad y legal", "Soporte"}
    assert required <= {e.category for e in entries}


# Preguntas escritas de otra forma → entrada esperada
PARAPHRASES = [
    ("se me olvido la clave", "Olvidé mi contraseña"),
    ("que diferencia hay entre ddr4 y ddr5", "¿Qué es DDR4 vs DDR5?"),
    ("cuantos watts debe tener la fuente", "¿Cuánta fuente necesito?"),
    ("necesito comprar cooler?", "¿Necesito comprar un disipador?"),
    ("ustedes venden los componentes?", "¿TechZone vende productos?"),
    ("como borro mi cuenta", "¿Cómo elimino mi cuenta?"),
    ("como hago para pedir una asesoria", "¿Cómo pido una asesoría?"),
    ("puedo iniciar sesion con gmail", "¿Puedo entrar con Google?"),
    ("los precios son reales?", "¿Los precios son reales?"),
    ("eres una inteligencia artificial?", "¿El asistente usa inteligencia artificial?"),
    ("que es el socket", "¿Qué es el socket?"),
    ("correo de soporte", "¿Cómo contacto a soporte?"),
]


@pytest.mark.parametrize("question, expected", PARAPHRASES)
def test_faq_paraphrases(client, knowledge, question, expected):
    body = ask(client, question)
    if body["tipo"] == "respuesta":
        entries = {e.question: e.answer for e in load_entries()}
        assert body["respuesta"] == entries[expected]
    else:
        assert body["tipo"] == "sugerencias" and expected in body["sugerencias"]


def test_faq_answer_has_action_links(client, knowledge):
    body = ask(client, "¿Cómo guardo mi ensamble?")
    assert body["tipo"] == "respuesta"
    assert {"label": "Mis configuraciones", "href": "/mis-configuraciones"} in body["enlaces"]


def test_price_intent(client, knowledge):
    body = ask(client, "¿cuánto cuesta la RTX 4060?")
    assert body["tipo"] == "producto"
    assert body["productos"][0]["name"] == "NVIDIA GeForce RTX 4060 Founders Edition"
    assert "USD 299" in body["respuesta"] and "referencia" in body["respuesta"]
    stock = ask(client, "¿hay Ryzen 7 7800X3D?")
    assert stock["productos"][0]["name"] == "AMD Ryzen 7 7800X3D" and "stock" in stock["respuesta"]


def test_find_products_respects_model_numbers():
    catalog = seed_catalog_objects()
    names = [m.product.name for m in find_products("ryzen 5 5600", catalog).best]
    assert names[0] == "AMD Ryzen 5 5600"
    assert all("5600" in n for n in names)


def test_compatibility_intent(client, knowledge):
    ok = ask(client, "¿el Ryzen 5 5600 sirve con la B550 Tomahawk?")
    assert ok["tipo"] == "compatibilidad" and ok["respuesta"].startswith("**Sí")
    assert ok["enlaces"][0]["href"].startswith("/builder?items=")
    bad = ask(client, "¿el Ryzen 7 7700X es compatible con la Z790 Tomahawk?")
    assert bad["tipo"] == "compatibilidad" and bad["respuesta"].startswith("**No son compatibles")


def test_compatibility_ambiguity_asks_to_choose(client, knowledge):
    body = ask(client, "¿el ryzen 5 sirve con la B650 Tomahawk?")
    assert body["tipo"] == "aclaracion" and len(body["productos"]) >= 2
    assert all("B650" in s for s in body["sugerencias"])


def test_split_compat():
    assert split_compat("¿El Ryzen 5 5600 sirve con la B550?") == ("el ryzen 5 5600", "la b550")
    assert split_compat("¿qué es el socket?") is None


def test_build_request_intent(client, knowledge):
    assert detect_build_request("arma un PC gamer de 1.000 dólares") == ("gaming", 1000)
    assert detect_build_request("quiero un pc para editar video de 2k") == ("edicion_video", 2000)
    body = ask(client, "arma un pc gamer de 1000 dolares")
    assert body["tipo"] == "recomendacion"
    assert body["enlaces"][0]["href"] == "/builder?perfil=gaming&presupuesto=1000"
    unclear = ask(client, "armame un pc de 900")
    assert unclear["tipo"] == "recomendacion" and len(unclear["enlaces"]) >= 4


def test_fallback_is_saved_anonymously(client, knowledge, admin):
    body = ask(client, "zxqv plorf mundial de ajedrez")
    assert body["tipo"] == "fallback"
    assert body["respuesta"].startswith("No encontré una respuesta exacta")
    assert len(body["sugerencias"]) == 3
    assert {"label": "Pedir una asesoría", "href": "/asesorias"} in body["enlaces"]
    with SessionLocal() as db:
        saved = db.scalar(select(ChatUnanswered).where(ChatUnanswered.text == "zxqv plorf mundial de ajedrez"))
        assert saved is not None and not hasattr(saved, "user_id") and not hasattr(saved, "ip")
    listed = client.get("/api/admin/faq/unanswered", headers=admin).json()
    item = next(i for i in listed["items"] if i["text"] == "zxqv plorf mundial de ajedrez")
    assert client.delete(f"/api/admin/faq/unanswered/{item['id']}", headers=admin).status_code == 204


def test_route_suggestions(client):
    assert "¿Qué es el socket?" in client.get("/api/chatbot/sugerencias", params={"ruta": "/builder"}).json()
    assert client.get("/api/chatbot/sugerencias").json()[0] == "¿Qué es TechZone?"


def test_rate_limit_per_ip(client, knowledge, monkeypatch):
    monkeypatch.setattr(settings, "CHATBOT_RATE_LIMIT", 3)
    # La ventana puede traer peticiones de otras pruebas: se llena hasta pasar el límite
    statuses = [client.post("/api/chatbot/ask", json={"mensaje": "hola"}).status_code for _ in range(40)]
    assert 429 in statuses
    assert "muchas preguntas" in client.post("/api/chatbot/ask", json={"mensaje": "hola"}).json()["detail"]


def test_admin_faq_crud(client, admin, make_user, knowledge):
    _, user = make_user()
    data = {"category": "Pruebas", "question": "¿Pregunta de prueba única?", "variants": ["prueba unica"],
            "keywords": ["prueba"], "answer": "Respuesta de **prueba**.", "actions": [{"label": "Inicio", "href": "/"}]}
    assert client.post("/api/admin/faq", json=data, headers=user).status_code == 403
    created = client.post("/api/admin/faq", json=data, headers=admin)
    assert created.status_code == 201
    assert client.post("/api/admin/faq", json=data, headers=admin).status_code == 409
    bad_link = {**data, "question": "otra", "actions": [{"label": "x", "href": "https://malo.com"}]}
    assert client.post("/api/admin/faq", json=bad_link, headers=admin).status_code == 422
    entry_id = created.json()["id"]
    updated = client.patch(f"/api/admin/faq/{entry_id}", json={"is_active": False}, headers=admin).json()
    assert updated["is_active"] is False
    found = client.get("/api/admin/faq", params={"search": "prueba única"}, headers=admin).json()
    assert found["total"] == 1
    assert "Pruebas" in client.get("/api/admin/faq/categories", headers=admin).json()
    assert client.delete(f"/api/admin/faq/{entry_id}", headers=admin).status_code == 204
