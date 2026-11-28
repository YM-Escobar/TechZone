from typing import Annotated, Literal

from fastapi import APIRouter, Depends, status

from app.api.deps import CurrentUser, DbSession
from app.Schema.favorite_schema import FavoriteCreate, FavoriteIds, FavoriteOut
from app.Services.favorites import FavoriteService

router = APIRouter(prefix="/favorites", tags=["favoritos"])


def get_service(db: DbSession) -> FavoriteService:
    return FavoriteService(db)


Service = Annotated[FavoriteService, Depends(get_service)]


@router.get("", response_model=list[FavoriteOut])
def list_favorites(user: CurrentUser, service: Service, type: Literal["product", "build"] | None = None):
    return service.list(user, type)


@router.get("/ids", response_model=FavoriteIds)
def favorite_ids(user: CurrentUser, service: Service):
    """IDs marcados como favoritos, para pintar los corazones sin cargar todo."""
    return service.ids(user)


@router.post("", response_model=FavoriteOut, status_code=status.HTTP_201_CREATED)
def add_favorite(data: FavoriteCreate, user: CurrentUser, service: Service):
    """Con `product_id` o `build_id` (solo uno). Si ya existe, devuelve el mismo favorito."""
    return service.add(user, data)


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def remove_favorite_by_target(
    user: CurrentUser, service: Service, product_id: int | None = None, build_id: int | None = None,
):
    service.remove_target(user, product_id, build_id)


@router.delete("/{favorite_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_favorite(favorite_id: int, user: CurrentUser, service: Service):
    service.remove(user, favorite_id)
