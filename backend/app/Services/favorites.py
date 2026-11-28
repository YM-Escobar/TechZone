from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError, NotFoundError
from app.Models.favorite import Favorite
from app.Models.user import User
from app.Repository.favorite_repository import FavoriteRepository
from app.Schema.favorite_schema import FavoriteCreate
from app.Services.builds import BuildService
from app.Services.products import ProductService


class FavoriteService:
    def __init__(self, db: Session):
        self.favorites = FavoriteRepository(db)
        self.products = ProductService(db)
        self.builds = BuildService(db)

    def list(self, user: User, kind: str | None = None) -> list[Favorite]:
        items = self.favorites.list_by_user(user.id, kind)
        # Oculta favoritos que el usuario ya no puede ver (producto inactivo o build que dejó de ser pública)
        return [f for f in items if self._visible(f, user)]

    def ids(self, user: User) -> dict[str, list[int]]:
        items = self.favorites.list_by_user(user.id)
        return {
            "product_ids": [f.product_id for f in items if f.product_id],
            "build_ids": [f.build_id for f in items if f.build_id],
        }

    def add(self, user: User, data: FavoriteCreate) -> Favorite:
        if (data.product_id is None) == (data.build_id is None):
            raise BadRequestError("Indica un producto o una build (solo uno)")
        if data.product_id is not None:
            self.products.get(data.product_id, user)
        else:
            self.builds.get(data.build_id, user)
        existing = self.favorites.find(user.id, data.product_id, data.build_id)
        if existing is not None:
            return existing
        return self.favorites.add(Favorite(user_id=user.id, product_id=data.product_id, build_id=data.build_id))

    def remove(self, user: User, favorite_id: int) -> None:
        favorite = self.favorites.get(favorite_id)
        if favorite is None or favorite.user_id != user.id:
            raise NotFoundError("Favorito no encontrado")
        self.favorites.delete(favorite)

    def remove_target(self, user: User, product_id: int | None, build_id: int | None) -> None:
        if (product_id is None) == (build_id is None):
            raise BadRequestError("Indica un producto o una build (solo uno)")
        favorite = self.favorites.find(user.id, product_id, build_id)
        if favorite is None:
            raise NotFoundError("Favorito no encontrado")
        self.favorites.delete(favorite)

    def _visible(self, favorite: Favorite, user: User) -> bool:
        if favorite.product is not None:
            return favorite.product.is_active or user.is_admin
        build = favorite.build
        return build is not None and (build.is_public or build.user_id == user.id or user.is_staff)
