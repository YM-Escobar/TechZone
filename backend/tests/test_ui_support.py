"""Endpoints aditivos para las pantallas de la v2.1 (foro y editor de productos)."""
from tests.conftest import seed_specs


def test_posts_order_and_like_state(client, make_user):
    _, author = make_user()
    _, fan = make_user()
    old = client.post("/api/posts", json={"title": "Orden viejo zz", "content": "a"}, headers=author).json()
    new = client.post("/api/posts", json={"title": "Orden nuevo zz", "content": "b"}, headers=author).json()
    client.post(f"/api/posts/{old['id']}/like", headers=fan)

    recent = client.get("/api/posts", params={"search": "Orden", "order": "recientes"}).json()["items"]
    assert [p["id"] for p in recent][:2] == [new["id"], old["id"]]
    popular = client.get("/api/posts", params={"search": "Orden", "order": "populares"}).json()["items"]
    assert popular[0]["id"] == old["id"]
    assert client.get("/api/posts", params={"order": "raro"}).status_code == 422

    assert client.get(f"/api/posts/{old['id']}/like", headers=fan).json() == {"liked": True}
    assert client.get(f"/api/posts/{new['id']}/like", headers=fan).json() == {"liked": False}
    assert client.get(f"/api/posts/{old['id']}/like").status_code == 401


def test_eligibility_preview(client, admin, make_user):
    _, user = make_user()
    body = {"category": "cpu", "specs": seed_specs("cpu")}
    assert client.post("/api/products/eligibility", json=body, headers=admin).json() == {"eligible": True}
    assert client.post("/api/products/eligibility", json={"category": "cpu", "specs": {}}, headers=admin).json() == {"eligible": False}
    assert client.post("/api/products/eligibility", json=body, headers=user).status_code == 403


def test_advisory_with_attached_build(client, make_user, make_eligible_product):
    _, owner = make_user()
    _, stranger = make_user()
    _, advisor = make_user("asesor")
    product = make_eligible_product("cpu")
    build = client.post("/api/builds", json={"name": "Mi idea", "items": [{"product_id": product["id"]}]}, headers=owner).json()
    request = {"title": "Ayuda con mi PC", "purpose": "gaming", "budget": 900, "attached_build_id": build["id"]}

    assert client.post("/api/advisories", json=request, headers=stranger).status_code == 400
    created = client.post("/api/advisories", json=request, headers=owner)
    assert created.status_code == 201 and created.json()["attached_build"]["id"] == build["id"]
    # El asesor puede ver la build adjunta aunque sea privada
    assert client.get(f"/api/builds/{build['id']}", headers=advisor).status_code == 200
    without = client.post("/api/advisories", json={**request, "attached_build_id": None}, headers=owner).json()
    assert without["attached_build"] is None


def test_public_stats_and_rule_catalog(client):
    import re
    from pathlib import Path

    from app.Services.compatibility.rule_catalog import RULE_IDS

    source = "".join(p.read_text(encoding="utf-8") for p in Path("app/Services/compatibility").rglob("*.py"))
    assert set(re.findall(r'rule_id="([a-z_]+)"', source)) == set(RULE_IDS)
    stats = client.get("/api/stats/public").json()
    assert stats["reglas"] == 18 and stats["perfiles"] == 8
    assert stats["productos"] >= 0 and set(stats) == {"productos", "categorias", "reglas", "perfiles", "temas"}
