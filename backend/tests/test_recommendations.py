"""RF-011 / RN-008: motor de recomendación.

La prueba exhaustiva recorre todos los perfiles × presupuestos de 300 a 5.000 USD (pasos de 100) sobre el
catálogo semilla y comprueba, con el mismo CompatibilityService del Builder, que cada ensamble sea 100 %
compatible, completo para el perfil y que no pase el presupuesto.
"""
import time

import pytest

from app.db.seed_products import load_catalog, seed_products as load_seed
from app.db.session import SessionLocal
from app.Services.compatibility.compatibility_service import CompatibilityService
from app.Services.recommendations.engine import (
    NoSolutionError,
    RecommendationEngine,
    category_of,
    components_for,
    gpu_vendor,
    storage_is_nvme,
)
from app.Services.recommendations.profiles import PROFILES
from tests.recommendation_catalog import seed_products

CATALOG = seed_products()
SERVICE = CompatibilityService()
BUDGETS = range(300, 5001, 100)


def assert_meets_profile(profile, items):
    parts = {category_of(p): p for p in items}
    for required in ("cpu", "placa_madre", "ram", "almacenamiento", "fuente"):
        assert required in parts, (profile.key, required)
    cpu = parts["cpu"]
    if profile.gpu_required or not cpu.specs.get("integrated_graphics"):
        assert "gpu" in parts, (profile.key, "gpu")
    if "gpu" not in parts:
        assert cpu.specs["integrated_graphics"]
    if "refrigeracion" not in parts:
        assert cpu.specs.get("cooler_included") and cpu.specs["tdp_w"] <= 65
    assert cpu.specs["cores"] >= profile.cpu_min_cores
    ram = parts["ram"].specs["total_capacity_gb"]
    assert ram >= profile.ram_min_gb and (profile.ram_max_gb is None or ram <= profile.ram_max_gb)
    assert parts["almacenamiento"].specs["capacity_gb"] >= profile.storage_min_gb
    if profile.storage_nvme:
        assert storage_is_nvme(parts["almacenamiento"].specs)
    if "gpu" in parts:
        assert parts["gpu"].specs["vram_gb"] >= profile.gpu_min_vram_gb
        if profile.gpu_brands:
            assert gpu_vendor(parts["gpu"]) in profile.gpu_brands
    # RN-007: fuente ≥ consumo estimado × 1,3
    gpu_w = parts["gpu"].specs["board_power_w"] if "gpu" in parts else 0
    assert parts["fuente"].specs["wattage_w"] >= (cpu.specs["tdp_w"] + gpu_w + 60) * 1.3


@pytest.mark.parametrize("profile_key", list(PROFILES))
def test_exhaustive_profiles_and_budgets(profile_key):
    profile = PROFILES[profile_key]
    engine = RecommendationEngine(CATALOG)
    minimum = engine.min_viable(profile)
    assert minimum is not None  # existe solución con el catálogo semilla
    for budget in BUDGETS:
        if budget < minimum:
            with pytest.raises(NoSolutionError) as error:
                engine.recommend(profile, budget)
            assert error.value.min_viable == minimum
            continue
        options = engine.recommend(profile, budget)
        assert 1 <= len(options) <= 3
        assert len({tuple(sorted(p.id for p in o.items)) for o in options}) == len(options)
        for option in options:
            assert option.total <= budget
            assert option.total == pytest.approx(sum(float(p.price) for p in option.items))
            assert_meets_profile(profile, option.items)
            # Diagnóstico con el servicio real, independiente del memo del motor
            result = SERVICE.evaluate(components_for(option.items))
            assert result.status in ("compatible", "warning"), (profile_key, budget, result.summary)
            assert result.incompatible_count == 0 and result.indeterminate_count == 0


def test_min_viable_is_the_cheapest_valid_build():
    engine = RecommendationEngine(CATALOG)
    profile = PROFILES["gaming"]
    minimum = engine.min_viable(profile)
    assert engine.recommend(profile, minimum)[0].total == minimum
    with pytest.raises(NoSolutionError):
        engine.recommend(profile, minimum - 1)


def test_brand_preferences():
    engine = RecommendationEngine(CATALOG)
    for cpu_brand, gpu_brand in (("AMD", "NVIDIA"), ("Intel", "AMD"), ("AMD", "AMD"), ("Intel", "Intel")):
        for option in engine.recommend(PROFILES["gaming"], 1500, cpu_brand, gpu_brand):
            parts = {category_of(p): p for p in option.items}
            assert parts["cpu"].brand == cpu_brand
            assert gpu_vendor(parts["gpu"]) == gpu_brand


