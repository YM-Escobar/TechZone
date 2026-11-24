"""Asistente de preguntas frecuentes determinista (sin LLM ni servicios externos)."""
from __future__ import annotations

from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import ConflictError, NotFoundError
from app.core.request_context import current_ip
from app.Models.chatbot import ChatUnanswered, FaqEntry
from app.Models.product import Product
from app.Schema.common_schema import PageResult, update_data
from app.Services.chatbot import intents
from app.Services.chatbot.matcher import rank
from app.Services.compatibility.compatibility_input import build_compatibility_components
from app.Services.compatibility.compatibility_service import CompatibilityService
from app.Services.rate_limit import RateLimiter
from app.Schema.build_schema import BuildItemIn

SUPPORT_EMAIL = "techzone.soporte1@gmail.com"
FALLBACK_LINKS = [
    {"label": "Pedir una asesoría", "href": "/asesorias"},
    {"label": "Escribir a soporte", "href": f"mailto:{SUPPORT_EMAIL}"},
]

# Sugerencias por página (prefijo de la ruta)
ROUTE_SUGGESTIONS: list[tuple[str, list[str]]] = [
    ("/builder", ["¿Qué es el socket?", "¿Cuánta fuente necesito?", "¿Qué hace «Armar por mí»?", "¿Por qué no se evalúa el gabinete?"]),
    ("/recomendador", ["¿Cómo elige el recomendador las piezas?", "¿Qué presupuesto mínimo necesito?", "Arma un PC gamer de 1000 dólares"]),
    ("/productos", ["¿Los precios son reales?", "¿TechZone vende productos?", "¿Qué es DDR4 vs DDR5?"]),
    ("/producto", ["¿Dónde compro este producto?", "¿Qué significa elegible para el Builder?", "¿Los precios son reales?"]),
    ("/asesorias", ["¿Cuánto tarda una asesoría?", "¿Las asesorías tienen costo?", "¿Cómo cancelo una asesoría?"]),
    ("/foro", ["¿Cuáles son las normas de la comunidad?", "¿Cómo reporto un comentario?", "¿Cómo comparto mi build?"]),
    ("/registro", ["¿Qué requisitos tiene la contraseña?", "¿Puedo entrar con Google?", "¿Qué datos guardan de mí?"]),
    ("/login", ["Olvidé mi contraseña", "¿Puedo entrar con Google?", "Mi cuenta está bloqueada"]),
    ("/perfil", ["¿Cómo cambio mi foto?", "¿Cómo elimino mi cuenta?", "¿Cómo verifico mi correo?"]),
]
DEFAULT_SUGGESTIONS = ["¿Qué es TechZone?", "¿Cómo armo mi PC?", "¿Cómo pido una asesoría?", "¿Los precios son reales?"]


def _money(value: Any) -> str:
    return f"USD {float(value):,.0f}".replace(",", ".")


