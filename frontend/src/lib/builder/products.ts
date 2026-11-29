import { api, type Page, type Product } from '../api';
import { category, escapeHtml, price, productImage } from '../format';
import { formatSpec } from '../specs';
import { SINGLE_UNIT_CATEGORIES } from './constants';
import type { BuilderCategory } from './types';

const DETAIL_FIELDS: Record<BuilderCategory, readonly [string, string][]> = {
  cpu: [
    ['Socket', 'socket'],
    ['Núcleos', 'cores'],
    ['Hilos', 'threads'],
    ['Frecuencia base (GHz)', 'base_clock_ghz'],
    ['Frecuencia turbo (GHz)', 'boost_clock_ghz'],
    ['TDP (W)', 'tdp_w'],
  ],
  gpu: [
    ['Memoria de video (GB)', 'vram_gb'],
    ['Interfaz', 'interface'],
    ['Consumo (W)', 'board_power_w'],
    ['Fuente recomendada (W)', 'recommended_psu_w'],
    ['Largo (mm)', 'length_mm'],
  ],
  placa_madre: [
    ['Socket', 'socket'],
    ['Chipset', 'chipset'],
    ['Formato', 'form_factor'],
    ['Tipo de memoria', 'memory_type'],
    ['Memoria máxima (GB)', 'max_memory_gb'],
  ],
  ram: [
    ['Capacidad total (GB)', 'total_capacity_gb'],
    ['Tipo de memoria', 'memory_type'],
    ['Frecuencia (MHz)', 'frequency_mhz'],
    ['Latencia CAS (CL)', 'cas_latency_cl'],
    ['Formato', 'form_factor'],
  ],
  almacenamiento: [
    ['Capacidad (GB)', 'capacity_gb'],
    ['Tipo', 'storage_type'],
    ['Interfaz', 'interface'],
    ['Formato', 'form_factor'],
  ],
  refrigeracion: [
    ['Tipo de refrigeración', 'cooling_type'],
    ['Sockets compatibles', 'supported_sockets'],
    ['Capacidad térmica (W)', 'tdp_rating_w'],
    ['Tamaño del radiador (mm)', 'radiator_size_mm'],
  ],
  fuente: [
    ['Potencia (W)', 'wattage_w'],
    ['Certificación', 'certification'],
    ['Conectores de energía', 'power_connectors'],
  ],
};

export async function getBuilderProducts(
  selectedCategory: BuilderCategory,
  search = '',
): Promise<Page<Product>> {
  return api<Page<Product>>('/products', {
    query: {
      category: selectedCategory,
      search: search.trim() || undefined,
      is_builder_eligible: true,
      skip: 0,
      limit: 40,
    },
  });
}

