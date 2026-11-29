import { tokens, type Product } from '../api';
import { escapeHtml } from '../format';
import { BUILDER_CATEGORIES, DEFAULT_BUILD_NAME, SINGLE_UNIT_CATEGORIES } from './constants';
import { publicBuildUrl, saveBuilder, updateBuilder } from './builds';
import { toast } from '../ui';
import { getBuilderProducts, renderProductCard } from './products';
import { createCompatibilityUpdater } from './ui-compatibility';
import { renderCompatibility, renderSelected, setFeedback, showDiagnostics, type BuilderViewElements } from './ui-view';
import type { BuildItemInput, BuilderCategory, CompatibilityResult, SelectedProduct } from './types';
import { BuilderEmitter, type BuilderController } from './events';

export function initializeBuilder(root: HTMLElement): BuilderController | null {
  if (root.dataset.initialized === 'true') return null;

  const $ = <T extends HTMLElement>(selector: string): T => {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Builder: no se encontró ${selector}`);
    return element;
  };
  const view: BuilderViewElements = {
    categoryList: $('#builder-category-list'),
    selectedList: $('#builder-selected-list'),
    totalElement: $('#builder-total'),
    componentCountElement: $('#builder-component-count'),
    viewerCountElement: $('#builder-viewer-count'),
    saveFeedback: $('#builder-save-feedback'),
    compatibilityPercent: $('#compatibility-percent'),
    compatibilityMeter: $('#compatibility-meter'),
    compatibilityMeterFill: $('#compatibility-meter-fill'),
    compatibilitySummary: $('#compatibility-summary'),
    compatibilityCounts: $('#compatibility-counts'),
    compatibilityPurchaseWarning: $('#compatibility-purchase-warning'),
    compatibilityResults: $('#compatibility-results'),
    panelTitle: $('#builder-panel-title'),
    specificationsView: $('#builder-specifications-view'),
    diagnosticsView: $('#builder-diagnostics-view'),
    panelToggle: $<HTMLButtonElement>('#builder-panel-toggle'),
  };
  const productsResults = $('#builder-products-results');
  const productsCount = $('#builder-products-count');
  const productsTitle = $('#builder-products-title');
  const productsDescription = $('#builder-products-description');
  const productsSearch = $<HTMLInputElement>('#builder-products-search');
  const saveButton = $<HTMLButtonElement>('#builder-save');
  const buildName = $<HTMLInputElement>('#builder-name');
  const selected = new Map<number, SelectedProduct>();
  const events = new BuilderEmitter();
  let diagnostic: CompatibilityResult | null = null;
  const scheduleCompatibility = createCompatibilityUpdater(selected, view, (result) => {
    diagnostic = result;
    events.emit('diagnostic', result);
  });

  let activeCategory: BuilderCategory = 'cpu';
  let searchTerm = '';
  let products: Product[] = [];
  let requestSequence = 0;

  root.dataset.initialized = 'true';
  buildName.value = buildName.value || DEFAULT_BUILD_NAME;

  async function loadProducts(): Promise<void> {
    const sequence = ++requestSequence;
    products = [];
    productsResults.setAttribute('aria-busy', 'true');
    productsResults.innerHTML = `
      <div class="w-full min-w-62.5 border border-dashed border-ink-700
        p-7 text-center font-mono text-[9px] text-ink-400">
        CARGANDO CATÁLOGO…
      </div>`;
    const config = BUILDER_CATEGORIES.find((item) => item.value === activeCategory);
    productsTitle.textContent = config?.shortLabel ?? 'COMPONENTES';
    productsDescription.textContent =
      config?.description ?? 'Elige los componentes para tu ensamble.';

    try {
      const response = await getBuilderProducts(activeCategory, searchTerm);
      if (sequence !== requestSequence) return;

      products = response.items;
      productsResults.setAttribute('aria-busy', 'false');
      productsCount.textContent =
        `${response.total} ${response.total === 1 ? 'PRODUCTO ELEGIBLE' : 'PRODUCTOS ELEGIBLES'}`;

      if (!response.items.length) {
        productsResults.innerHTML = `
          <div class="w-full min-w-62.5 border border-dashed border-ink-700
            p-7 text-center text-xs text-ink-400">
            No hay productos elegibles para esta búsqueda.
          </div>`;
        return;
      }

      productsResults.innerHTML = response.items
        .map((product) => renderProductCard(product, selected.has(product.id)))
        .join('');
    } catch (error) {
      if (sequence !== requestSequence) return;
      productsResults.setAttribute('aria-busy', 'false');
      productsCount.textContent = 'NO SE PUDO CARGAR EL CATÁLOGO';
      productsResults.innerHTML = `
        <div class="w-full min-w-[250px] border border-danger/40
          bg-danger/10 p-7 text-center text-xs text-danger">
          ${escapeHtml(error instanceof Error ? error.message : 'Intenta de nuevo.')}
        </div>`;
    }
  }

  function addProduct(product: Product, refresh = true): Product[] {
    const existing = selected.get(product.id);
    const singleUnit = SINGLE_UNIT_CATEGORIES.has(product.category);
    const removed: Product[] = [];
    if (existing && (singleUnit || existing.quantity >= 20)) {
      productsCount.textContent = singleUnit ? 'Solo se permite una unidad de este componente.' : 'Máximo 20 unidades por componente.';
      return removed;
    }
    if (existing) {
      existing.quantity += 1;
    } else {
      if (SINGLE_UNIT_CATEGORIES.has(product.category)) {
        for (const [id, item] of selected) {
          if (item.product.category === product.category) {
            selected.delete(id);
            removed.push(item.product);
          }
        }
      }
      selected.set(product.id, { product, quantity: 1 });
    }

    if (refresh) {
      renderSelected(view, selected, activeCategory);
      void loadProducts();
      scheduleCompatibility();
      events.emit('selection', {
        selection: [...selected.values()],
        added: [product],
        removed: [],
        replaced: removed.map((before) => ({ before, after: product })),
        bulk: false,
      });
    }
    return removed;
  }

  function setActiveCategory(category: BuilderCategory): void {
    const config = BUILDER_CATEGORIES.find((item) => item.value === category);
    if (!config) return;
    activeCategory = config.value;
    searchTerm = '';
    productsSearch.value = '';
    renderSelected(view, selected, activeCategory);
    void loadProducts();
    events.emit('category', activeCategory);
  }

  view.categoryList.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>('[data-category]');
    if (!button) return;

    setActiveCategory(button.dataset.category as BuilderCategory);
  });

  productsSearch.addEventListener('input', () => {
    searchTerm = productsSearch.value.trim();
    void loadProducts();
  });

  productsResults.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const detailsButton = target.closest<HTMLButtonElement>('[data-show-details], [data-hide-details]');
    if (detailsButton) {
      const card = detailsButton.closest<HTMLElement>('.builder-catalog-card');
      const front = card?.querySelector<HTMLElement>('[data-card-face="front"]');
      const back = card?.querySelector<HTMLElement>('[data-card-face="back"]');
      if (!card || !front || !back) return;

      const flipped = card.classList.toggle('is-flipped');
      front.setAttribute('aria-hidden', String(flipped));
      back.setAttribute('aria-hidden', String(!flipped));
      front.inert = flipped;
      back.inert = !flipped;
      (flipped
        ? back.querySelector<HTMLButtonElement>('[data-hide-details]')
        : front.querySelector<HTMLButtonElement>('[data-show-details]'))?.focus();
      return;
    }

    const button = target.closest<HTMLButtonElement>('[data-add-product]');
    if (!button || button.disabled) return;

    const product = products.find((item) => item.id === Number(button.dataset.addProduct));
    if (product) addProduct(product);
  });

  view.selectedList.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>('[data-remove-product]');
    if (!button) return;

    const removed = selected.get(Number(button.dataset.removeProduct));
    selected.delete(Number(button.dataset.removeProduct));
    renderSelected(view, selected, activeCategory);
    void loadProducts();
    scheduleCompatibility();
    if (removed) {
      events.emit('selection', {
        selection: [...selected.values()], added: [], removed: [removed.product], replaced: [], bulk: false,
      });
    }
  });

  view.panelToggle.addEventListener('click', () => {
    showDiagnostics(view, Boolean(view.diagnosticsView.hidden));
  });

  // Build propia abierta o guardada en esta sesión: «Guardar» la actualiza en lugar de crear otra
  let currentBuild: { id: number; isPublic: boolean } | null = null;
  const saveHint = $('#builder-save-hint');
  const setCurrentBuild = (build: { id: number; is_public: boolean } | null) => {
    currentBuild = build ? { id: build.id, isPublic: build.is_public } : null;
    saveButton.textContent = currentBuild ? 'GUARDAR CAMBIOS' : 'GUARDAR';
    saveHint.textContent = currentBuild
      ? `Actualiza la build #${currentBuild.id} (${currentBuild.isPublic ? 'pública' : 'privada'}) en Mis configuraciones.`
      : 'Se guarda como una build nueva y privada en Mis configuraciones.';
  };

  /** Guarda la selección (crea o actualiza) y devuelve la build; null si falta algo. */
  async function persist(): Promise<{ id: number; is_public: boolean; created: boolean } | null> {
    if (!tokens.access) {
      setFeedback(view, 'Inicia sesión para guardar tu ensamble.', true);
      return null;
    }
    const name = buildName.value.trim();
    if (name.length < 2) {
      setFeedback(view, 'El nombre debe tener al menos 2 caracteres.', true);
      buildName.focus();
      return null;
    }
    if (!selected.size) {
      setFeedback(view, 'Agrega al menos un componente antes de guardar.', true);
      return null;
    }

    const items: BuildItemInput[] = [...selected.values()].map(({ product, quantity }) => ({
      product_id: product.id,
      quantity,
    }));
    setFeedback(view, 'GUARDANDO…');
    const created = !currentBuild;
    const saved = currentBuild
      ? await updateBuilder(currentBuild.id, { name, items })
      : await saveBuilder({ name, description: null, is_public: false, items });
    setCurrentBuild(saved);
    setFeedback(view, '');
    return { ...saved, created };
  }

  saveButton.addEventListener('click', async () => {
    saveButton.disabled = true;
    try {
      const saved = await persist();
      if (!saved) return;
      toast(
        `Build #${saved.id} ${saved.created ? 'guardada' : 'actualizada'} en Mis configuraciones.`,
        'ok',
        { action: { label: 'Ver en Mis configuraciones', href: `/mis-configuraciones#build-${saved.id}` } },
      );
    } catch (error) {
      setFeedback(view, error instanceof Error ? error.message : 'No se pudo guardar el ensamble.', true);
    } finally {
      saveButton.disabled = false;
    }
  });

  // Compartir: explica qué implica, guarda si hace falta, hace pública la build y copia el enlace
  const shareButton = $<HTMLButtonElement>('#builder-share');
  const shareDialog = $<HTMLDialogElement>('#builder-share-dialog');
  const shareConfirm = $<HTMLButtonElement>('#builder-share-confirm');
  const shareResult = $('#builder-share-result');
  const shareStatus = $('#builder-share-status');
  const shareLink = $<HTMLInputElement>('#builder-share-link');
  const shareError = $('#builder-share-error');

  shareButton.addEventListener('click', () => {
    shareResult.hidden = true;
    shareError.hidden = true;
    shareConfirm.hidden = false;
    shareConfirm.disabled = false;
    $('#builder-share-cancel').textContent = 'Cancelar';
    shareDialog.showModal();
  });

  shareConfirm.addEventListener('click', async () => {
    shareConfirm.disabled = true;
    shareError.hidden = true;
    try {
      const saved = await persist();
      if (!saved) {
        shareDialog.close();
        return;
      }
      if (!saved.is_public) setCurrentBuild(await updateBuilder(saved.id, { is_public: true }));
      const url = publicBuildUrl(saved.id);
      shareLink.value = url;
      let copied = false;
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
      } catch {
        // Sin permiso de portapapeles el enlace queda visible para copiarlo a mano
      }
      shareStatus.textContent = copied ? 'ENLACE COPIADO' : 'COPIA EL ENLACE:';
      shareResult.hidden = false;
      shareConfirm.hidden = true;
      $('#builder-share-cancel').textContent = 'Cerrar';
      shareLink.focus();
      shareLink.select();
    } catch (error) {
      shareError.textContent = error instanceof Error ? error.message : 'No se pudo compartir la build.';
      shareError.hidden = false;
      shareConfirm.disabled = false;
    }
  });

  renderSelected(view, selected, activeCategory);
  void loadProducts();

  return {
    events,
    getSelection: () => [...selected.values()],
    getDiagnostic: () => diagnostic,
    applySelection(products: Product[]) {
      const before = [...selected.values()].map((item) => item.product);
      selected.clear();
      // Misma ruta que el clic del usuario (reglas de unidad única incluidas), con un solo refresco al final
      products.forEach((product) => addProduct(product, false));
      const after = [...selected.values()].map((item) => item.product);
      renderSelected(view, selected, activeCategory);
      void loadProducts();
      scheduleCompatibility();
      events.emit('selection', {
        selection: [...selected.values()],
        added: after.filter((p) => !before.some((b) => b.id === p.id)),
        removed: before.filter((p) => !after.some((a) => a.id === p.id)),
        replaced: [],
        bulk: true,
      });
    },
    setSavedBuild(build: { id: number; is_public: boolean }) {
      setCurrentBuild(build);
    },
    showDiagnostic(result: CompatibilityResult) {
      diagnostic = result;
      renderCompatibility(view, result);
      events.emit('diagnostic', result);
    },
    setActiveCategory,
  };
}
