import { category, escapeHtml, price } from '../format';
import { heartButton, paintFavorites } from '../favorites';
import {
  calculateComponentCount,
  calculateTotal,
  compatibilityPercent,
} from './calculations';
import { BUILDER_CATEGORIES } from './constants';
import type {
  BuilderCategory,
  CompatibilityResult,
  SelectedProduct,
} from './types';

export interface BuilderViewElements {
  categoryList: HTMLElement;
  selectedList: HTMLElement;
  totalElement: HTMLElement;
  componentCountElement: HTMLElement;
  viewerCountElement: HTMLElement;
  saveFeedback: HTMLElement;
  compatibilityPercent: HTMLElement;
  compatibilityMeter: HTMLElement;
  compatibilityMeterFill: HTMLElement;
  compatibilitySummary: HTMLElement;
  compatibilityCounts: HTMLElement;
  compatibilityPurchaseWarning: HTMLElement;
  compatibilityResults: HTMLElement;
  panelTitle: HTMLElement;
  specificationsView: HTMLElement;
  diagnosticsView: HTMLElement;
  panelToggle: HTMLButtonElement;
}

export function renderSidebar(
  view: BuilderViewElements,
  activeCategory: BuilderCategory,
  selected: Map<number, SelectedProduct>,
): void {
  view.categoryList.querySelectorAll<HTMLButtonElement>('[data-category]').forEach((button) => {
    const categoryValue = button.dataset.category as BuilderCategory;
    const active = categoryValue === activeCategory;
    const hasSelected = [...selected.values()].some(
      ({ product }) => product.category === categoryValue,
    );
    const state = button.querySelector<HTMLElement>('[data-category-state]');

    button.classList.toggle('is-active', active);
    button.classList.toggle('is-complete', hasSelected);
    button.setAttribute('aria-pressed', String(active));
    state?.classList.toggle('text-rose-400', hasSelected);

    if (state) state.textContent = hasSelected ? 'SELECCIONADO' : 'PENDIENTE';
  });
}

export function renderSelected(
  view: BuilderViewElements,
  selected: Map<number, SelectedProduct>,
  activeCategory: BuilderCategory,
): void {
  const items = [...selected.values()];

  if (!items.length) {
    view.selectedList.innerHTML = `
      <p class="my-3 text-xs leading-relaxed text-ink-400">
        Selecciona componentes para ver aquí sus especificaciones.
      </p>`;
  } else {
    view.selectedList.innerHTML = items.map(({ product, quantity }) => {
      return `
        <article class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1
          border-b border-ink-800 py-3">
          <div class="col-span-2 flex min-w-0 items-center justify-between">
            <span class="font-mono text-[9px] tracking-wider text-violet-300">
              ${escapeHtml(category(product.category).code)}
            </span>
            <span class="flex items-center gap-1">
            ${heartButton('product', product.id, product.name, 'size-8! border-0')}
            <button type="button" class="grid size-8 place-items-center
              rounded-sm text-lg text-ink-400 hover:bg-ink-800 hover:text-rose-400"
              data-remove-product="${product.id}"
              aria-label="Retirar ${escapeHtml(product.name)}">×</button>
            </span>
          </div>
          <strong class="col-span-2 text-xs font-semibold leading-snug text-ink-100">
            ${escapeHtml(product.name)}
          </strong>
          <small class="truncate text-[10px] text-ink-400">
            ${escapeHtml(product.brand)} · ${quantity}
            ${quantity === 1 ? 'unidad' : 'unidades'}
          </small>
          <span class="col-start-2 row-start-3 text-right font-mono text-[10px]
            font-semibold text-rose-400">
            ${price(Number(product.price) * quantity)}
          </span>
        </article>`;
    }).join('');
    void paintFavorites(view.selectedList);
  }

  const total = calculateTotal(items);
  const count = calculateComponentCount(items);
  view.totalElement.textContent = price(total);
  view.componentCountElement.textContent =
    `${count} ${count === 1 ? 'COMPONENTE' : 'COMPONENTES'}`;
  view.viewerCountElement.textContent =
    `${count} ${count === 1 ? 'COMPONENTE' : 'COMPONENTES'}`;
  renderSidebar(view, activeCategory, selected);
}

export function setFeedback(
  view: BuilderViewElements,
  message: string,
  isError = false,
): void {
  view.saveFeedback.textContent = message;
  view.saveFeedback.classList.toggle('text-danger', isError);
  view.saveFeedback.classList.toggle('text-ok', !isError);
}

// DEF-012: el color sigue el estado global del diagnóstico, no el porcentaje.
const STATUS_TONES: Record<CompatibilityResult['status'] | 'pending', { text: string; bar: string }> = {
  compatible: { text: 'text-ok', bar: 'bg-ok' },
  warning: { text: 'text-warn', bar: 'bg-warn' },
  incompatible: { text: 'text-danger', bar: 'bg-danger' },
  review_required: { text: 'text-ink-200', bar: 'bg-ink-400' },
  pending: { text: 'text-ink-400', bar: 'bg-ink-700' },
};

