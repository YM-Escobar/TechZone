"""Perfiles de uso del recomendador (RF-011 / HU-010).

Cada perfil define requisitos mínimos (qué tiene que tener el ensamble para servir a ese uso), cómo se
reparte el presupuesto entre categorías y qué pesa más al puntuar el rendimiento. Para agregar un perfil
basta con añadir una entrada a PROFILES.

Repartos que el documento de alcance dejó abiertos (criterio técnico):
- Edición de video: el códec y la línea de tiempo cargan sobre la CPU y la RAM; la GPU acelera efectos y
  exportación; necesita 2 TB → CPU 28, GPU 25, RAM 14, almacenamiento 13, placa 9, fuente 7, refrigeración 4.
- Programación: compilar y correr contenedores pide núcleos y RAM; la GPU es opcional →
  CPU 32, RAM 18, placa 15, almacenamiento 13, GPU 8, fuente 8, refrigeración 6.
- Streaming: se juega y se codifica a la vez; la GPU moderna codifica por hardware →
  GPU 33, CPU 24, RAM 12, placa 10, almacenamiento 8, fuente 8, refrigeración 5.
- IA / ciencia de datos: la VRAM de una GPU NVIDIA (CUDA) es lo que decide qué modelos caben →
  GPU 45, CPU 15, RAM 14, placa 9, almacenamiento 7, fuente 7, refrigeración 3.
- Estudio / hogar: como oficina, con algo más para RAM.
Los repartos suman 100 (o un poco menos cuando una categoría es opcional) y se aplican con un margen
de ±35 % por categoría.
"""
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Profile:
    key: str
    name: str
    description: str
    icon: str
    # Reparto aproximado del presupuesto (porcentaje por categoría del builder)
    shares: dict[str, float]
    # Requisitos mínimos
    gpu_required: bool = False
    gpu_min_vram_gb: int = 0
    # VRAM preferida si el presupuesto alcanza (si no, se usa gpu_min_vram_gb)
    gpu_preferred_vram_gb: int = 0
    gpu_brands: tuple[str, ...] = ()
    # Oficina/estudio: si la CPU no tiene gráficos integrados basta una GPU de entrada
    entry_gpu_max_tier: int | None = None
    cpu_min_cores: int = 4
    ram_min_gb: int = 16
    ram_max_gb: int | None = None
    ram_preferred_gb: int | None = None
    storage_min_gb: int = 1000
    storage_nvme: bool = True
    # Pesos del puntaje de rendimiento (ver engine.performance_score)
    weights: dict[str, float] = field(default_factory=dict)


