// Presentación de builds reutilizable (Mis configuraciones, página pública, foro, asesorías).
import { api, tokens, type Build } from './api';
import { category, escapeHtml, price } from './format';
import type { CompatibilityResult } from './builder/types';
import { badge } from './ui';

export function buildItemsList(build: Build): string {
  return `<ul class="divide-y divide-ink-800 text-sm">
    ${build.items.map((item) => `
      <li class="flex items-baseline justify-between gap-3 py-2">
        <span class="min-w-0"><span class="mr-2 font-mono text-[11px] text-violet-300">${escapeHtml(category(item.product.category).code)}</span>
          <a href="/producto?id=${item.product.id}" class="hover:text-violet-300">${escapeHtml(item.product.name)}</a>${item.quantity > 1 ? ` <span class="text-ink-400">×${item.quantity}</span>` : ''}</span>
        <span class="shrink-0 font-mono text-xs text-ink-200">${price(item.subtotal)}</span>
      </li>`).join('')}
  </ul>`;
}

/** Tarjeta compacta de build (adjunta en el foro o recomendada en una asesoría). */
export function buildCard(build: Build, actions = ''): string {
  return `
    <article class="rounded-md border border-violet-500/30 bg-ink-950/60 p-4">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p class="label text-violet-300">Build #${build.id} // ${escapeHtml(build.owner.username)}</p>
          <h3 class="mt-1 font-semibold"><a href="/build/${build.id}" class="hover:text-violet-300">${escapeHtml(build.name)}</a></h3>
        </div>
        <p class="font-mono text-lg font-semibold">${price(build.total_price)}</p>
      </div>
      <div class="mt-3">${buildItemsList(build)}</div>
      <div class="mt-3 flex flex-wrap gap-2">
        <a href="/builder?build=${build.id}" class="btn-ghost min-h-0 px-3 py-1.5 text-xs">Abrir en el Builder</a>
        ${actions}
      </div>
    </article>`;
}

/** Diagnóstico de una build (requiere sesión); null si no se puede evaluar. */
export async function buildCompatibility(build: Build): Promise<CompatibilityResult | null> {
  if (!tokens.access || !build.items.length) return null;
  try {
    return await api<CompatibilityResult>('/builds/compatibility', {
      method: 'POST',
      json: { items: build.items.map((i) => ({ product_id: i.product.id, quantity: i.quantity })) },
    });
  } catch {
    return null;
  }
}

export function compatibilityBadge(result: CompatibilityResult | null): string {
  return result ? badge(result.status) : '<span class="font-mono text-[11px] text-ink-400">SIN DIAGNÓSTICO</span>';
}
