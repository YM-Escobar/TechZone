"""Asigna image_url a los productos del catálogo con las imágenes estáticas del frontend (idempotente).

Uso (desde backend/):
    python -m app.db.seed_images                 # asigna
    python -m app.db.seed_images --dry-run       # solo informa
    python -m app.db.seed_images --only gpu      # una categoría
Con Docker: docker compose exec backend python -m app.db.seed_images

Para cada producto busca frontend/public/img/productos/<categoria>/<slug>.webp, valida que exista y que su firma
de bytes sea WebP, y guarda image_url=/img/productos/<categoria>/<slug>.webp con ProductService (sin SQL directo).
No reemplaza imágenes subidas por un admin (/uploads/... o URLs absolutas) salvo con --force.
"""
import argparse
import re
import sys
import unicodedata
from pathlib import Path

from sqlalchemy import select

from app.core.config import settings
from app.db.session import SessionLocal
from app.Models.product import Product, ProductCategory
from app.Schema.product_schema import ProductUpdate
from app.Services.products import ProductService

CATALOG_CATEGORIES = ("cpu", "placa_madre", "ram", "gpu", "almacenamiento", "fuente", "refrigeracion")
URL_PREFIX = "/img/productos"


def slugify(name: str) -> str:
    """«AMD Ryzen 5 7600X» → «amd-ryzen-5-7600x». Igual que el script que genera las imágenes."""
    text = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")[:120]


def images_dir() -> Path:
    if settings.SEED_IMAGES_DIR:
        return Path(settings.SEED_IMAGES_DIR)
    return Path(__file__).resolve().parents[3] / "frontend" / "public" / "img" / "productos"


def is_webp(path: Path) -> bool:
    with path.open("rb") as file:
        header = file.read(12)
    return header[:4] == b"RIFF" and header[8:12] == b"WEBP"


def seed_images(db, root: Path, only: str | None = None, dry_run: bool = False, force: bool = False) -> dict[str, int]:
    stats = {"creados": 0, "actualizados": 0, "sin_cambios": 0, "sin_imagen": 0, "omitidos": 0, "errores": 0}
    service = ProductService(db)
    stmt = select(Product).where(Product.category.in_([ProductCategory(c) for c in CATALOG_CATEGORIES]))
    if only:
        stmt = stmt.where(Product.category == ProductCategory(only))
    for product in db.scalars(stmt.order_by(Product.id)):
        category = getattr(product.category, "value", product.category)
        relative = f"{category}/{slugify(product.name)}.webp"
        file = root / relative
        if not file.is_file():
            stats["sin_imagen"] += 1
            continue
        if not is_webp(file):
            print(f"  ERROR firma no WebP: {relative}", file=sys.stderr)
            stats["errores"] += 1
            continue
        url = f"{URL_PREFIX}/{relative}"
        current = product.image_url
        if current == url:
            stats["sin_cambios"] += 1
            continue
        if current and not current.startswith(URL_PREFIX) and not force:
            stats["omitidos"] += 1  # imagen subida por un admin: se respeta
            continue
        stats["actualizados" if current else "creados"] += 1
        if not dry_run:
            service.update(product.id, ProductUpdate(image_url=url))
    return stats


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Asigna las imágenes estáticas del catálogo")
    parser.add_argument("--dry-run", action="store_true", help="Solo informa, no escribe")
    parser.add_argument("--only", choices=CATALOG_CATEGORIES, help="Solo una categoría")
    parser.add_argument("--force", action="store_true", help="Reemplaza también imágenes subidas por un admin")
    args = parser.parse_args(argv)
    root = images_dir()
    if not root.is_dir():
        print(f"No existe la carpeta de imágenes: {root} (configura SEED_IMAGES_DIR)", file=sys.stderr)
        return 1
    with SessionLocal() as db:
        stats = seed_images(db, root, only=args.only, dry_run=args.dry_run, force=args.force)
    print(("Simulación: " if args.dry_run else "Listo: ") + str(stats))
    return 1 if stats["errores"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
