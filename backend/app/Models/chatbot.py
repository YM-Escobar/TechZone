from datetime import datetime
from typing import Any

from sqlalchemy import JSON, Boolean, DateTime, Float, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class FaqEntry(Base):
    """Entrada de la base de conocimiento del asistente (sin IA)."""

    __tablename__ = "faq_entries"

    id: Mapped[int] = mapped_column(primary_key=True)
    category: Mapped[str] = mapped_column(String(60), index=True)
    question: Mapped[str] = mapped_column(String(255), unique=True)
    variants: Mapped[list[str]] = mapped_column(JSON, default=list)
    keywords: Mapped[list[str]] = mapped_column(JSON, default=list)
    # Markdown limitado: **negrita**, listas con «- » y enlaces [texto](/ruta)
    answer: Mapped[str] = mapped_column(Text)
    # Botones de acción: [{"label": "Ir al Builder", "href": "/builder"}]
    actions: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    order: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class ChatUnanswered(Base):
    """Pregunta sin respuesta, guardada de forma anónima (sin usuario ni IP)."""

    __tablename__ = "chat_unanswered"

    id: Mapped[int] = mapped_column(primary_key=True)
    text: Mapped[str] = mapped_column(String(300))
    score: Mapped[float] = mapped_column(Float, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)


class RateLimitWindow(Base):
    """Contador de peticiones por clave (p. ej. «chatbot:IP») en ventanas fijas. Vive en la base, no en memoria."""

    __tablename__ = "rate_limits"
    __table_args__ = (UniqueConstraint("key", "window_start", name="uq_rate_limits_key_window"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    key: Mapped[str] = mapped_column(String(120), index=True)
    # Inicio de la ventana en segundos Unix (entero: igual en PostgreSQL y SQLite)
    window_start: Mapped[int] = mapped_column(Integer, index=True)
    count: Mapped[int] = mapped_column(Integer, default=0)