export function setCompatibilityState(
  view: BuilderViewElements,
  summary: string,
  percent: number | null = null,
  status: CompatibilityResult['status'] | 'pending' = 'pending',
): void {
  const tone = STATUS_TONES[percent === null ? 'pending' : status];
  view.compatibilityPercent.textContent =
    percent === null ? '--%' : `${percent}% compatible`;
  view.compatibilityPercent.className =
    `whitespace-nowrap font-mono text-xs font-bold ${tone.text}`;
  view.compatibilityPercent.dataset.status = percent === null ? 'pending' : status;
  view.compatibilityMeterFill.className =
    `block h-full rounded-full ${tone.bar} transition-[width]`;
  view.compatibilityMeterFill.style.width = `${percent ?? 0}%`;
  view.compatibilityMeter.setAttribute('aria-valuenow', String(percent ?? 0));
  view.compatibilityMeter.setAttribute(
    'aria-valuetext',
    percent === null ? 'Compatibilidad pendiente' : `${percent}% de compatibilidad`,
  );
  view.compatibilitySummary.textContent = summary;
  view.compatibilityCounts.replaceChildren();
  view.compatibilityPurchaseWarning.hidden = true;
}

const RULE_TONES = {
  incompatible: { border: 'border-danger', text: 'text-danger', title: 'INCOMPATIBILIDAD' },
  warning: { border: 'border-warn', text: 'text-warn', title: 'ADVERTENCIA' },
  review_required: { border: 'border-ink-500', text: 'text-ink-200', title: 'FALTA INFORMACIÓN' },
} as const;

export function renderCompatibility(
  view: BuilderViewElements,
  result: CompatibilityResult,
): void {
  const percent = compatibilityPercent(result);
  setCompatibilityState(view, result.summary, percent, result.status);
  const incompatibleCount = Math.max(0, Math.trunc(result.incompatible_count));
  const warningCount = Math.max(0, Math.trunc(result.warning_count));
  const reviewCount = result.results.filter(({ status }) => status === 'review_required').length;
  const counts = [
    incompatibleCount > 0
      ? `<span class="font-semibold text-danger">${incompatibleCount} ${
        incompatibleCount === 1 ? 'incompatibilidad' : 'incompatibilidades'
      }</span>`
      : '',
    warningCount > 0
      ? `<span class="font-semibold text-warn">${warningCount} ${
        warningCount === 1 ? 'advertencia' : 'advertencias'
      }</span>`
      : '',
    reviewCount > 0
      ? `<span class="font-semibold text-ink-200">${reviewCount} sin verificar por falta de datos</span>`
      : '',
  ].filter(Boolean);

  view.compatibilityCounts.innerHTML = counts.length
    ? counts.join('')
    : result.status === 'review_required'
      ? '<span class="text-ink-200">Requiere revisión: faltan datos técnicos para verificar todo</span>'
      : '<span class="text-ok">Sin incidencias</span>';
  view.compatibilityPurchaseWarning.hidden = incompatibleCount === 0;

  const visibleResults = result.results.filter(
    ({ status: ruleStatus }) => ruleStatus !== 'compatible',
  );
  view.compatibilityResults.innerHTML = visibleResults.length
    ? visibleResults.map((rule) => {
      const tone = RULE_TONES[rule.status as Exclude<typeof rule.status, 'compatible'>];

      return `
        <article class="rounded-sm border-l-2 ${tone.border} bg-ink-850 p-3">
          <h3 class="mb-1 font-mono text-[9px] font-semibold tracking-wider ${tone.text}">
            ${tone.title}
          </h3>
          <p class="text-xs leading-relaxed text-ink-200">${escapeHtml(rule.message)}</p>
        </article>`;
    }).join('')
    : `<p class="my-3 text-xs leading-relaxed text-ink-400">
        No se detectaron advertencias ni incompatibilidades.
      </p>`;
}

export function showDiagnostics(
  view: BuilderViewElements,
  show: boolean,
): void {
  view.specificationsView.hidden = show;
  view.specificationsView.classList.toggle('hidden', show);
  view.diagnosticsView.hidden = !show;
  view.diagnosticsView.classList.toggle('hidden', !show);
  view.panelTitle.textContent = show ? 'DIAGNÓSTICO' : 'ESPECIFICACIONES';
  view.panelToggle.textContent = show ? 'VER ESPECIFICACIONES' : 'VER DIAGNÓSTICO';
  view.panelToggle.setAttribute('aria-controls', show
    ? 'builder-specifications-view'
    : 'builder-diagnostics-view');
  view.panelToggle.setAttribute('aria-pressed', String(show));
}
