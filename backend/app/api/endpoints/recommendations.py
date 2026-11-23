from fastapi import APIRouter

from app.api.deps import DbSession
from app.Schema.recommendation_schema import ProfileOut, RecommendationRequest, RecommendationResponse
from app.Services.recommendations.service import RecommendationService

router = APIRouter(prefix="/recommendations", tags=["recomendador"])


@router.get("/perfiles", response_model=list[ProfileOut])
def list_profiles(db: DbSession):
    """Perfiles de uso con el presupuesto mínimo viable calculado con el catálogo actual."""
    return RecommendationService(db).list_profiles()


@router.post(
    "",
    response_model=RecommendationResponse,
    responses={422: {"description": "Sin ensamble posible: incluye `presupuesto_minimo_usd`"}},
)
def recommend(data: RecommendationRequest, db: DbSession):
    """Ensamble 100 % compatible para el perfil sin pasar el presupuesto, con hasta 2 alternativas."""
    return RecommendationService(db).recommend(data.perfil, data.presupuesto_usd, data.marca_cpu, data.marca_gpu)
