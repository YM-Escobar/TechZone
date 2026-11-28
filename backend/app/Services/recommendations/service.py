"""Capa de servicio del recomendador: carga el catálogo, llama al motor y arma la respuesta explicada."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import AppError, NotFoundError
from app.Repository.product_repository import ProductRepository
from app.Services.recommendations.engine import (
    NoSolutionError,
    Recommendation,
    RecommendationEngine,
    category_of,
    gpu_vendor,
    storage_is_nvme,
)
from app.Services.recommendations.profiles import MIN_BUDGET_USD, PROFILES, Profile

OPTION_LABELS = {
    "principal": "Recomendado",
    "economica": "Más económica",
    "rendimiento": "Máximo rendimiento dentro del presupuesto",
}

# Explicación en lenguaje sencillo de las advertencias que el motor permite
WARNING_HELP = {
    "gpu_motherboard_pcie_generation": (
        "La tarjeta gráfica usa una versión de PCIe más nueva que la de la placa. Funciona igual, "
        "con una diferencia de rendimiento mínima en juegos y programas."
    ),
    "gpu_psu_wattage": (
        "La fuente cubre el consumo estimado con margen (×1,3), pero está por debajo de la potencia que "
        "sugiere el fabricante de la tarjeta gráfica. Si vas a hacer overclock, elige una más potente."
    ),
    "cpu_cooling_thermal_capacity": (
        "El disipador declara una capacidad térmica algo menor que el TDP del procesador. Funciona, "
        "pero puede trabajar más caliente bajo carga sostenida."
    ),
}


class RecommendationUnavailableError(AppError):
    status_code = 422


def _money(value: float) -> str:
    return f"USD {value:,.0f}".replace(",", ".")


class RecommendationService:
    def __init__(self, db: Session):
        self.products = ProductRepository(db)

    def _engine(self) -> RecommendationEngine:
        return RecommendationEngine(self.products.list_for_builder(), beam_width=settings.RECOMMENDER_BEAM_WIDTH)

    @staticmethod
    def get_profile(key: str) -> Profile:
        profile = PROFILES.get(key)
        if profile is None:
            raise NotFoundError(f"Perfil desconocido: {key}. Opciones: {', '.join(PROFILES)}")
        return profile

    def list_profiles(self) -> list[dict]:
        engine = self._engine()
        return [
            {
                "key": profile.key,
                "nombre": profile.name,
                "descripcion": profile.description,
                "icono": profile.icon,
                "presupuesto_minimo_usd": engine.min_viable(profile),
                "requiere_gpu": profile.gpu_required,
            }
            for profile in PROFILES.values()
        ]

    def recommend(self, key: str, budget: float, cpu_brand: str | None = None, gpu_brand: str | None = None) -> dict:
        profile = self.get_profile(key)
        engine = self._engine()
        if budget < MIN_BUDGET_USD:
            minimum = engine.min_viable(profile, cpu_brand, gpu_brand)
            raise RecommendationUnavailableError(
                f"El presupuesto mínimo para recomendar un ensamble es {_money(MIN_BUDGET_USD)} (RN-008).",
                extra={"presupuesto_minimo_usd": minimum, "perfil": profile.key},
            )
        try:
            options = engine.recommend(profile, budget, cpu_brand, gpu_brand)
        except NoSolutionError as error:
            if error.min_viable is None:
                message = f"Con el catálogo actual no hay un ensamble compatible para {profile.name}"
                if cpu_brand or gpu_brand:
                    message += " con las marcas elegidas. Prueba sin preferencia de marca."
                else:
                    message += "."
            else:
                message = (
                    f"Para {profile.name}, el ensamble compatible más económico con el catálogo actual cuesta "
                    f"{_money(error.min_viable)}."
                )
            raise RecommendationUnavailableError(
                message, extra={"presupuesto_minimo_usd": error.min_viable, "perfil": profile.key},
            )
        return {
            "perfil": {"key": profile.key, "nombre": profile.name},
            "presupuesto_usd": budget,
            "marca_cpu": cpu_brand,
            "marca_gpu": gpu_brand,
            "opciones": [self._option(profile, budget, option) for option in options],
        }

    # Respuesta

    def _option(self, profile: Profile, budget: float, option: Recommendation) -> dict:
        compatibility = option.compatibility
        warnings = [
            {
                "rule_id": rule.rule_id,
                "mensaje": rule.message,
                "explicacion": WARNING_HELP.get(rule.rule_id, "Revisa el detalle en el diagnóstico del Builder."),
            }
            for rule in compatibility.results
            if rule.status == "warning"
        ]
        usage = option.total / budget * 100 if budget else 0
        return {
            "tipo": option.kind,
            "etiqueta": OPTION_LABELS[option.kind],
            "items": [{"product_id": p.id, "quantity": 1} for p in option.items],
            "productos": option.items,
            "total": option.total,
            "uso_presupuesto": round(usage, 1),
            "puntaje": option.score,
            "compatibilidad": compatibility,
            "por_que": self._reasons(profile, budget, option),
            "advertencias": warnings,
            "resumen": (
                f"Generado para {profile.name} · Presupuesto {_money(budget)} · Total {_money(option.total)} · "
                "100 % compatible"
            ),
        }

    @staticmethod
    def _reasons(profile: Profile, budget: float, option: Recommendation) -> list[str]:
        parts = {category_of(p): p for p in option.items}
        cpu, board, ram, gpu, storage = (parts.get(k) for k in ("cpu", "placa_madre", "ram", "gpu", "almacenamiento"))
        reasons: list[str] = []
        if gpu and profile.gpu_required:
            reasons.append(
                f"La {gpu.name} ({gpu.specs.get('vram_gb')} GB de VRAM, {gpu_vendor(gpu)}) es la pieza que más "
                f"pesa en {profile.name.lower()}, por eso se lleva la mayor parte del presupuesto."
            )
        elif cpu and not gpu:
            reasons.append(
                f"El {cpu.name} trae gráficos integrados, así que no hace falta una tarjeta de video para "
                f"{profile.name.lower()} y ese dinero va a otras piezas."
            )
        if cpu and board:
            memory = board.specs.get("memory_type")
            reasons.append(
                f"El {cpu.name} ({cpu.specs.get('cores')} núcleos) va con la {board.name}: mismo socket "
                f"{cpu.specs.get('socket')} y memoria {memory}"
                + (f", con {ram.specs.get('total_capacity_gb')} GB de RAM." if ram else ".")
            )
        extras = []
        if storage:
            kind = "NVMe" if storage_is_nvme(storage.specs) else str(storage.specs.get("storage_type", ""))
            extras.append(f"{int(storage.specs.get('capacity_gb', 0)) // 1000} TB {kind}".strip())
        if cpu and "refrigeracion" not in parts:
            extras.append("usa el disipador que trae el procesador")
        usage = option.total / budget * 100 if budget else 0
        reasons.append(
            f"Usa {_money(option.total)} de {_money(budget)} ({usage:.0f} %)"
            + (f"; {', '.join(extras)}." if extras else ".")
        )
        return reasons[:3]

