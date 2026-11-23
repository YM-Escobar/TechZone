"""Catálogo semilla en memoria (sin base de datos) para probar el motor de recomendación."""
import json
from dataclasses import dataclass, field
from decimal import Decimal
from pathlib import Path
from typing import Any

from app.Services.product_eligibility.eligibility import is_product_builder_eligible

SEED_DIR = Path(__file__).resolve().parents[1] / "seed" / "productos"
CATEGORIES = ("cpu", "placa_madre", "ram", "gpu", "almacenamiento", "fuente", "refrigeracion")


@dataclass
class FakeProduct:
    id: int
    name: str
    brand: str
    category: str
    price: Decimal
    stock: int
    specs: dict[str, Any] = field(default_factory=dict)
    is_active: bool = True
    is_builder_eligible: bool = True
    description: str | None = None
    image_url: str | None = None


def seed_products(copies: int = 1) -> list[FakeProduct]:
    """Productos del seed. Con copies > 1 se repiten con precios ligeramente distintos (prueba de carga)."""
    products: list[FakeProduct] = []
    next_id = 1
    for copy in range(copies):
        for category in CATEGORIES:
            for raw in json.loads((SEED_DIR / f"{category}.json").read_text(encoding="utf-8")):
                price = Decimal(str(raw["price"])) + Decimal(copy * 3)
                products.append(FakeProduct(
                    id=next_id, name=raw["name"], brand=raw["brand"], category=category, price=price,
                    stock=raw["stock"], specs=raw["specs"],
                    is_builder_eligible=is_product_builder_eligible(category, raw["specs"]),
                ))
                next_id += 1
    return products
