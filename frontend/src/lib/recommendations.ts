// Cliente del recomendador (POST /api/recommendations y GET /api/recommendations/perfiles).
import { api, ApiError, type Product } from './api';
import type { BuildItemInput, CompatibilityResult } from './builder/types';

export interface UsageProfile {
  key: string;
  nombre: string;
  descripcion: string;
  icono: string;
  presupuesto_minimo_usd: number | null;
  requiere_gpu: boolean;
}

export interface RecommendationOption {
  tipo: 'principal' | 'economica' | 'rendimiento';
  etiqueta: string;
  items: BuildItemInput[];
  productos: Product[];
  total: number;
  uso_presupuesto: number;
  puntaje: number;
  compatibilidad: CompatibilityResult;
  por_que: string[];
  advertencias: { rule_id: string; mensaje: string; explicacion: string }[];
  resumen: string;
}

export interface RecommendationResponse {
  perfil: { key: string; nombre: string };
  presupuesto_usd: number;
  marca_cpu: string | null;
  marca_gpu: string | null;
  opciones: RecommendationOption[];
}

export interface RecommendationRequest {
  perfil: string;
  presupuesto_usd: number;
  marca_cpu?: string | null;
  marca_gpu?: string | null;
}

/** Error 422 del recomendador con el presupuesto mínimo viable para el perfil. */
export class InsufficientBudgetError extends Error {
  constructor(message: string, public minimum: number | null) {
    super(message);
  }
}

let profilesCache: Promise<UsageProfile[]> | null = null;

export function getProfiles(): Promise<UsageProfile[]> {
  profilesCache ??= api<UsageProfile[]>('/recommendations/perfiles', { auth: false }).catch((error) => {
    profilesCache = null;
    throw error;
  });
  return profilesCache;
}

export async function recommend(request: RecommendationRequest): Promise<RecommendationResponse> {
  try {
    return await api<RecommendationResponse>('/recommendations', {
      method: 'POST',
      json: {
        perfil: request.perfil,
        presupuesto_usd: request.presupuesto_usd,
        marca_cpu: request.marca_cpu || null,
        marca_gpu: request.marca_gpu || null,
      },
      auth: false,
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 422 && error.body && typeof error.body === 'object') {
      const minimum = (error.body as { presupuesto_minimo_usd?: number | null }).presupuesto_minimo_usd ?? null;
      throw new InsufficientBudgetError(error.message, minimum);
    }
    throw error;
  }
}

export const BUDGET_MIN = 300;
export const BUDGET_MAX = 5000;

/** URL del Builder que genera el ensamble al abrirse. */
export function builderUrl(request: RecommendationRequest): string {
  const params = new URLSearchParams({ perfil: request.perfil, presupuesto: String(Math.round(request.presupuesto_usd)) });
  if (request.marca_cpu) params.set('marca_cpu', request.marca_cpu);
  if (request.marca_gpu) params.set('marca_gpu', request.marca_gpu);
  return `/builder?${params}`;
}

/** URL del Builder con un ensamble exacto (lista de productos). */
export function builderItemsUrl(items: BuildItemInput[]): string {
  return `/builder?items=${items.map((item) => item.product_id).join(',')}`;
}