export function renderProductCard(product: Product, selected: boolean): string {
  const imageMarkup = productImage(product, 'text-sm', 'p-1');

  const unavailable = product.stock <= 0;
  const selectedStyles = selected
    ? 'is-selected border-rose-400 ring-1 ring-rose-400/60 shadow-[0_0_18px_rgba(255,45,149,0.35)]'
    : 'border-ink-800';
  const hoverStyle = selected ? 'hover:border-rose-300' : 'hover:border-violet-400';
  const actionLabel = unavailable
    ? `${product.name}: sin stock`
    : selected && SINGLE_UNIT_CATEGORIES.has(product.category)
      ? `${product.name}: ya seleccionado; solo se permite una unidad`
      : selected
        ? `Agregar otra unidad de ${product.name}`
        : `Agregar ${product.name}`;
  const detailRows = DETAIL_FIELDS[product.category as BuilderCategory]
    .map(([label, key]) => {
      const value = product.specs[key];
      const formatted = value === null || value === undefined || value === ''
        ? 'No especificado'
        : formatSpec(value) || 'No especificado';
      return `<div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2 py-1">
        <dt class="text-ink-400">${escapeHtml(label)}</dt>
        <dd class="break-words text-right font-mono text-ink-100">${escapeHtml(formatted)}</dd>
      </div>`;
    })
    .join('');

  return `
    <article class="builder-catalog-card">
      <div class="builder-catalog-card__inner">
        <div class="builder-catalog-card__face builder-catalog-card__front"
          data-card-face="front" aria-hidden="false">
          <button type="button"
            class="product-card group relative grid h-full min-h-37.5 min-w-0 w-full
              grid-cols-[104px_minmax(0,1fr)] items-stretch gap-3 rounded-sm border
              bg-ink-900 p-2.5 pb-8 text-left text-ink-100 transition
              hover:-translate-y-0.5 ${hoverStyle}
              focus-visible:outline-2 focus-visible:outline-rose-400
              disabled:cursor-not-allowed disabled:opacity-50 ${selectedStyles}"
            data-add-product="${product.id}"
            aria-pressed="${selected}"
            ${unavailable ? 'disabled' : ''}>
            <span class="grid min-h-31.5 min-w-0 place-items-center overflow-hidden
              rounded-sm bg-ink-850">${imageMarkup}</span>
            <span class="sr-only">${escapeHtml(actionLabel)}. </span>
            <span class="relative flex min-w-0 flex-col items-start gap-1.5 pb-5" aria-hidden="true">
              ${selected
                ? `<span class="rounded-sm bg-rose-500 px-1.5 py-0.5 font-mono
                    text-[7px] font-semibold tracking-wide text-white
                    shadow-[0_0_10px_rgba(255,45,149,0.45)]">SELECCIONADO</span>`
                : ''}
              <span class="w-full min-w-0 truncate font-mono text-[8px] uppercase tracking-wide text-ink-400">
                ${escapeHtml(product.brand)} · ${escapeHtml(category(product.category).code)}
              </span>
              <span class="w-full min-w-0 break-words line-clamp-2 text-xs font-semibold leading-snug text-ink-100"
                title="${escapeHtml(product.name)}">${escapeHtml(product.name)}</span>
              <span class="mt-auto flex w-full min-w-0 flex-wrap items-baseline justify-between gap-x-1.5 gap-y-0.5">
                <strong class="min-w-0 break-words font-mono text-[11px] font-semibold
                  ${selected ? 'text-rose-400 drop-shadow-[0_0_8px_rgba(255,45,149,0.45)]' : ''}">
                  ${price(Number(product.price))}
                </strong>
                <small class="max-w-full break-words text-right font-mono text-[8px] text-ink-400">
                  ${unavailable ? 'SIN STOCK' : `${product.stock} DISP.`}
                </small>
              </span>
              ${selected ? '' : `<span class="absolute bottom-0 left-0 font-mono
                text-[8px] font-semibold tracking-wide text-violet-300"
                aria-hidden="true">${unavailable ? 'AGOTADO' : '+'}</span>`}
            </span>
          </button>
          <button type="button"
            class="builder-catalog-card__details font-mono text-[8px] font-semibold
              tracking-wide text-violet-300 hover:text-violet-200
              focus-visible:outline-2 focus-visible:outline-rose-400"
            data-show-details
            aria-label="Ver detalles de ${escapeHtml(product.name)}">
            VER DETALLES
          </button>
        </div>
        <div class="builder-catalog-card__face builder-catalog-card__back"
          data-card-face="back" aria-hidden="true" inert>
          <div class="flex min-h-0 flex-1 flex-col">
            <p class="font-mono text-[8px] uppercase tracking-wide text-violet-300">
              ${escapeHtml(product.brand)} · ${escapeHtml(category(product.category).code)}
            </p>
            <h3 class="mt-1 line-clamp-1 text-[11px] font-semibold text-ink-100"
              title="${escapeHtml(product.name)}">${escapeHtml(product.name)}</h3>
            <dl class="mt-2 divide-y divide-ink-800 border-y border-ink-800 text-[9px] leading-tight">
              ${detailRows}
            </dl>
            <button type="button"
              class="mt-auto min-h-9 rounded-sm border border-ink-700 px-3
                font-mono text-[9px] font-semibold tracking-wide text-ink-100
                hover:border-violet-400 hover:text-violet-200
                focus-visible:outline-2 focus-visible:outline-rose-400"
              data-hide-details>
              VOLVER
            </button>
          </div>
        </div>
      </div>
    </article>`;
}
