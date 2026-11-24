from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.Schema.common_schema import ORMModel
from app.Schema.product_schema import ProductOut


class ChatRequest(BaseModel):
    mensaje: str = Field(min_length=1, max_length=500)
    contexto_ruta: str | None = Field(default=None, max_length=200)


class ChatLink(BaseModel):
    label: str = Field(min_length=1, max_length=80)
    href: str = Field(min_length=1, max_length=300)

    @field_validator("href")
    @classmethod
    def internal_or_mailto(cls, value: str) -> str:
        # Solo rutas internas o mailto: el widget no debe enlazar a sitios externos
        if not (value.startswith("/") and not value.startswith("//")) and not value.startswith("mailto:"):
            raise ValueError("Los enlaces deben ser rutas internas (/…) o mailto:")
        return value


class ChatResponse(BaseModel):
    tipo: Literal["respuesta", "sugerencias", "fallback", "producto", "compatibilidad", "aclaracion", "recomendacion"]
    respuesta: str
    enlaces: list[ChatLink]
    sugerencias: list[str]
    productos: list[ProductOut] = []


class FaqEntryIn(BaseModel):
    category: str = Field(min_length=2, max_length=60)
    question: str = Field(min_length=3, max_length=255)
    variants: list[str] = Field(default_factory=list, max_length=30)
    keywords: list[str] = Field(default_factory=list, max_length=30)
    answer: str = Field(min_length=3, max_length=4000)
    actions: list[ChatLink] = Field(default_factory=list, max_length=4)
    is_active: bool = True
    order: int = 0


class FaqEntryUpdate(BaseModel):
    category: str | None = Field(default=None, min_length=2, max_length=60)
    question: str | None = Field(default=None, min_length=3, max_length=255)
    variants: list[str] | None = Field(default=None, max_length=30)
    keywords: list[str] | None = Field(default=None, max_length=30)
    answer: str | None = Field(default=None, min_length=3, max_length=4000)
    actions: list[ChatLink] | None = Field(default=None, max_length=4)
    is_active: bool | None = None
    order: int | None = None


class FaqEntryOut(ORMModel):
    id: int
    category: str
    question: str
    variants: list[str]
    keywords: list[str]
    answer: str
    actions: list[ChatLink]
    is_active: bool
    order: int
    created_at: datetime
    updated_at: datetime


class UnansweredOut(ORMModel):
    id: int
    text: str
    score: float
    created_at: datetime
