import type { Product } from '../api';

export type BuilderCategory =
  | 'cpu' | 'gpu' | 'placa_madre' | 'ram'
  | 'almacenamiento' | 'refrigeracion' | 'fuente';

export interface BuilderCategoryConfig {
  value: BuilderCategory;
  label: string;
  shortLabel: string;
  code: string;
  description: string;
}

export interface SelectedProduct {
  product: Product;
  quantity: number;
}

export interface BuildItemInput {
  product_id: number;
  quantity: number;
}

export interface CompatibilityRule {
  rule_id: string;
  /** review_required: la regla no se pudo verificar por falta de datos (no es una incompatibilidad). */
  status: 'compatible' | 'incompatible' | 'warning' | 'review_required';
  message: string;
  components: string[];
}

export interface CompatibilityResult {
  status: 'compatible' | 'incompatible' | 'warning' | 'review_required';
  is_compatible: boolean;
  summary: string;
  total_rules: number;
  compatible_count: number;
  incompatible_count: number;
  warning_count: number;
  results: CompatibilityRule[];
}
