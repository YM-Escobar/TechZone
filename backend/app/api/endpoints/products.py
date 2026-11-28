from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, UploadFile, status

from app.api.deps import AdminUser, DbSession, OptionalUser, PaginationDep, read_upload
from app.Models.product import ProductCategory
from app.Schema.common_schema import Page
from app.Schema.product_schema import (
    EligibilityPreview,
    EligibilityRequest,
    ProductCreate,
    ProductOut,
    ProductUpdate,
)
from app.Services.product_eligibility.eligibility import is_product_builder_eligible
from app.Services.products import ProductService

router = APIRouter(prefix="/products", tags=["productos"])


def get_service(db: DbSession) -> ProductService:
    return ProductService(db)


Service = Annotated[ProductService, Depends(get_service)]


@router.get("", response_model=Page[ProductOut])
def list_products(
    viewer: OptionalUser,
    service: Service,
    page: PaginationDep,
    search: str | None = None,
    category: ProductCategory | None = None,
    brand: str | None = None,
    min_price: Decimal | None = None,
    max_price: Decimal | None = None,
    include_inactive: bool = False,
    is_builder_eligible: bool | None = None,
):
    return service.list(
        viewer, page.skip, page.limit, search=search, category=category, brand=brand,
        min_price=min_price, max_price=max_price, include_inactive=include_inactive,
        is_builder_eligible=is_builder_eligible,
    )


@router.post("/eligibility", response_model=EligibilityPreview)
def preview_eligibility(data: EligibilityRequest, _: AdminUser):
    """Vista previa: si un producto con esa categoría y specs podría usarse en el Builder."""
    return EligibilityPreview(eligible=is_product_builder_eligible(data.category, data.specs))


@router.get("/{product_id}", response_model=ProductOut)
def read_product(product_id: int, viewer: OptionalUser, service: Service):
    return service.get(product_id, viewer)


@router.post("", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def create_product(data: ProductCreate, admin: AdminUser, service: Service):
    return service.create(data, actor=admin)


@router.patch("/{product_id}", response_model=ProductOut)
def update_product(product_id: int, data: ProductUpdate, admin: AdminUser, service: Service):
    return service.update(product_id, data, actor=admin)


@router.put("/{product_id}/image", response_model=ProductOut)
def upload_product_image(product_id: int, file: UploadFile, _: AdminUser, service: Service):
    return service.set_image(product_id, read_upload(file))


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_product(product_id: int, admin: AdminUser, service: Service):
    service.delete(product_id, actor=admin)
