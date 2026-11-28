from typing import Literal

from pydantic import BaseModel, Field

from app.Schema.build_schema import BuildItemIn
from app.Schema.compatibility_schema import BuildCompatibilityResultOut
from app.Schema.product_schema import ProductOut


class RecommendationRequest(BaseModel):
    perfil: str = Field(examples=["gaming"])
    presupuesto_usd: float = Field(ge=0, le=100_000, examples=[1200])
    marca_cpu: Literal["AMD", "Intel"] | None = None
    marca_gpu: Literal["NVIDIA", "AMD", "Intel"] | None = None


class ProfileOut(BaseModel):
    key: str
    nombre: str
    descripcion: str
    icono: str
    presupuesto_minimo_usd: float | None
    requiere_gpu: bool


class WarningOut(BaseModel):
    rule_id: str
    mensaje: str
    explicacion: str


class RecommendationOption(BaseModel):
    tipo: Literal["principal", "economica", "rendimiento"]
    etiqueta: str
    # Mismo formato que usa el Builder para guardar o evaluar
    items: list[BuildItemIn]
    productos: list[ProductOut]
    total: float
    uso_presupuesto: float
    puntaje: float
    compatibilidad: BuildCompatibilityResultOut
    por_que: list[str]
    advertencias: list[WarningOut]
    resumen: str


class ProfileRef(BaseModel):
    key: str
    nombre: str


class RecommendationResponse(BaseModel):
    perfil: ProfileRef
    presupuesto_usd: float
    marca_cpu: str | None
    marca_gpu: str | None
    opciones: list[RecommendationOption]
