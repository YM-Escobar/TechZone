"""Seed de imágenes del catálogo: archivos estáticos del frontend, CSV de control e image_url idempotente."""
import csv
import json
from pathlib import Path

from sqlalchemy import select

from app.db.seed_images import CATALOG_CATEGORIES, images_dir, is_webp, seed_images, slugify
from app.db.seed_products import load_catalog, seed_products
from app.db.session import SessionLocal
from app.Models.product import Product

SEED = Path(__file__).resolve().parents[1] / "seed"


def test_slugify():
    assert slugify("AMD Ryzen 5 7600X") == "amd-ryzen-5-7600x"
    assert slugify("WD_BLACK SN850X 1TB (WDS100T2X0E)") == "wd-black-sn850x-1tb-wds100t2x0e"
    assert slugify("Ñandú «Pro» 2·0") == "nandu-pro-20"


def test_every_seed_product_has_a_valid_image_and_csv_row():
    root = images_dir()
    rows = {row["archivo"]: row for row in csv.DictReader((SEED / "imagenes" / "control_imagenes.csv").open(encoding="utf-8"))}
    for category in CATALOG_CATEGORIES:
        for product in json.loads((SEED / "productos" / f"{category}.json").read_text(encoding="utf-8")):
            relative = f"{category}/{slugify(product['name'])}.webp"
            path = root / relative
            assert path.is_file(), relative
            assert is_webp(path) and path.stat().st_size <= 150 * 1024, relative
            row = rows[relative]
            assert row["producto"] == product["name"] and row["licencia"] and row["estado"]
    assert set(rows) and len(rows) == 154


def test_seed_images_is_idempotent_and_respects_uploads(client, tmp_path):
    with SessionLocal() as db:
        seed_products(db, load_catalog())
        target = db.scalar(select(Product).where(Product.name == "AMD Ryzen 5 7600"))
        target.image_url = "/uploads/products/subida-por-admin.png"
        db.commit()

        dry = seed_images(db, images_dir(), dry_run=True)
        assert dry["creados"] + dry["actualizados"] + dry["sin_cambios"] >= 150 and dry["errores"] == 0
        assert db.scalar(select(Product).where(Product.name == "AMD Ryzen 7 7700X")).image_url is None

        first = seed_images(db, images_dir())
        assert first["omitidos"] >= 1
        again = seed_images(db, images_dir())
        assert again["creados"] == again["actualizados"] == 0 and again["sin_cambios"] >= 150
        product = db.scalar(select(Product).where(Product.name == "AMD Ryzen 7 7700X"))
        assert product.image_url == "/img/productos/cpu/amd-ryzen-7-7700x.webp"
        assert db.scalar(select(Product).where(Product.name == "AMD Ryzen 5 7600")).image_url.startswith("/uploads/")

        only = seed_images(db, images_dir(), only="gpu", force=True)
        assert only["sin_cambios"] == 21

        # Firma inválida → error, sin escribir
        fake = tmp_path / "cpu"
        fake.mkdir()
        (fake / "amd-ryzen-9-9950x.webp").write_bytes(b"no es webp")
        broken = seed_images(db, tmp_path, only="cpu", dry_run=True)
        assert broken["errores"] == 1 and broken["sin_imagen"] >= 20
