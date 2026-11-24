from typing import Annotated

from fastapi import APIRouter, Depends, status

from app.api.deps import AdminUser, DbSession, PaginationDep
from app.Schema.chatbot_schema import (
    ChatRequest,
    ChatResponse,
    FaqEntryIn,
    FaqEntryOut,
    FaqEntryUpdate,
    UnansweredOut,
)
from app.Schema.common_schema import Page
from app.Services.chatbot.service import ChatbotService

router = APIRouter(tags=["chatbot"])


def get_service(db: DbSession) -> ChatbotService:
    return ChatbotService(db)


Service = Annotated[ChatbotService, Depends(get_service)]


@router.post("/chatbot/ask", response_model=ChatResponse)
def ask(data: ChatRequest, service: Service):
    """Asistente de preguntas frecuentes sin IA. Límite de peticiones por IP (429 al superarlo)."""
    return service.ask(data.mensaje, data.contexto_ruta)


@router.get("/chatbot/sugerencias", response_model=list[str])
def suggestions(service: Service, ruta: str | None = None):
    return service.suggestions(ruta)


# Administración de la base de conocimiento


@router.get("/admin/faq", response_model=Page[FaqEntryOut])
def list_faq(_: AdminUser, service: Service, page: PaginationDep, search: str | None = None, category: str | None = None):
    return service.list_entries(page.skip, page.limit, search=search, category=category)


@router.get("/admin/faq/categories", response_model=list[str])
def faq_categories(_: AdminUser, service: Service):
    return service.categories()


@router.post("/admin/faq", response_model=FaqEntryOut, status_code=status.HTTP_201_CREATED)
def create_faq(data: FaqEntryIn, _: AdminUser, service: Service):
    return service.create_entry(data)


@router.patch("/admin/faq/{entry_id}", response_model=FaqEntryOut)
def update_faq(entry_id: int, data: FaqEntryUpdate, _: AdminUser, service: Service):
    return service.update_entry(entry_id, data)


@router.delete("/admin/faq/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_faq(entry_id: int, _: AdminUser, service: Service):
    service.delete_entry(entry_id)


@router.get("/admin/faq/unanswered", response_model=Page[UnansweredOut])
def list_unanswered(_: AdminUser, service: Service, page: PaginationDep):
    return service.list_unanswered(page.skip, page.limit)


@router.delete("/admin/faq/unanswered/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_unanswered(item_id: int, _: AdminUser, service: Service):
    service.delete_unanswered(item_id)
