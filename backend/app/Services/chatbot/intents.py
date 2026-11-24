"""Respuestas dinámicas con plantillas de intención (precio/stock, compatibilidad rápida, «arma un PC»)."""
import re
from dataclasses import dataclass, field
from typing import Any, Protocol

from app.Services.chatbot.normalize import clean, strip_accents
from app.Services.recommendations.profiles import PROFILES

PRICE_WORDS = re.compile(r"\b(cuanto|precio|cuesta|vale|valor|costo|hay|tienen|stock|disponible|disponibles|queda|quedan)\b")
COMPAT_WORDS = re.compile(r"\b(sirve|sirven|compatible|compatibles|funciona|funcionan|va|van|anda|encaja|encajan|combina)\b")
BUILD_WORDS = re.compile(r"\b(arma|armame|arme|armar|recomienda|recomiendame|recomendar|quiero|necesito|busco|dame|haz|hazme|un)\b.*\b(pc|computador|computadora|equipo|build|ensamble|maquina)\b")

# Palabras que no ayudan a identificar un producto
NOISE = frozenset("""
cuanto cuesta vale valor costo precio hay tienen stock disponible disponibles queda quedan el la los las un una de del con
sirve sirven compatible compatibles funciona funcionan va van anda encaja encajan combina es son y o mi me que en para
la el placa tarjeta procesador memoria fuente board con cual cuales esta este tiene tienen al lo se puedo usar
""".split())

PROFILE_WORDS: dict[str, tuple[str, ...]] = {
    "gaming": ("gamer", "gaming", "juegos", "jugar", "juego", "gamers"),
    "oficina": ("oficina", "ofimatica", "trabajo", "excel"),
    "estudio": ("estudio", "estudiar", "estudiante", "colegio", "universidad", "hogar", "casa"),
    "diseno_3d": ("3d", "render", "blender", "diseno", "modelado", "arquitectura"),
    "edicion_video": ("edicion", "editar", "premiere", "davinci", "youtuber"),
    "programacion": ("programar", "programacion", "programador", "desarrollo", "codigo"),
    "streaming": ("stream", "streaming", "streamer", "twitch", "transmitir"),
    "ia": ("ia", "inteligencia", "machine", "learning", "datos", "cuda"),
}


class ProductLike(Protocol):
    id: int
    name: str
    brand: str
    category: Any
    price: Any
    stock: int
    specs: dict[str, Any]
    is_active: bool


@dataclass
class ProductMatch:
    product: ProductLike
    score: float


@dataclass
class Candidates:
    best: list[ProductMatch] = field(default_factory=list)

    @property
    def unique(self) -> ProductLike | None:
        if not self.best:
            return None
        if len(self.best) == 1 or self.best[0].score > self.best[1].score + 0.15:
            return self.best[0].product
        return None


def _words(text: str) -> list[str]:
    return [w for w in clean(text).split() if w not in NOISE]


def find_products(fragment: str, products: list[ProductLike], limit: int = 4) -> Candidates:
    """Productos cuyo nombre contiene las palabras del fragmento. Los números de modelo deben coincidir."""
    query = _words(fragment)
    if not query:
        return Candidates()
    numbers = [w for w in query if any(c.isdigit() for c in w)]
    results: list[ProductMatch] = []
    for product in products:
        name_words = clean(f"{product.brand} {product.name}").split()
        name_text = " ".join(name_words)
        if numbers and not all(n in name_words or n in name_text.replace(" ", "") for n in numbers):
            continue
        hits = sum(1 for w in query if w in name_words)
        if not hits:
            continue
        # Cobertura de la consulta y penalización leve por nombres largos (prefiere la coincidencia exacta)
        score = hits / len(query) - 0.01 * max(0, len(name_words) - len(query))
        if "x3d" in name_words and "x3d" not in query:
            score -= 0.2
        for suffix in ("ti", "super", "xt", "x", "f", "k"):
            if suffix in name_words and suffix not in query and any(n in name_words for n in numbers):
                score -= 0.15
        results.append(ProductMatch(product, round(score, 3)))
    results.sort(key=lambda m: (-m.score, float(m.product.price), m.product.id))
    top = results[:limit]
    if top:
        top = [m for m in top if m.score >= top[0].score - 0.2]
    return Candidates(top)


def detect_price(text: str) -> bool:
    return bool(PRICE_WORDS.search(clean(text)))


def split_compat(text: str) -> tuple[str, str] | None:
    """«¿el ryzen 5 5600 sirve con la b550?» → («ryzen 5 5600», «b550»)."""
    t = clean(text)
    if not COMPAT_WORDS.search(t):
        return None
    for separator in (" con ", " y ", " junto a ", " en "):
        if separator in t:
            left, right = t.split(separator, 1)
            left = COMPAT_WORDS.sub(" ", left)
            right = COMPAT_WORDS.sub(" ", right)
            if _words(left) and _words(right):
                return left.strip(), right.strip()
    return None


def detect_build_request(text: str) -> tuple[str | None, float] | None:
    """«arma un pc gamer de 1.000 dólares» → («gaming», 1000)."""
    t = strip_accents(text.lower())
    words = clean(t)
    if not BUILD_WORDS.search(words):
        return None
    amount = re.search(r"(\d{1,3}(?:[.,]\d{3})+|\d+)\s*(k\b|mil\b)?", t)
    if not amount:
        return None
    value = float(re.sub(r"[.,]", "", amount.group(1)))
    if amount.group(2):
        value *= 1000
    if value < 100:
        return None
    tokens = set(words.split())
    for key, hints in PROFILE_WORDS.items():
        if tokens & set(hints):
            return key, value
    # Sin perfil claro: el servicio ofrece elegirlo
    return None, value


def profile_name(key: str) -> str:
    return PROFILES[key].name
