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


# Modelos sin imagen oficial descargable (ver la búsqueda documentada en las notas del equipo):
# Intel no publica foto por modelo, AMD retiró las páginas del 5600/5700X, la RTX 4060 no tiene
# Founders Edition, Kingston bloquea las descargas, y Crucial y EVGA retiraron esas páginas.
SIN_IMAGEN_OFICIAL = {
    "AMD Ryzen 5 5600",
    "AMD Ryzen 7 5700X",
    "Intel Core i5-12400F",
    "Intel Core i5-13400F",
    "Intel Core i5-14400F",
    "Intel Core i5-14600K",
    "Intel Core i7-14700K",
    "Intel Core Ultra 5 245K",
    "Intel Core Ultra 7 265K",
    "NVIDIA GeForce RTX 4060 Founders Edition",
    "Kingston NV3 1TB (SNV3S/1000G)",
    "Kingston FURY Renegade 2TB (SFYRD/2000G)",
    "Crucial MX500 1TB (CT1000MX500SSD1)",
    "EVGA SuperNOVA 850 G7",
}


def test_seed_products_use_their_own_official_image():
    """Falla si un producto del catálogo semilla queda con la ilustración de respaldo sin estar justificado."""
    rows = list(csv.DictReader((SEED / "imagenes" / "control_imagenes.csv").open(encoding="utf-8")))
    respaldo = {row["producto"] for row in rows if row["estado"] != "oficial"}
    assert respaldo == SIN_IMAGEN_OFICIAL
    for row in rows:
        if row["estado"] != "oficial":
            continue
        path = images_dir() / row["archivo"]
        assert is_webp(path) and path.stat().st_size < 80 * 1024, row["archivo"]
        assert row["url_origen"].startswith("https://"), row["producto"]
        assert row["fuente"] and "uso académico" in row["licencia"] and row["fecha_consulta"], row["producto"]
