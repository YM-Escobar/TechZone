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

const CARD_FACE = 'rounded-md border border-violet-500/30 bg-ink-950/60 p-4';

function buildCardBody(build: Build, actions: string): string {
  return `
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p class="label text-violet-300">Build #${build.id} // ${escapeHtml(build.owner.username)}</p>
          <h3 class="mt-1 font-semibold"><a href="/build/${build.id}" class="hover:text-violet-300">${escapeHtml(build.name)}</a></h3>
        </div>
        <p class="font-mono text-lg font-semibold">${price(build.total_price)}</p>
      </div>
      <div class="mt-3">${buildItemsList(build)}</div>
      <div class="mt-3 flex flex-wrap items-center gap-2">
        <a href="/builder?build=${build.id}" class="btn-ghost min-h-0 px-3 py-1.5 text-xs">Abrir en el Builder</a>
        ${actions}
      </div>`;
}

/**
 * Tarjeta compacta de build (adjunta en el foro o recomendada en una asesoría).
 * Con `flip` (listados de builds públicas) se voltea con «Ver detalles».
 */
export function buildCard(build: Build, actions = '', { flip = false } = {}): string {
  if (!flip) return `<article class="${CARD_FACE}">${buildCardBody(build, actions)}</article>`;
  const id = `public-build-${build.id}`;
  return flipCard({
    id,
    front: buildCardBody(build, `${actions}<span class="ml-auto">${flipToggle(id)}</span>`),
    back: `<p class="label text-violet-300">Build #${build.id} // Detalles</p>
      <h3 class="mt-1 mb-2 font-semibold">${escapeHtml(build.name)}</h3>
      ${buildDetails(build)}`,
    faceClasses: CARD_FACE,
  });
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

const PART_ORDER: [string, string][] = [
  ['cpu', 'CPU'],
  ['gpu', 'GPU'],
  ['ram', 'RAM'],
  ['almacenamiento', 'Almacenamiento'],
  ['fuente', 'Fuente'],
  ['placa_madre', 'Placa base'],
];

/** Dato corto de una pieza para el reverso: capacidad y velocidad de la RAM, vatios de la fuente… */
function partDetail(item: Build['items'][number]): string {
  const specs = item.product.specs as Record<string, unknown>;
  const num = (key: string) => (typeof specs[key] === 'number' ? (specs[key] as number) : null);
  switch (item.product.category) {
    case 'ram': {
      const capacity = num('total_capacity_gb');
      const speed = num('frequency_mhz');
      return [capacity && `${capacity * item.quantity} GB`, speed && `${speed} MHz`].filter(Boolean).join(' · ');
    }
    case 'almacenamiento': {
      const gb = num('capacity_gb');
      return gb ? (gb >= 1000 ? `${gb / 1000} TB` : `${gb} GB`) : '';
    }
    case 'fuente': {
      const watts = num('wattage_w');
      return watts ? `${watts} W` : '';
    }
    default:
      return '';
  }
}

/** Reverso de la tarjeta de una build: piezas clave, total, compatibilidad y fecha. */
export function buildDetails(build: Build): string {
  const rows = PART_ORDER.map(([key, label]) => {
    const items = build.items.filter((item) => item.product.category === key);
    const value = items.length
      ? items.map((item) => {
        const detail = partDetail(item);
        return `${escapeHtml(item.product.name)}${detail ? ` <span class="text-ink-400">(${escapeHtml(detail)})</span>` : ''}`;
      }).join('<br />')
      : '<span class="text-ink-500">Sin elegir</span>';
    return `<div class="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-2 py-1.5"><dt class="font-mono text-[11px] uppercase tracking-wider text-violet-300">${label}</dt><dd class="min-w-0 text-ink-100">${value}</dd></div>`;
  }).join('');
  return `
    <dl class="divide-y divide-ink-800 text-sm">${rows}</dl>
    <div class="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-ink-800 pt-3">
      <p class="font-mono text-lg font-semibold">${price(build.total_price)} <span class="text-xs text-ink-400">USD</span></p>
      <span data-compat-back="${build.id}">${tokens.access ? '<span class="font-mono text-[11px] text-ink-500">EVALUANDO…</span>' : compatibilityBadge(null)}</span>
    </div>
    <p class="mt-2 text-xs text-ink-400">Actualizada el ${escapeHtml(new Date(build.updated_at).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }))}</p>`;
}

/** Botón «Ver detalles» para ubicar dentro del frente de una flipCard. */
export function flipToggle(id: string): string {
  return `<button type="button" class="build-flip__toggle" data-flip-toggle aria-expanded="false" aria-controls="${id}-back">Ver detalles</button>`;
}

/**
 * Tarjeta que se voltea con «Ver detalles» (el frente incluye flipToggle()). Ambas caras ocupan la misma celda,
 * así la tarjeta mide lo que la cara más alta y la cuadrícula no salta.
 */
export function flipCard({ id, front, back, faceClasses = '', containerClasses = '', attributes = '' }: {
  id: string;
  front: string;
  back: string;
  /** Clases de cada cara (borde, fondo, relleno). */
  faceClasses?: string;
  containerClasses?: string;
  attributes?: string;
}): string {
  return `
    <div class="build-flip ${containerClasses}" data-flip id="${id}" ${attributes}>
      <div class="build-flip__inner">
        <div class="build-flip__face build-flip__front ${faceClasses}" data-flip-face="front">
          ${front}
        </div>
        <div class="build-flip__face build-flip__back ${faceClasses}" data-flip-face="back" id="${id}-back" aria-hidden="true" inert>
          ${back}
          <button type="button" class="build-flip__toggle" data-flip-toggle aria-expanded="true" aria-controls="${id}-back">Volver</button>
        </div>
      </div>
    </div>`;
}

/** Activa el volteo en un contenedor (delegación: sirve para tarjetas que se pintan después). */
export function enableFlipCards(root: HTMLElement): void {
  root.addEventListener('click', (event) => {
    const toggle = (event.target as Element).closest<HTMLButtonElement>('[data-flip-toggle]');
    const card = toggle?.closest<HTMLElement>('[data-flip]');
    if (!toggle || !card) return;
    const flipped = card.classList.toggle('is-flipped');
    const front = card.querySelector<HTMLElement>('[data-flip-face="front"]')!;
    const back = card.querySelector<HTMLElement>('[data-flip-face="back"]')!;
    // La cara oculta no se lee ni recibe foco
    front.inert = flipped;
    front.setAttribute('aria-hidden', String(flipped));
    back.inert = !flipped;
    back.setAttribute('aria-hidden', String(!flipped));
    card.querySelectorAll('[data-flip-toggle]').forEach((button) => button.setAttribute('aria-expanded', String(flipped)));
    (flipped ? back : front).querySelector<HTMLButtonElement>('[data-flip-toggle]')?.focus({ preventScroll: true });
  });
}
