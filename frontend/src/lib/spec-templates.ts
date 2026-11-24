// Plantillas de specs por categoría (tomadas del catálogo semilla) para el editor del panel.
// El Builder solo acepta productos cuyas specs cumplan la regla de elegibilidad del backend.
export const SPEC_TEMPLATES: Record<string, Record<string, unknown>> = {
  "cpu": {
    "socket": "AM5",
    "cores": 6,
    "threads": 12,
    "base_clock_ghz": 3.8,
    "boost_clock_ghz": 5.1,
    "tdp_w": 65,
    "supported_memory_types": [
      "DDR5"
    ],
    "max_memory_gb": 192,
    "max_memory_speed_mhz": 5200,
    "integrated_graphics": true,
    "cooler_included": true,
    "performance_tier": 5
  },
  "placa_madre": {
    "socket": "AM5",
    "chipset": "B650E",
    "memory_type": "DDR5",
    "max_memory_gb": 192,
    "memory_slots": 4,
    "form_factor": "ATX",
    "sata_ports": 4,
    "supported_cpu_models": [
      {
        "model": "AMD Ryzen 5 7600"
      },
      {
        "model": "AMD Ryzen 5 7600X"
      }
    ],
    "pcie_slots_details": [
      {
        "generation": "5.0",
        "physical_size": "x16",
        "electrical_lanes": 16,
        "quantity": 1
      },
      {
        "generation": "4.0",
        "physical_size": "x16",
        "electrical_lanes": 4,
        "quantity": 1
      },
      {
        "generation": "4.0",
        "physical_size": "x1",
        "electrical_lanes": 1,
        "quantity": 2
      }
    ],
    "m2_slots_details": [
      {
        "interface": "PCIe",
        "supported_form_factors": [
          "2242",
          "2260",
          "2280",
          "22110"
        ],
        "quantity": 1
      },
      {
        "interface": "PCIe",
        "supported_form_factors": [
          "2242",
          "2260",
          "2280"
        ],
        "quantity": 2
      }
    ]
  },
  "ram": {
    "memory_type": "DDR5",
    "capacity_per_module_gb": 16,
    "total_capacity_gb": 32,
    "module_count": 2,
    "frequency_mhz": 6000,
    "cas_latency_cl": 30,
    "form_factor": "DIMM",
    "memory_profile": [
      "XMP 3.0"
    ]
  },
  "gpu": {
    "interface": {
      "generation": "5.0",
      "physical_size": "x16",
      "electrical_lanes": 16
    },
    "vram_gb": 32,
    "length_mm": 304,
    "board_power_w": 575,
    "recommended_psu_w": 1000,
    "power_connectors_required": [
      {
        "type": "12V-2x6",
        "quantity": 1
      }
    ],
    "performance_tier": 10
  },
  "almacenamiento": {
    "storage_type": "SSD",
    "capacity_gb": 1000,
    "interface": {
      "protocol": "NVMe",
      "connection": "PCIe",
      "generation": "4.0"
    },
    "form_factor": "2280"
  },
  "fuente": {
    "wattage_w": 750,
    "certification": "80 Plus Gold",
    "power_connectors": [
      {
        "type": "ATX 24-pin",
        "quantity": 1,
        "native": true
      },
      {
        "type": "EPS 4+4-pin",
        "quantity": 2,
        "native": true
      },
      {
        "type": "PCIe 8-pin",
        "quantity": 3,
        "native": true
      },
      {
        "type": "12V-2x6",
        "quantity": 1,
        "native": true
      },
      {
        "type": "SATA power",
        "quantity": 8,
        "native": true
      }
    ]
  },
  "refrigeracion": {
    "cooling_type": "Aire",
    "supported_sockets": [
      "AM4",
      "AM5",
      "LGA1700",
      "LGA1851"
    ],
    "radiator_size_mm": null,
    "tdp_rating_w": 220
  }
};