class ChatbotService:
    def __init__(self, db: Session):
        self.db = db
        self.compatibility = CompatibilityService()

    # Pregunta del usuario

    def ask(self, message: str, route: str | None = None) -> dict[str, Any]:
        ip = current_ip() or "desconocida"
        RateLimiter(self.db).hit(
            f"chatbot:{ip}", settings.CHATBOT_RATE_LIMIT, 60,
            "Estás enviando muchas preguntas seguidas. Espera un minuto e inténtalo de nuevo.",
        )
        text = message.strip()[:500]

        build_request = intents.detect_build_request(text)
        if build_request:
            return self._build_answer(*build_request)

        products = self._products()
        pair = intents.split_compat(text)
        if pair:
            answer = self._compat_answer(*pair, products)
            if answer:
                return answer

        entries = self._entries()
        matches = rank(text, entries, limit=3)
        top = matches[0] if matches else None

        if intents.detect_price(text):
            answer = self._price_answer(text, products)
            if answer and (not top or top.score < settings.CHATBOT_HIGH_THRESHOLD + 0.1):
                return answer

        if top and top.score >= settings.CHATBOT_HIGH_THRESHOLD:
            return self._faq_answer(top.entry)
        if top and top.score >= settings.CHATBOT_MEDIUM_THRESHOLD:
            return {
                "tipo": "sugerencias",
                "respuesta": "¿Quisiste decir…?",
                "enlaces": [],
                "sugerencias": [m.entry.question for m in matches if m.score >= settings.CHATBOT_MEDIUM_THRESHOLD * 0.8],
                "productos": [],
            }
        return self._fallback(text, matches)

    def suggestions(self, route: str | None) -> list[str]:
        route = route or "/"
        for prefix, items in ROUTE_SUGGESTIONS:
            if route.startswith(prefix):
                return items
        return DEFAULT_SUGGESTIONS

    # Respuestas

    def _faq_answer(self, entry: FaqEntry) -> dict[str, Any]:
        return {"tipo": "respuesta", "respuesta": entry.answer, "enlaces": entry.actions or [], "sugerencias": [], "productos": []}

    def _fallback(self, text: str, matches) -> dict[str, Any]:
        best = matches[0].score if matches else 0.0
        self.db.add(ChatUnanswered(text=text[:300], score=round(best, 3)))
        self.db.commit()
        suggestions = [m.entry.question for m in matches[:3]] or DEFAULT_SUGGESTIONS[:3]
        return {
            "tipo": "fallback",
            "respuesta": (
                "No encontré una respuesta exacta. Prueba con una de estas preguntas, pide una asesoría "
                f"gratuita o escríbenos a **{SUPPORT_EMAIL}** (respondemos en 1 a 2 días hábiles)."
            ),
            "enlaces": FALLBACK_LINKS,
            "sugerencias": suggestions,
            "productos": [],
        }

    def _price_answer(self, text: str, products: list[Product]) -> dict[str, Any] | None:
        found = intents.find_products(text, products)
        if not found.best:
            return None
        chosen = [found.unique] if found.unique else [m.product for m in found.best[:3]]
        if len(chosen) == 1:
            p = chosen[0]
            stock = "sin stock por ahora" if p.stock <= 0 else ("quedan pocas unidades" if p.stock <= 5 else "con stock")
            message = (
                f"**{p.name}** cuesta **{_money(p.price)}** (precio de referencia) y está {stock}. "
                "TechZone no vende: el botón «Ver en tienda» de la ficha te lleva a una tienda externa."
            )
        else:
            message = "Encontré varios productos parecidos. Estos son sus precios de referencia:"
        return {
            "tipo": "producto",
            "respuesta": message,
            "enlaces": [{"label": "Ver ficha", "href": f"/producto?id={chosen[0].id}"}] if len(chosen) == 1 else [],
            "sugerencias": [],
            "productos": chosen,
        }

    def _compat_answer(self, left: str, right: str, products: list[Product]) -> dict[str, Any] | None:
        first, second = intents.find_products(left, products), intents.find_products(right, products)
        if not first.best or not second.best:
            return None
        a, b = first.unique, second.unique
        if not a or not b:
            # Ambigüedad: se ofrece elegir entre los candidatos del lado que no quedó claro
            unclear_left = a is None
            options = [m.product for m in (first.best if unclear_left else second.best)][:4]
            other = (b.name if b else right) if unclear_left else a.name
            return {
                "tipo": "aclaracion",
                "respuesta": "Hay varios productos con ese nombre. ¿A cuál te refieres?",
                "enlaces": [],
                "sugerencias": [
                    f"¿{o.name} sirve con {other}?" if unclear_left else f"¿{other} sirve con {o.name}?"
                    for o in options
                ],
                "productos": options,
            }
        items = [BuildItemIn(product_id=a.id, quantity=1), BuildItemIn(product_id=b.id, quantity=1)]
        result = self.compatibility.evaluate(build_compatibility_components([a, b], items))
        visible = [r for r in result.results if r.status in ("incompatible", "warning")]
        if result.total_rules == 0:
            message = (
                f"El Builder no tiene una regla que relacione **{a.name}** con **{b.name}** directamente. "
                "Agrégalos en el Builder con el resto de piezas para un diagnóstico completo."
            )
        elif result.status == "incompatible":
            message = f"**No son compatibles.** {visible[0].message}" if visible else "**No son compatibles.**"
        elif result.status == "review_required":
            message = "No hay datos técnicos suficientes para confirmarlo. Pide una asesoría para revisarlo."
        elif result.status == "warning":
            message = f"**Sí son compatibles**, con una advertencia: {visible[0].message}" if visible else "**Sí son compatibles.**"
        else:
            message = f"**Sí, {a.name} y {b.name} son compatibles** según las reglas del Builder."
        return {
            "tipo": "compatibilidad",
            "respuesta": message,
            "enlaces": [{"label": "Probar en el Builder", "href": f"/builder?items={a.id},{b.id}"}],
            "sugerencias": [],
            "productos": [a, b],
        }

    def _build_answer(self, profile: str | None, budget: float) -> dict[str, Any]:
        if profile is None:
            return {
                "tipo": "recomendacion",
                "respuesta": f"¡Claro! ¿Para qué vas a usar el PC de {_money(budget)}?",
                "enlaces": [
                    {"label": intents.profile_name(key), "href": f"/builder?perfil={key}&presupuesto={int(budget)}"}
                    for key in ("gaming", "oficina", "estudio", "edicion_video", "programacion", "streaming")
                ],
                "sugerencias": [],
                "productos": [],
            }
        name = intents.profile_name(profile)
        return {
            "tipo": "recomendacion",
            "respuesta": (
                f"Listo: te armo un PC de **{name}** por hasta **{_money(budget)}** con piezas 100 % compatibles. "
                "Abre el Builder y se llena solo; luego puedes cambiar lo que quieras."
            ),
            "enlaces": [
                {"label": "Abrir el ensamble en el Builder", "href": f"/builder?perfil={profile}&presupuesto={int(budget)}"},
                {"label": "Comparar 3 opciones", "href": f"/recomendador?perfil={profile}&presupuesto={int(budget)}"},
            ],
            "sugerencias": [],
            "productos": [],
        }

    # Datos

    def _entries(self) -> list[FaqEntry]:
        return list(self.db.scalars(select(FaqEntry).where(FaqEntry.is_active.is_(True)).order_by(FaqEntry.order, FaqEntry.id)))

    def _products(self) -> list[Product]:
        return list(self.db.scalars(select(Product).where(Product.is_active.is_(True))))

    # Administración (/admin/faq)

    def list_entries(self, skip: int, limit: int, search: str | None = None, category: str | None = None) -> PageResult[FaqEntry]:
        stmt = select(FaqEntry).order_by(FaqEntry.category, FaqEntry.order, FaqEntry.id)
        if search:
            pattern = f"%{search}%"
            stmt = stmt.where(or_(FaqEntry.question.ilike(pattern), FaqEntry.answer.ilike(pattern)))
        if category:
            stmt = stmt.where(FaqEntry.category == category)
        total = self.db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
        return PageResult(list(self.db.scalars(stmt.offset(skip).limit(limit))), total, skip, limit)

    def categories(self) -> list[str]:
        return list(self.db.scalars(select(FaqEntry.category).distinct().order_by(FaqEntry.category)))

    def create_entry(self, data) -> FaqEntry:
        if self.db.scalar(select(FaqEntry).where(FaqEntry.question == data.question)):
            raise ConflictError("Ya existe una entrada con esa pregunta")
        entry = FaqEntry(**data.model_dump())
        self.db.add(entry)
        self.db.commit()
        self.db.refresh(entry)
        return entry

    def update_entry(self, entry_id: int, data) -> FaqEntry:
        entry = self._get_entry(entry_id)
        for field, value in update_data(data).items():
            setattr(entry, field, value)
        self.db.commit()
        self.db.refresh(entry)
        return entry

    def delete_entry(self, entry_id: int) -> None:
        self.db.delete(self._get_entry(entry_id))
        self.db.commit()

    def _get_entry(self, entry_id: int) -> FaqEntry:
        entry = self.db.get(FaqEntry, entry_id)
        if entry is None:
            raise NotFoundError("Entrada no encontrada")
        return entry

    def list_unanswered(self, skip: int, limit: int) -> PageResult[ChatUnanswered]:
        stmt = select(ChatUnanswered).order_by(ChatUnanswered.created_at.desc(), ChatUnanswered.id.desc())
        total = self.db.scalar(select(func.count()).select_from(ChatUnanswered)) or 0
        return PageResult(list(self.db.scalars(stmt.offset(skip).limit(limit))), total, skip, limit)

    def delete_unanswered(self, item_id: int) -> None:
        item = self.db.get(ChatUnanswered, item_id)
        if item is None:
            raise NotFoundError("Registro no encontrado")
        self.db.delete(item)
        self.db.commit()
