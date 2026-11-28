"""Motor de recomendación determinista y explicable (RF-011 / RN-008).

Arma ensambles para un perfil de uso y un presupuesto con búsqueda por haz (beam search):
1. Filtra candidatos por categoría (activos, elegibles, con stock y según el perfil y las marcas).
2. Recorre las categorías en el orden de montaje (CPU → placa → RAM → GPU → almacenamiento → fuente →
   refrigeración). En cada paso evalúa la selección parcial con el MISMO CompatibilityService del Builder
   y descarta cualquier rama con reglas «incompatible» o indeterminadas, o que ya no quepa en el presupuesto.
3. Mantiene las mejores ramas según el puntaje de rendimiento del perfil (ancho del haz configurable).
4. Solo acepta ensambles completos cuyo diagnóstico global sea «compatible» o «warning».

No guarda estado entre llamadas: todo se calcula con los productos que recibe.
"""
from __future__ import annotations

import math
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any, Protocol

from app.Services.compatibility.compatibility_service import CompatibilityService
from app.Services.compatibility.results import CompatibilityResult
from app.Services.recommendations.profiles import Profile

# Orden real de ensamblaje; también es el orden en que el Builder anima las piezas
ASSEMBLY_ORDER = ("cpu", "placa_madre", "ram", "gpu", "almacenamiento", "fuente", "refrigeracion")
ENGINE_KEYS = {
    "cpu": "cpu", "placa_madre": "motherboard", "ram": "ram", "gpu": "gpu",
    "almacenamiento": "storage", "fuente": "psu", "refrigeracion": "cooling",
}
# Consumo base estimado de placa, RAM, almacenamiento y ventiladores (W)
BASE_POWER_W = 60
# RN-007: la fuente debe cubrir el consumo estimado × 1,3
PSU_HEADROOM = 1.3
ALLOCATION_MARGIN = 0.35
# Bono por aprovechar entre 85 y 100 % del presupuesto y penalización por cada advertencia
USAGE_BONUS = 0.15
WARNING_PENALTY = 0.06


class ProductLike(Protocol):
    id: int
    name: str
    brand: str
    category: Any
    price: Decimal
    stock: int
    specs: dict[str, Any]
    is_active: bool
    is_builder_eligible: bool


def category_of(product: ProductLike) -> str:
    return getattr(product.category, "value", product.category)


def gpu_vendor(product: ProductLike) -> str:
    """Fabricante del chip gráfico (la marca del producto puede ser ASUS, MSI, Sapphire…)."""
    text = f"{product.brand} {product.name}".lower()
    if "geforce" in text or "rtx" in text or "nvidia" in text:
        return "NVIDIA"
    if "radeon" in text or text.startswith("amd"):
        return "AMD"
    if "arc" in text or "intel" in text:
        return "Intel"
    return product.brand


