from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import func, select

from app.api.deps import DbSession
from app.Models.community import Post
from app.Models.product import Product
from app.Services.compatibility.rule_catalog import RULE_IDS
from app.Services.recommendations.profiles import PROFILES

router = APIRouter(tags=["público"])


class PublicStats(BaseModel):
    productos: int
    categorias: int
    reglas: int
    perfiles: int
    temas: int


@router.get("/stats/public", response_model=PublicStats)
def public_stats(db: DbSession):
    """Indicadores reales para la página de inicio (sin datos personales)."""
    active = Product.is_active.is_(True)
    return PublicStats(
        productos=db.scalar(select(func.count()).select_from(Product).where(active)) or 0,
        categorias=db.scalar(select(func.count(func.distinct(Product.category))).where(active)) or 0,
        reglas=len(RULE_IDS),
        perfiles=len(PROFILES),
        temas=db.scalar(select(func.count()).select_from(Post)) or 0,
    )