def test_profiles_without_gpu_use_integrated_graphics():
    engine = RecommendationEngine(CATALOG)
    seen_without_gpu = False
    for key in ("oficina", "estudio", "programacion"):
        for budget in (600, 900, 1500):
            for option in engine.recommend(PROFILES[key], budget):
                parts = {category_of(p): p for p in option.items}
                # GPU solo si la CPU no tiene gráficos integrados (y entonces, de entrada)
                assert ("gpu" in parts) == (not parts["cpu"].specs["integrated_graphics"])
                if "gpu" in parts and PROFILES[key].entry_gpu_max_tier:
                    assert parts["gpu"].specs["performance_tier"] <= PROFILES[key].entry_gpu_max_tier
                seen_without_gpu |= "gpu" not in parts
    assert seen_without_gpu


def test_ai_profile_only_uses_nvidia():
    engine = RecommendationEngine(CATALOG)
    for option in engine.recommend(PROFILES["ia"], 2500):
        assert gpu_vendor({category_of(p): p for p in option.items}["gpu"]) == "NVIDIA"
    with pytest.raises(NoSolutionError):
        engine.recommend(PROFILES["ia"], 2500, gpu_brand="AMD")


def test_deterministic():
    first = [[p.id for p in o.items] for o in RecommendationEngine(CATALOG).recommend(PROFILES["streaming"], 1700)]
    second = [[p.id for p in o.items] for o in RecommendationEngine(list(reversed(CATALOG))).recommend(PROFILES["streaming"], 1700)]
    assert first == second


def test_performance_with_1000_products():
    catalog = seed_products(copies=7)  # 1.078 productos
    assert len(catalog) >= 1000
    start = time.perf_counter()
    engine = RecommendationEngine(catalog)
    engine.recommend(PROFILES["gaming"], 1800)
    assert time.perf_counter() - start <= 3.0


# API


@pytest.fixture(scope="module")
def seeded(client):
    with SessionLocal() as db:
        load_seed(db, load_catalog())


def test_api_profiles_include_min_budget(client, seeded):
    profiles = client.get("/api/recommendations/perfiles").json()
    assert [p["key"] for p in profiles] == list(PROFILES)
    assert all(p["presupuesto_minimo_usd"] and p["nombre"] and p["icono"] for p in profiles)


def test_api_recommendation_shape(client, seeded):
    response = client.post("/api/recommendations", json={"perfil": "gaming", "presupuesto_usd": 1200})
    assert response.status_code == 200, response.text
    body = response.json()
    main = body["opciones"][0]
    assert main["tipo"] == "principal" and main["total"] <= 1200
    assert main["compatibilidad"]["status"] in ("compatible", "warning")
    assert {item["product_id"] for item in main["items"]} == {p["id"] for p in main["productos"]}
    assert 2 <= len(main["por_que"]) <= 3
    assert main["resumen"].startswith("Generado para Gaming · Presupuesto USD 1.200 · Total USD")
    for warning in main["advertencias"]:
        assert warning["explicacion"]


def test_api_items_match_builder_compatibility(client, seeded, make_user):
    _, headers = make_user()
    main = client.post("/api/recommendations", json={"perfil": "edicion_video", "presupuesto_usd": 2000}).json()["opciones"][0]
    result = client.post("/api/builds/compatibility", json={"items": main["items"]}, headers=headers).json()
    assert result["status"] == main["compatibilidad"]["status"]


def test_api_insufficient_budget_and_rn008(client, seeded):
    too_low = client.post("/api/recommendations", json={"perfil": "diseno_3d", "presupuesto_usd": 400})
    assert too_low.status_code == 422
    body = too_low.json()
    assert body["presupuesto_minimo_usd"] > 400
    assert body["detail"].startswith("Para Diseño 3D / render, el ensamble compatible más económico")

    rn008 = client.post("/api/recommendations", json={"perfil": "gaming", "presupuesto_usd": 250})
    assert rn008.status_code == 422 and "RN-008" in rn008.json()["detail"]


def test_api_validation(client):
    assert client.post("/api/recommendations", json={"perfil": "nada", "presupuesto_usd": 900}).status_code == 404
    assert client.post("/api/recommendations", json={"perfil": "gaming", "presupuesto_usd": 900, "marca_cpu": "ARM"}).status_code == 422
