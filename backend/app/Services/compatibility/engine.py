from dataclasses import replace
from typing import Any

from app.Services.compatibility.processors.aggregates import _get_component_name
from app.Services.compatibility.processors.normalization import _normalize_entries
from app.Services.compatibility.rule_result import RuleResult
from app.Services.compatibility.processors.cpu_motherboard import run_cpu_motherboard_rules
from app.Services.compatibility.processors.ram import run_ram_rules
from app.Services.compatibility.processors.gpu import run_gpu_rules
from app.Services.compatibility.processors.cooling import run_cooling_rules
from app.Services.compatibility.processors.storage import run_storage_rules


CATEGORY_LABELS = {
    "cpu": "procesador",
    "motherboard": "placa base",
    "ram": "memoria RAM",
    "gpu": "tarjeta gráfica",
    "psu": "fuente",
    "cooling": "refrigeración",
    "storage": "almacenamiento",
}

MISSING_INFO_NOTE = "Esto no significa que sean incompatibles"


def _describe_components(components: dict[str, Any], categories: list[str]) -> str:
    """Nombra las piezas de las categorías indicadas: «procesador AMD Ryzen 5 5600»."""
    parts = []
    for category in categories:
        for entry in _normalize_entries(components.get(category)):
            name = _get_component_name(entry)
            if name:
                parts.append(f"{CATEGORY_LABELS.get(category, category)} {name}")
    return ", ".join(parts)


def _explain_missing_information(
    result: RuleResult,
    components: dict[str, Any],
) -> RuleResult:
    """
    Completa el mensaje de una regla que no se pudo verificar
    con las piezas involucradas y con la aclaración de que
    la falta de datos no equivale a una incompatibilidad.
    """
    if result.status != "indeterminate" or MISSING_INFO_NOTE in result.message:
        return result

    message = result.message.rstrip()
    involved = _describe_components(components, result.components)
    if involved:
        message += f" Piezas involucradas: {involved}."
    message += f" {MISSING_INFO_NOTE}: falta información para confirmarlo."
    return replace(result, message=message)


def run_compatibility_rules(
    components: dict[str, Any],
) -> list[RuleResult]:
    results: list[RuleResult] = []

    results.extend(run_cpu_motherboard_rules(components))
    results.extend(run_ram_rules(components))
    results.extend(run_gpu_rules(components))
    results.extend(run_cooling_rules(components))
    results.extend(run_storage_rules(components))

    return [_explain_missing_information(result, components) for result in results]