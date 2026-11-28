
from typing import Any

from app.Services.compatibility.rule_result import RuleResult


def _is_positive_int(value: Any) -> bool:
    """Comprueba que un valor sea un entero positivo, sin aceptar booleanos."""
    return isinstance(value, int) and not isinstance(value, bool) and value > 0


def check_gpu_psu_wattage(
    gpu_specs: dict[str, Any],
    psu_specs: dict[str, Any],
) -> RuleResult:
    """
    Comprueba si la potencia de la fuente alcanza la recomendación
    indicada por el fabricante de la GPU.

    Una potencia inferior genera una advertencia, no una incompatibilidad.
    """
    gpu_recommended_psu = gpu_specs.get("recommended_psu_w")
    psu_wattage = psu_specs.get("wattage_w")

    # Verificar que ambas potencias sean valores válidos.
    if (
        not _is_positive_int(gpu_recommended_psu)
        or not _is_positive_int(psu_wattage)
    ):
        return RuleResult(
            rule_id="gpu_psu_wattage",
            status="indeterminate",
            message="No hay información suficiente para comprobar la potencia de la fuente.",
            components=["gpu", "psu"],
        )

    # La potencia inferior a la recomendada es una advertencia.
    if psu_wattage < gpu_recommended_psu:
        return RuleResult(
            rule_id="gpu_psu_wattage",
            status="warning",
            message=(
                f"La fuente proporciona {psu_wattage} W, "
                f"pero el fabricante recomienda al menos "
                f"{gpu_recommended_psu} W para la GPU."
            ),
            components=["gpu", "psu"],
        )

    return RuleResult(
        rule_id="gpu_psu_wattage",
        status="compatible",
        message=(
            f"La fuente proporciona {psu_wattage} W y cumple "
            f"la recomendación de {gpu_recommended_psu} W de la GPU."
        ),
        components=["gpu", "psu"],
    )
