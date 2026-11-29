import type { CompatibilityResult, SelectedProduct } from './types';

export function calculateTotal(items: Iterable<SelectedProduct>): number {
  let total = 0;
  for (const item of items) total += Number(item.product.price) * item.quantity;
  return total;
}

export function calculateComponentCount(items: Iterable<SelectedProduct>): number {
  let total = 0;
  for (const item of items) total += item.quantity;
  return total;
}

/**
 * Porcentaje de reglas verificadas sin conflicto. Las reglas sin verificar
 * (falta de datos) no cuentan como aprobadas, así que un diagnóstico
 * «review_required» nunca llega al 100 %.
 */
export function compatibilityPercent(result: CompatibilityResult | null): number | null {
  if (!result || result.total_rules <= 0) return null;
  const unverified = Math.max(
    0,
    result.total_rules - result.compatible_count - result.warning_count - result.incompatible_count,
  );
  const percent = Math.max(0, Math.round(
    ((result.total_rules - result.incompatible_count - unverified) / result.total_rules) * 100,
  ));
  return result.status === 'review_required' ? Math.min(percent, 99) : percent;
}
