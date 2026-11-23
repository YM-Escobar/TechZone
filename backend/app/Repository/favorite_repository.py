from __future__ import annotations

from sqlalchemy import select

from app.Models.favorite import Favorite
from app.Repository.base_repository import BaseRepository


class FavoriteRepository(BaseRepository[Favorite]):
    model = Favorite

    def list_by_user(self, user_id: int, kind: str | None = None) -> list[Favorite]:
        stmt = select(Favorite).where(Favorite.user_id == user_id).order_by(Favorite.created_at.desc(), Favorite.id.desc())
        if kind == "product":
            stmt = stmt.where(Favorite.product_id.is_not(None))
        elif kind == "build":
            stmt = stmt.where(Favorite.build_id.is_not(None))
        return list(self.db.scalars(stmt))

    def find(self, user_id: int, product_id: int | None = None, build_id: int | None = None) -> Favorite | None:
        stmt = select(Favorite).where(Favorite.user_id == user_id)
        stmt = stmt.where(Favorite.product_id == product_id) if product_id else stmt.where(Favorite.build_id == build_id)
        return self.db.scalar(stmt)
