
from __future__ import annotations
from decimal import Decimal
from sqlalchemy.orm import Session
from app.core.exceptions import ConflictError, NotFoundError
from app.Models.product import Product, ProductCategory
from app.Models.user import User
from app.Repository.product_repository import ProductRepository
from app.Schema.common_schema import PageResult, update_data
from app.Schema.product_schema import ProductCreate, ProductUpdate
from app.Services import storage
from app.Services.audit import AuditService
from app.Services.product_eligibility.eligibility import (
    is_product_builder_eligible,
)


class ProductService:
    def __init__(self, db: Session):
        self.products = ProductRepository(db)
        self.audit = AuditService(db)

    def list(
        self,
        viewer: User | None,
        skip: int,
        limit: int,
        search: str | None = None,
        category: ProductCategory | None = None,
        brand: str | None = None,
        min_price: Decimal | None = None,
        max_price: Decimal | None = None,
        include_inactive: bool = False,
        is_builder_eligible: bool | None = None,
    ) -> PageResult[Product]:
        
        only_active = not (
            include_inactive and viewer is not None and viewer.is_admin
        )

        # Obtiene los productos aplicando los filtros y la paginación.
        items, total = self.products.list(
            skip,
            limit,
            search=search,
            category=category,
            brand=brand,
            min_price=min_price,
            max_price=max_price,
            only_active=only_active,
            is_builder_eligible=is_builder_eligible,
        )
        
        return PageResult(items, total, skip, limit)

    def get(self, product_id: int, viewer: User | None = None) -> Product:

        product = self.products.get(product_id)

        if product is None or (
            not product.is_active and not (viewer and viewer.is_admin)
        ):
            raise NotFoundError("Producto no encontrado")

        return product

    def create(self, data: ProductCreate, actor: User | None = None) -> Product:

        product_data = data.model_dump()

        product_data["is_builder_eligible"] = is_product_builder_eligible(
            product_data["category"],
            product_data["specs"],
        )

        product = self.products.add(Product(**product_data))
        if actor is not None:
            self.audit.record("product_create", actor, "product", product.id, {"name": product.name})
        return product

    def update(self, product_id: int, data: ProductUpdate, actor: User | None = None) -> Product:

        product = self._get_any(product_id)

        changes = update_data(data, {"description", "image_url", "purchase_url"})

        if "image_url" in changes and changes["image_url"] != product.image_url:
            storage.delete_image(product.image_url)

        for field, value in changes.items():
            setattr(product, field, value)

        product.is_builder_eligible = is_product_builder_eligible(
            product.category,
            product.specs,
        )

        product = self.products.save(product)
        if actor is not None:
            self.audit.record("product_update", actor, "product", product.id, {"fields": sorted(changes)})
        return product

    def set_image(self, product_id: int, content: bytes) -> Product:

        product = self._get_any(product_id)

        new_url = storage.save_image(content, "products")

        storage.delete_image(product.image_url)

        product.image_url = new_url

        return self.products.save(product)

    def delete(self, product_id: int, actor: User | None = None) -> None:

        product = self._get_any(product_id)

        if self.products.is_used_in_builds(product_id):
            raise ConflictError(
                "El producto se usa en una o más builds; "
                "desactívalo en lugar de eliminarlo"
            )

        image_url = product.image_url

        name = product.name
        self.products.delete(product)

        storage.delete_image(image_url)
        if actor is not None:
            self.audit.record("product_delete", actor, "product", product_id, {"name": name})

    def _get_any(self, product_id: int) -> Product:

        product = self.products.get(product_id)

        if product is None:
            raise NotFoundError("Producto no encontrado")

        return product
