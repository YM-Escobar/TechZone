"""Identificadores de las reglas de compatibilidad que ejecuta el motor (para métricas públicas y documentación)."""

RULE_IDS: tuple[str, ...] = (
    "cpu_motherboard_socket",
    "cpu_motherboard_model",
    "cpu_motherboard_memory_type",
    "cpu_cooling_socket",
    "cpu_cooling_thermal_capacity",
    "ram_motherboard_memory_type",
    "ram_motherboard_capacity",
    "ram_motherboard_slots",
    "ram_cpu_capacity",
    "gpu_motherboard_pcie_slot_availability",
    "gpu_motherboard_pcie_interface",
    "gpu_motherboard_pcie_generation",
    "gpu_psu_wattage",
    "multiple_gpu_psu_wattage",
    "multiple_gpu_psu_connectors",
    "storage_motherboard_interface",
    "storage_motherboard_form_factor",
    "storage_motherboard_connection_availability",
)
