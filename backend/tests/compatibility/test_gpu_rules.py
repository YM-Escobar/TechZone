import pytest

from app.Services.compatibility.rules.gpu.gpu_psu import check_gpu_psu_wattage

# Las reglas PCIe de GPU con placa y la de conectores GPU-fuente se evalúan con
# gpu_pcie_allocation y gpu_psu_aggregate (ver test_gpu_pcie_allocation.py y
# test_gpu_psu_aggregate.py).


# ============================================================
# FIXTURES
# ============================================================

@pytest.fixture
def gpu_specs():
    """Especificaciones de una GPU de ejemplo."""
    return {
        "interface": {
            "generation": "4.0",
            "physical_size": "x16",
            "electrical_lanes": 16,
        },
        "recommended_psu_w": 750,
        "power_connectors_required": [
            {"type": "12VHPWR", "quantity": 1}
        ],
    }


@pytest.fixture
def psu_specs():
    """Especificaciones de una fuente de ejemplo."""
    return {
        "wattage_w": 850,
        "power_connectors": [
            {
                "type": "12VHPWR",
                "quantity": 1,
                "native": True,
            }
        ],
    }


# ============================================================
# GPU + PSU: POTENCIA
# ============================================================

def test_gpu_psu_wattage_compatible(
    gpu_specs,
    psu_specs,
):
    """Una fuente que cumple la potencia recomendada es compatible."""
    result = check_gpu_psu_wattage(
        gpu_specs,
        psu_specs,
    )

    assert result.status == "compatible"


def test_gpu_psu_wattage_warning(
    gpu_specs,
    psu_specs,
):
    """Una potencia inferior a la recomendada genera warning."""
    psu_specs["wattage_w"] = 650

    result = check_gpu_psu_wattage(
        gpu_specs,
        psu_specs,
    )

    assert result.status == "warning"
    assert "650 W" in result.message
    assert "750 W" in result.message


def test_gpu_psu_wattage_missing_data(
    gpu_specs,
):
    """La falta de potencia genera indeterminate."""
    result = check_gpu_psu_wattage(
        gpu_specs,
        {},
    )

    assert result.status == "indeterminate"


def test_gpu_psu_wattage_invalid_data(
    gpu_specs,
    psu_specs,
):
    """Una potencia inválida no debe generar una conclusión."""
    psu_specs["wattage_w"] = True

    result = check_gpu_psu_wattage(
        gpu_specs,
        psu_specs,
    )

    assert result.status == "indeterminate"