def _num(specs: dict[str, Any], key: str, default: float = 0.0) -> float:
    value = specs.get(key)
    return float(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else default


def storage_is_nvme(specs: dict[str, Any]) -> bool:
    interface = specs.get("interface") or {}
    return str(interface.get("protocol", "")).upper() == "NVME"


def estimated_power_w(cpu: ProductLike | None, gpu: ProductLike | None) -> float:
    cpu_w = _num(cpu.specs, "tdp_w") if cpu else 0
    gpu_w = _num(gpu.specs, "board_power_w") if gpu else 0
    return cpu_w + gpu_w + BASE_POWER_W


@dataclass
class Candidate:
    items: tuple[ProductLike, ...]
    cost: float
    score: float

    @property
    def by_category(self) -> dict[str, ProductLike]:
        return {category_of(p): p for p in self.items}

    @property
    def key(self) -> tuple[int, ...]:
        return tuple(sorted(p.id for p in self.items))


@dataclass
class Recommendation:
    items: list[ProductLike]
    total: float
    score: float
    compatibility: CompatibilityResult
    kind: str = "principal"
    reasons: list[str] = field(default_factory=list)


class NoSolutionError(Exception):
    def __init__(self, min_viable: float | None):
        self.min_viable = min_viable
        super().__init__("Sin solución")


def components_for(items: Iterable[ProductLike]) -> dict[str, list[dict[str, Any]]]:
    """Misma estructura que compatibility_input.build_compatibility_components (cantidad 1 por pieza)."""
    components: dict[str, list[dict[str, Any]]] = {key: [] for key in ENGINE_KEYS.values()}
    for product in items:
        components[ENGINE_KEYS[category_of(product)]].append(
            {"name": product.name, "specs": product.specs, "quantity": 1}
        )
    return components


class RecommendationEngine:
    def __init__(self, products: Sequence[ProductLike], beam_width: int = 30):
        self.beam_width = beam_width
        self.compatibility = CompatibilityService()
        self.catalog: dict[str, list[ProductLike]] = {key: [] for key in ASSEMBLY_ORDER}
        for product in products:
            category = category_of(product)
            if (
                category in self.catalog
                and product.is_active
                and product.is_builder_eligible
                and product.stock > 0
            ):
                self.catalog[category].append(product)
        for items in self.catalog.values():
            items.sort(key=lambda p: (float(p.price), p.id))
        self._norm = self._normalizers()
        # Memo de diagnósticos dentro de esta llamada (no se comparte entre peticiones)
        self._memo: dict[tuple[int, ...], CompatibilityResult] = {}

    # Puntaje de rendimiento

    def _normalizers(self) -> dict[str, float]:
        def top(category: str, key: str) -> float:
            return max((_num(p.specs, key) for p in self.catalog[category]), default=1.0) or 1.0

        return {
            "threads": top("cpu", "threads"),
            "boost": top("cpu", "boost_clock_ghz"),
            "vram": top("gpu", "vram_gb"),
            "gpu_power": top("gpu", "board_power_w"),
        }

    def cpu_game(self, cpu: ProductLike) -> float:
        tier = _num(cpu.specs, "performance_tier")
        if tier:
            return tier / 10
        return 0.5 * _num(cpu.specs, "boost_clock_ghz") / self._norm["boost"] + 0.5 * min(_num(cpu.specs, "cores"), 8) / 8

    def cpu_mt(self, cpu: ProductLike) -> float:
        return _num(cpu.specs, "threads") / self._norm["threads"]

    def gpu_perf(self, gpu: ProductLike) -> float:
        tier = _num(gpu.specs, "performance_tier")
        if tier:
            return tier / 10
        return _num(gpu.specs, "board_power_w") / self._norm["gpu_power"]

    def performance_score(self, profile: Profile, items: Iterable[ProductLike]) -> float:
        parts = {category_of(p): p for p in items}
        w = profile.weights
        score = 0.0
        if cpu := parts.get("cpu"):
            score += w.get("cpu_game", 0) * self.cpu_game(cpu) + w.get("cpu_mt", 0) * self.cpu_mt(cpu)
        if gpu := parts.get("gpu"):
            score += w.get("gpu", 0) * self.gpu_perf(gpu) + w.get("vram", 0) * _num(gpu.specs, "vram_gb") / self._norm["vram"]
        if ram := parts.get("ram"):
            capacity = _num(ram.specs, "total_capacity_gb")
            if profile.ram_preferred_gb and capacity > profile.ram_preferred_gb:
                capacity = profile.ram_preferred_gb  # más de lo preferido no suma
            score += w.get("ram", 0) * (min(capacity, 64) / 64 + 0.1 * _num(ram.specs, "frequency_mhz") / 6000)
        if storage := parts.get("almacenamiento"):
            capacity = min(_num(storage.specs, "capacity_gb"), 4000) / 4000
            score += w.get("storage", 0) * (capacity + (0.75 if storage_is_nvme(storage.specs) else 0))
        return score

    # Requisitos del perfil

    def _filters(self, profile: Profile, cpu_brand: str | None, gpu_brand: str | None, min_vram: int):
        def cpu_ok(p: ProductLike) -> bool:
            return _num(p.specs, "cores") >= profile.cpu_min_cores and (not cpu_brand or p.brand.lower() == cpu_brand.lower())

        def gpu_ok(p: ProductLike) -> bool:
            vendor = gpu_vendor(p)
            if gpu_brand and vendor.lower() != gpu_brand.lower():
                return False
            if profile.gpu_brands and vendor not in profile.gpu_brands:
                return False
            return _num(p.specs, "vram_gb") >= min_vram

        def ram_ok(p: ProductLike) -> bool:
            capacity = _num(p.specs, "total_capacity_gb")
            return capacity >= profile.ram_min_gb and (profile.ram_max_gb is None or capacity <= profile.ram_max_gb)

        def storage_ok(p: ProductLike) -> bool:
            return _num(p.specs, "capacity_gb") >= profile.storage_min_gb and (
                not profile.storage_nvme or storage_is_nvme(p.specs)
            )

        return {"cpu": cpu_ok, "gpu": gpu_ok, "ram": ram_ok, "almacenamiento": storage_ok}

    def _needs_gpu(self, profile: Profile, cpu: ProductLike) -> bool:
        return profile.gpu_required or not cpu.specs.get("integrated_graphics", False)

    def _needs_cooler(self, cpu: ProductLike) -> bool:
        return not (cpu.specs.get("cooler_included") and _num(cpu.specs, "tdp_w") <= 65)

    def _options(self, category: str, partial: dict[str, ProductLike], profile: Profile, filters, budget_cap: float | None) -> list[ProductLike]:
        """Candidatos de una categoría para una selección parcial, con filtros baratos antes del motor."""
        cpu, board, gpu = partial.get("cpu"), partial.get("placa_madre"), partial.get("gpu")
        pool = self.catalog[category]
        if category in filters:
            pool = [p for p in pool if filters[category](p)]
        if category == "placa_madre" and cpu:
            socket = cpu.specs.get("socket")
            pool = [p for p in pool if p.specs.get("socket") == socket]
        elif category == "ram" and board:
            pool = [p for p in pool if p.specs.get("memory_type") == board.specs.get("memory_type")]
        elif category == "gpu" and cpu and not profile.gpu_required and profile.entry_gpu_max_tier is not None:
            pool = [p for p in pool if _num(p.specs, "performance_tier", 1) <= profile.entry_gpu_max_tier]
        elif category == "fuente":
            need = estimated_power_w(cpu, gpu) * PSU_HEADROOM
            pool = [p for p in pool if _num(p.specs, "wattage_w") >= need]
        elif category == "refrigeracion" and cpu:
            socket, tdp = cpu.specs.get("socket"), _num(cpu.specs, "tdp_w")
            pool = [
                p for p in pool
                if socket in (p.specs.get("supported_sockets") or []) and _num(p.specs, "tdp_rating_w") >= tdp
            ]
        if budget_cap is not None:
            capped = [p for p in pool if float(p.price) <= budget_cap]
            pool = capped or pool[:3]  # si nada cabe en el reparto, se prueban las 3 más baratas
        return self._dedupe(category, pool, profile)

    def _dedupe(self, category: str, pool: list[ProductLike], profile: Profile) -> list[ProductLike]:
        """Entre piezas equivalentes para las reglas (misma «firma» técnica) se conservan la más barata y la mejor."""
        def signature(p: ProductLike) -> tuple:
            s = p.specs
            if category == "ram":
                return (s.get("memory_type"), s.get("total_capacity_gb"), s.get("module_count"))
            if category == "almacenamiento":
                return (storage_is_nvme(s), s.get("form_factor"), s.get("capacity_gb"))
            if category == "fuente":
                connectors = tuple(sorted((c.get("type"), c.get("quantity")) for c in s.get("power_connectors") or []))
                return (s.get("wattage_w"), connectors)
            return (p.id,)

        groups: dict[tuple, list[ProductLike]] = {}
        for product in pool:
            groups.setdefault(signature(product), []).append(product)
        kept: dict[int, ProductLike] = {}
        for members in groups.values():
            cheapest = min(members, key=lambda p: (float(p.price), p.id))
            best = max(members, key=lambda p: (self.performance_score(profile, [p]), -float(p.price), -p.id))
            kept[cheapest.id] = cheapest
            kept[best.id] = best
        return sorted(kept.values(), key=lambda p: (float(p.price), p.id))

    # Diagnóstico

    def evaluate(self, items: Sequence[ProductLike]) -> CompatibilityResult:
        key = tuple(sorted(p.id for p in items))
        if key not in self._memo:
            self._memo[key] = self.compatibility.evaluate(components_for(items))
        return self._memo[key]

    @staticmethod
    def is_clean(result: CompatibilityResult) -> bool:
        """Sin incompatibilidades ni reglas indeterminadas (las advertencias sí se permiten)."""
        return result.incompatible_count == 0 and result.indeterminate_count == 0

    @staticmethod
    def is_fully_compatible(result: CompatibilityResult) -> bool:
        return result.status in ("compatible", "warning") and RecommendationEngine.is_clean(result)

    # Búsqueda

    def _min_remaining(self, categories: Sequence[str], filters, profile: Profile) -> float:
        total = 0.0
        for category in categories:
            pool = self.catalog[category]
            if category in filters:
                pool = [p for p in pool if filters[category](p)]
            if category in ("gpu", "refrigeracion") and not (category == "gpu" and profile.gpu_required):
                continue  # opcionales: pueden no hacer falta
            if not pool:
                return math.inf
            total += float(pool[0].price)
        return total

    def search(
        self,
        profile: Profile,
        budget: float,
        *,
        cpu_brand: str | None = None,
        gpu_brand: str | None = None,
        objective: str = "balanced",
        use_allocation: bool = True,
        min_vram: int | None = None,
        limit: int = 1,
    ) -> list[Candidate]:
        """Devuelve hasta `limit` ensambles completos y 100 % compatibles, del mejor al peor.

        objective: «balanced» (rendimiento + bono por aprovechar el presupuesto), «performance» (solo
        rendimiento) o «cost» (el más barato que cumple el perfil).
        """
        vram = profile.gpu_min_vram_gb if min_vram is None else min_vram
        filters = self._filters(profile, cpu_brand, gpu_brand, vram)
        beam: list[Candidate] = [Candidate(items=(), cost=0.0, score=0.0)]

        for index, category in enumerate(ASSEMBLY_ORDER):
            remaining = ASSEMBLY_ORDER[index + 1:]
            min_rest = self._min_remaining(remaining, filters, profile)
            cap = None
            if use_allocation and objective != "cost":
                share = profile.shares.get(category, 0) / 100
                cap = budget * share * (1 + ALLOCATION_MARGIN) if share else None
            expanded: dict[tuple[int, ...], Candidate] = {}
            for partial in beam:
                parts = partial.by_category
                cpu = parts.get("cpu")
                optional_skip = (
                    (category == "gpu" and cpu is not None and not self._needs_gpu(profile, cpu))
                    or (category == "refrigeracion" and cpu is not None and not self._needs_cooler(cpu))
                )
                if optional_skip:
                    # Sin la pieza: la CPU trae gráficos integrados o disipador de serie suficiente
                    expanded.setdefault(partial.key, partial)
                    continue
                for product in self._options(category, parts, profile, filters, cap):
                    cost = partial.cost + float(product.price)
                    if cost + min_rest > budget + 1e-6:
                        continue
                    items = partial.items + (product,)
                    if not self.is_clean(self.evaluate(items)):
                        continue
                    candidate = Candidate(items=items, cost=cost, score=self.performance_score(profile, items))
                    expanded.setdefault(candidate.key, candidate)
            if not expanded:
                return []
            beam = self._rank(list(expanded.values()), objective, budget)[: self.beam_width]

        complete = [c for c in beam if self.is_fully_compatible(self.evaluate(c.items))]
        return self._rank(complete, objective, budget)[:limit]

    def _rank(self, candidates: list[Candidate], objective: str, budget: float) -> list[Candidate]:
        def key(c: Candidate):
            ids = tuple(p.id for p in c.items)
            if objective == "cost":
                return (c.cost, -c.score, ids)
            usage = c.cost / budget if budget else 0
            bonus = USAGE_BONUS if objective == "balanced" and 0.85 <= usage <= 1.0 else 0.0
            penalty = WARNING_PENALTY * self.evaluate(c.items).warning_count if c.items else 0.0
            return (-(c.score + bonus - penalty), c.cost, ids)

        return sorted(candidates, key=key)

    def min_viable(self, profile: Profile, cpu_brand: str | None = None, gpu_brand: str | None = None) -> float | None:
        """Costo del ensamble compatible más barato que cumple el perfil con el catálogo actual."""
        found = self.search(
            profile, budget=math.inf, cpu_brand=cpu_brand, gpu_brand=gpu_brand, objective="cost", use_allocation=False,
        )
        return round(found[0].cost, 2) if found else None

    # Resultado final

    def recommend(
        self, profile: Profile, budget: float, cpu_brand: str | None = None, gpu_brand: str | None = None,
    ) -> list[Recommendation]:
        """Opción principal y hasta 2 alternativas distintas, ninguna por encima del presupuesto."""
        options = dict(cpu_brand=cpu_brand, gpu_brand=gpu_brand)
        vram_tries = [profile.gpu_preferred_vram_gb, profile.gpu_min_vram_gb] if profile.gpu_preferred_vram_gb else [None]

        main: Candidate | None = None
        for vram in vram_tries:
            for use_allocation in (True, False):
                found = self.search(profile, budget, use_allocation=use_allocation, min_vram=vram, **options)
                if found:
                    main = found[0]
                    break
            if main:
                break
        cheapest = self.search(profile, budget, objective="cost", use_allocation=False, **options)
        if main is None:
            main = cheapest[0] if cheapest else None
        if main is None:
            raise NoSolutionError(self.min_viable(profile, cpu_brand, gpu_brand))

        results = [("principal", main)]
        economic_budget = max(cheapest[0].cost, budget * 0.75) if cheapest else budget * 0.75
        economic = self.search(profile, economic_budget, use_allocation=False, **options)
        economic_pick = economic[0] if economic and economic[0].cost < main.cost else (cheapest[0] if cheapest else None)
        best = self.search(profile, budget, objective="performance", use_allocation=False, **options)
        for kind, candidate in (("economica", economic_pick), ("rendimiento", best[0] if best else None)):
            if candidate and all(candidate.key != other.key for _, other in results):
                results.append((kind, candidate))

        return [
            Recommendation(
                items=sorted(c.items, key=lambda p: ASSEMBLY_ORDER.index(category_of(p))),
                total=round(c.cost, 2),
                score=round(c.score, 4),
                compatibility=self.evaluate(c.items),
                kind=kind,
            )
            for kind, c in results
        ]
