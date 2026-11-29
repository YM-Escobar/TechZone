import { resolveImageUrl, type Product } from './api';
import { heartButton } from './fav-markup';

// Mismos valores que ProductCategory en el backend (app/Models/product.py)
export const CATEGORIES = [
  { value: 'cpu', label: 'Procesadores', code: 'CPU' },
  { value: 'gpu', label: 'Tarjetas de video', code: 'GPU' },
  { value: 'placa_madre', label: 'Placas madre', code: 'MB' },
  { value: 'ram', label: 'Memoria RAM', code: 'RAM' },
  { value: 'almacenamiento', label: 'Almacenamiento', code: 'SSD' },
  { value: 'fuente', label: 'Fuentes de poder', code: 'PSU' },
  { value: 'gabinete', label: 'Gabinetes', code: 'CASE' },
  { value: 'refrigeracion', label: 'Refrigeración', code: 'COOL' },
  { value: 'monitor', label: 'Monitores', code: 'MON' },
  { value: 'periferico', label: 'Periféricos', code: 'PER' },
] as const;

export function category(value: string) {
  return CATEGORIES.find((c) => c.value === value) ?? { value, label: value, code: value.toUpperCase() };
}

// Moneda de los precios; cámbiala aquí si la tienda usa otra
const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol' });

export function price(value: number): string {
  return money.format(value);
}

export function date(value: string): string {
  return new Date(value).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

export function stockLabel(stock: number): { text: string; tone: string } {
  if (stock <= 0) return { text: 'Sin stock', tone: 'text-danger' };
  if (stock <= 5) return { text: `Quedan ${stock}`, tone: 'text-warn' };
  return { text: 'En stock', tone: 'text-ok' };
}

const ILLUSTRATED = new Set(['cpu', 'gpu', 'placa_madre', 'ram', 'almacenamiento', 'fuente', 'refrigeracion']);

/** Ilustración propia de la categoría (respaldo cuando el producto no tiene imagen). */
export function categoryIllustration(value: string): string | null {
  return ILLUSTRATED.has(value) ? `/img/productos/_categorias/${value}.svg` : null;
}

// Si la imagen propia de un producto no carga, se cambia por la ilustración de su categoría.
// El evento error no burbujea: se escucha en captura una sola vez para toda la página.
if (typeof document !== 'undefined') {
  document.addEventListener('error', (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement)) return;
    const fallback = img.dataset.fallbackSrc;
    if (fallback && !img.src.endsWith(fallback)) img.src = fallback;
  }, true);
}

/** Imagen del producto; si no tiene (o no carga), la ilustración de su categoría (o el código sobre fondo rayado). */
export function productImage(p: Product, sizeClass = 'text-2xl', padding = 'p-4'): string {
  const fallback = categoryIllustration(p.category);
  const src = resolveImageUrl(p.image_url) ?? fallback;
  if (src) {
    const fallbackAttr = fallback && src !== fallback ? ` data-fallback-src="${escapeHtml(fallback)}"` : '';
    return `<img src="${escapeHtml(src)}" alt="${escapeHtml(p.name)}" width="800" height="800" loading="lazy" decoding="async" class="h-full w-full object-contain ${padding}"${fallbackAttr} />`;
  }
  return `<div class="hatch flex h-full w-full items-center justify-center">
    <span class="font-mono ${sizeClass} font-medium tracking-widest text-ink-700">${escapeHtml(category(p.category).code)}</span>
  </div>`;
}

export function productCard(p: Product): string {
  const stock = stockLabel(p.stock);
  return `<div class="relative border-r border-b border-ink-800">
  <div class="absolute right-3 top-3 z-10">${heartButton('product', p.id, p.name)}</div>
  <a href="/producto?id=${p.id}" class="group relative flex h-full flex-col bg-ink-950 transition duration-200 hover:z-[1] hover:-translate-y-1 hover:bg-ink-900 hover:shadow-[0_18px_40px_-18px_rgba(139,92,246,0.55)]">
    ${p.is_builder_eligible ? '<span class="absolute left-3 top-3 z-[1] border border-ok/40 bg-ink-950/90 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-ok">Builder ✓</span>' : ''}
    <div class="aspect-[4/3] border-b border-ink-800 bg-ink-900">${productImage(p)}</div>
    <div class="flex flex-1 flex-col gap-1 p-4">
      <p class="label">${escapeHtml(p.brand)} · ${escapeHtml(category(p.category).code)}</p>
      <h3 class="line-clamp-2 text-[15px] font-medium leading-snug text-ink-100 group-hover:text-violet-300">${escapeHtml(p.name)}</h3>
      <div class="mt-auto flex items-end justify-between gap-2 pt-3">
        <span class="font-mono text-lg font-medium text-ink-100">${price(p.price)}</span>
        <span class="font-mono text-[11px] ${stock.tone}">${stock.text}</span>
      </div>
    </div>
  </a>
  </div>`;
}
