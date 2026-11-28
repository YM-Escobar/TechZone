from datetime import datetime

from pydantic import BaseModel

from app.Schema.build_schema import BuildOut
from app.Schema.common_schema import ORMModel
from app.Schema.product_schema import ProductOut


class FavoriteCreate(BaseModel):
    product_id: int | None = None
    build_id: int | None = None


class FavoriteOut(ORMModel):
    id: int
    product: ProductOut | None
    build: BuildOut | None
    created_at: datetime


class FavoriteIds(BaseModel):
    product_ids: list[int]
    build_ids: list[int]