PROFILES: dict[str, Profile] = {
    "gaming": Profile(
        key="gaming",
        name="Gaming",
        description="Juegos en 1080p o 1440p con buena tasa de cuadros.",
        icon="gamepad",
        shares={"gpu": 38, "cpu": 20, "placa_madre": 12, "ram": 8, "almacenamiento": 8, "fuente": 8, "refrigeracion": 6},
        gpu_required=True,
        cpu_min_cores=6,
        ram_min_gb=16,
        storage_min_gb=1000,
        weights={"gpu": 0.55, "cpu_game": 0.25, "ram": 0.08, "storage": 0.04, "vram": 0.08},
    ),
    "oficina": Profile(
        key="oficina",
        name="Oficina",
        description="Ofimática, navegador, videollamadas y correo.",
        icon="briefcase",
        shares={"cpu": 30, "placa_madre": 20, "ram": 15, "almacenamiento": 15, "fuente": 12, "refrigeracion": 8},
        entry_gpu_max_tier=3,
        ram_min_gb=8,
        ram_max_gb=16,
        storage_min_gb=500,
        weights={"cpu_mt": 0.35, "cpu_game": 0.15, "ram": 0.2, "storage": 0.3},
    ),
    "estudio": Profile(
        key="estudio",
        name="Estudio / hogar",
        description="Clases virtuales, tareas, series y algo de multitarea.",
        icon="book",
        shares={"cpu": 28, "placa_madre": 20, "ram": 17, "almacenamiento": 15, "fuente": 12, "refrigeracion": 8},
        entry_gpu_max_tier=3,
        ram_min_gb=8,
        ram_max_gb=32,
        ram_preferred_gb=16,
        storage_min_gb=500,
        weights={"cpu_mt": 0.3, "cpu_game": 0.2, "ram": 0.2, "storage": 0.3},
    ),
    "diseno_3d": Profile(
        key="diseno_3d",
        name="Diseño 3D / render",
        description="Modelado, render y motores 3D (Blender, Unreal, SketchUp).",
        icon="cube",
        shares={"gpu": 32, "cpu": 26, "ram": 12, "placa_madre": 10, "almacenamiento": 8, "fuente": 7, "refrigeracion": 5},
        gpu_required=True,
        gpu_min_vram_gb=8,
        gpu_preferred_vram_gb=12,
        cpu_min_cores=8,
        ram_min_gb=32,
        storage_min_gb=1000,
        weights={"gpu": 0.3, "vram": 0.2, "cpu_mt": 0.35, "ram": 0.1, "storage": 0.05},
    ),
    "edicion_video": Profile(
        key="edicion_video",
        name="Edición de video",
        description="Premiere, DaVinci Resolve o CapCut con material 1080p/4K.",
        icon="film",
        shares={"cpu": 28, "gpu": 25, "ram": 14, "almacenamiento": 13, "placa_madre": 9, "fuente": 7, "refrigeracion": 4},
        gpu_required=True,
        cpu_min_cores=8,
        ram_min_gb=32,
        storage_min_gb=2000,
        storage_nvme=False,
        weights={"cpu_mt": 0.4, "gpu": 0.25, "ram": 0.15, "storage": 0.15, "vram": 0.05},
    ),
    "programacion": Profile(
        key="programacion",
        name="Programación",
        description="IDE, compilación, contenedores y bases de datos locales.",
        icon="code",
        shares={"cpu": 32, "ram": 18, "placa_madre": 15, "almacenamiento": 13, "gpu": 8, "fuente": 8, "refrigeracion": 6},
        cpu_min_cores=6,
        ram_min_gb=32,
        storage_min_gb=1000,
        weights={"cpu_mt": 0.5, "cpu_game": 0.1, "ram": 0.25, "storage": 0.15},
    ),
    "streaming": Profile(
        key="streaming",
        name="Streaming",
        description="Jugar y transmitir al mismo tiempo en Twitch o YouTube.",
        icon="broadcast",
        shares={"gpu": 33, "cpu": 24, "ram": 12, "placa_madre": 10, "almacenamiento": 8, "fuente": 8, "refrigeracion": 5},
        gpu_required=True,
        cpu_min_cores=8,
        ram_min_gb=32,
        storage_min_gb=1000,
        weights={"gpu": 0.4, "cpu_mt": 0.3, "cpu_game": 0.15, "ram": 0.1, "storage": 0.05},
    ),
    "ia": Profile(
        key="ia",
        name="IA / ciencia de datos",
        description="Entrenar y correr modelos con CUDA, notebooks y datasets grandes.",
        icon="chip",
        shares={"gpu": 45, "cpu": 15, "ram": 14, "placa_madre": 9, "almacenamiento": 7, "fuente": 7, "refrigeracion": 3},
        gpu_required=True,
        gpu_min_vram_gb=8,
        gpu_brands=("NVIDIA",),
        cpu_min_cores=6,
        ram_min_gb=32,
        ram_max_gb=64,
        storage_min_gb=1000,
        weights={"vram": 0.45, "gpu": 0.25, "cpu_mt": 0.1, "ram": 0.15, "storage": 0.05},
    ),
}

# RN-008: por debajo de este presupuesto no se recomienda un ensamble
MIN_BUDGET_USD = 300
