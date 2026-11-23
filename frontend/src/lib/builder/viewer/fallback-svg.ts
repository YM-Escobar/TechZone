// Respaldo sin WebGL (o si se pierde el contexto): isométrico 2.5D en SVG con los mismos estados de color.
// No importa three: se puede cargar aunque el visor 3D no esté disponible.
import { escapeHtml } from '../../format';
import { BUILDER_CATEGORIES } from '../constants';
import type { BuilderController } from '../events';
import type { BuilderCategory, CompatibilityResult } from '../types';

// Cajas isométricas por categoría: [x, y, z, ancho, alto, fondo] en una retícula simple
const BOXES: Record<BuilderCategory, [number, number, number, number, number, number]> = {
  placa_madre: [0, 14, 0, 1, 30, 24],
  cpu: [1, 32, 6, 2, 4, 4],
  refrigeracion: [3, 30, 5, 12, 10, 6],
  ram: [1, 30, 13, 3, 12, 3],
  almacenamiento: [1, 26, 3, 1, 2, 7],
  gpu: [1, 20, 0, 12, 4, 26],
  fuente: [2, 2, 0, 15, 9, 14],
};
const ENGINE: Record<string, BuilderCategory> = {
  cpu: 'cpu', motherboard: 'placa_madre', ram: 'ram', gpu: 'gpu', storage: 'almacenamiento', psu: 'fuente', cooling: 'refrigeracion',
};

function iso(x: number, y: number, z: number): [number, number] {
  return [(x - z) * 8.6 + 300, (x + z) * 5 - y * 9.6 + 330];
}

function prism([x, y, z, w, h, d]: (typeof BOXES)[BuilderCategory], cls: string): string {
  const p = (a: number, b: number, c: number) => iso(a, b, c).join(',');
  const top = [p(x, y + h, z), p(x + w, y + h, z), p(x + w, y + h, z + d), p(x, y + h, z + d)].join(' ');
  const left = [p(x, y, z + d), p(x + w, y, z + d), p(x + w, y + h, z + d), p(x, y + h, z + d)].join(' ');
  const right = [p(x + w, y, z), p(x + w, y, z + d), p(x + w, y + h, z + d), p(x + w, y + h, z)].join(' ');
  return `<g class="${cls}"><polygon class="f-top" points="${top}"/><polygon class="f-left" points="${left}"/><polygon class="f-right" points="${right}"/></g>`;
}

export function mountFallback(slot: HTMLElement, controller: BuilderController, reason: string): () => void {
  const host = document.createElement('div');
  host.className = 'builder-viewer__fallback';
  slot.append(host);

  const render = () => {
    const selection = controller.getSelection();
    const diagnostic: CompatibilityResult | null = controller.getDiagnostic();
    const states = new Map<BuilderCategory, string>();
    for (const rule of diagnostic?.results ?? []) {
      if (rule.status !== 'incompatible' && rule.status !== 'warning') continue;
      for (const c of rule.components) {
        const category = ENGINE[c];
        if (!category) continue;
        if (rule.status === 'incompatible' || states.get(category) !== 'is-danger') {
          states.set(category, rule.status === 'incompatible' ? 'is-danger' : 'is-warn');
        }
      }
    }
    const present = new Set(selection.map((item) => item.product.category));
    const ordered: BuilderCategory[] = ['fuente', 'placa_madre', 'almacenamiento', 'gpu', 'cpu', 'ram', 'refrigeracion'];
    const caseBox = prism([0, 0, 0, 18, 44, 30], 'iso-case');
    host.innerHTML = `
      <svg viewBox="40 0 520 460" role="img" aria-label="Vista isométrica del ensamble">
        ${caseBox}
        ${ordered.map((category) => prism(BOXES[category], present.has(category)
          ? `iso-part ${states.get(category) ?? (diagnostic?.status === 'review_required' ? 'is-review' : '')}`
          : 'iso-ghost')).join('')}
      </svg>
      <p class="builder-viewer__fallback-note">${escapeHtml(reason)} · ${present.size}/${BUILDER_CATEGORIES.length} piezas</p>`;
  };

  const off = [controller.events.on('selection', render), controller.events.on('diagnostic', render)];
  render();
  return () => {
    off.forEach((fn) => fn());
    host.remove();
  };
}
