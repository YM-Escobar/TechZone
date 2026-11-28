from fastapi import APIRouter

from app.api.endpoints import (
    admin, advisory, auth, builds, chatbot, community, favorites, products, public, recommendations, users,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(admin.router)
api_router.include_router(products.router)
api_router.include_router(builds.router)
api_router.include_router(community.router, prefix="/forum")
api_router.include_router(advisory.router)
api_router.include_router(recommendations.router)
api_router.include_router(favorites.router)
api_router.include_router(chatbot.router)
api_router.include_router(public.router)
