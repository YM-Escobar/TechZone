"""RF-009 (favoritos) y RF-007 (preferencias)."""


def test_favorite_products_and_builds(client, make_user, make_eligible_product):
    _, headers = make_user()
    product = make_eligible_product("cpu")
    first = client.post("/api/favorites", json={"product_id": product["id"]}, headers=headers)
    assert first.status_code == 201 and first.json()["product"]["id"] == product["id"]
    # Idempotente: el mismo favorito
    again = client.post("/api/favorites", json={"product_id": product["id"]}, headers=headers)
    assert again.json()["id"] == first.json()["id"]

    build = client.post("/api/builds", json={"name": "Mía", "items": [{"product_id": product["id"]}]}, headers=headers).json()
    assert client.post("/api/favorites", json={"build_id": build["id"]}, headers=headers).status_code == 201

    assert client.get("/api/favorites/ids", headers=headers).json() == {"product_ids": [product["id"]], "build_ids": [build["id"]]}
    assert [f["build"]["id"] for f in client.get("/api/favorites?type=build", headers=headers).json()] == [build["id"]]
    assert len(client.get("/api/favorites", headers=headers).json()) == 2

    assert client.delete(f"/api/favorites?product_id={product['id']}", headers=headers).status_code == 204
    assert client.get("/api/favorites/ids", headers=headers).json()["product_ids"] == []
    favorite_id = client.get("/api/favorites", headers=headers).json()[0]["id"]
    assert client.delete(f"/api/favorites/{favorite_id}", headers=headers).status_code == 204
    assert client.get("/api/favorites", headers=headers).json() == []


def test_favorites_validation_and_privacy(client, make_user, make_eligible_product):
    _, owner = make_user()
    _, other = make_user()
    product = make_eligible_product("gpu")
    assert client.post("/api/favorites", json={}, headers=owner).status_code == 400
    both = {"product_id": product["id"], "build_id": 1}
    assert client.post("/api/favorites", json=both, headers=owner).status_code == 400
    assert client.post("/api/favorites", json={"product_id": 999999}, headers=owner).status_code == 404
    assert client.get("/api/favorites").status_code == 401

    private = client.post("/api/builds", json={"name": "Privada", "items": [{"product_id": product["id"]}]}, headers=owner).json()
    assert client.post("/api/favorites", json={"build_id": private["id"]}, headers=other).status_code == 404

    mine = client.post("/api/favorites", json={"product_id": product["id"]}, headers=owner).json()
    assert client.delete(f"/api/favorites/{mine['id']}", headers=other).status_code == 404


def test_favorite_build_hidden_when_made_private(client, make_user, make_eligible_product):
    _, owner = make_user()
    _, fan = make_user()
    product = make_eligible_product("ram")
    build = client.post("/api/builds", json={"name": "Pública", "is_public": True, "items": [{"product_id": product["id"]}]}, headers=owner).json()
    client.post("/api/favorites", json={"build_id": build["id"]}, headers=fan)
    client.patch(f"/api/builds/{build['id']}", json={"is_public": False}, headers=owner)
    assert client.get("/api/favorites", headers=fan).json() == []


def test_preferences_in_profile(client, make_user):
    _, headers = make_user()
    data = {
        "budget_usd": 1500,
        "preferred_use": "gaming",
        "current_hardware": [{"name": "Monitor 144 Hz", "category": "monitor"}, {"product_id": 1, "name": "RTX 3060", "category": "gpu"}],
    }
    me = client.patch("/api/users/me", json=data, headers=headers).json()
    assert me["budget_usd"] == 1500 and me["preferred_use"] == "gaming"
    assert me["current_hardware"][1] == {"product_id": 1, "name": "RTX 3060", "category": "gpu"}

    assert client.patch("/api/users/me", json={"preferred_use": "minar"}, headers=headers).status_code == 422
    assert client.patch("/api/users/me", json={"budget_usd": -5}, headers=headers).status_code == 422
    cleared = client.patch("/api/users/me", json={"preferred_use": None, "budget_usd": None}, headers=headers).json()
    assert cleared["preferred_use"] is None and cleared["budget_usd"] is None
