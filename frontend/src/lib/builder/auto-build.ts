// «Armar por mí»: genera un ensamble con el recomendador y lo carga en el Builder usando
// controller.applySelection (la misma ruta que el clic del usuario). También atiende los enlaces
// /builder?perfil=…&presupuesto=…, /builder?items=1,2,3 y /builder?build=ID.
import { api, tokens, type Product } from '../api';
import { confirmDialog, trapFocus } from '../dialog';
import { escapeHtml, price } from '../format';
import { icon } from '../icons';
import {
  BUDGET_MAX,
  BUDGET_MIN,
  getProfiles,
  InsufficientBudgetError,
  recommend,
  type RecommendationOption,
  type RecommendationResponse,
  type UsageProfile,
} from '../recommendations';
import type { BuilderController } from './events';
import { currentUser } from '../session';

interface SavedBuild {
  id: number;
  name: string;
  is_public: boolean;
  owner: { id: number };
  items: { quantity: number; product: Product }[];
}

export function mountAutoBuild(controller: BuilderController, openButton: HTMLElement | null): void {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const drawer = $('autobuild-drawer');
  const panel = drawer.querySelector<HTMLElement>('[role=dialog]')!;
  const form = $<HTMLFormElement>('autobuild-form');
  const profilesBox = $('autobuild-profiles');
  const range = $<HTMLInputElement>('autobuild-budget-range');
  const budgetInput = $<HTMLInputElement>('autobuild-budget');
  const hint = $('autobuild-budget-hint');
  const cpuSelect = $<HTMLSelectElement>('autobuild-cpu');
  const gpuSelect = $<HTMLSelectElement>('autobuild-gpu');
  const alertBox = $('autobuild-alert');
  const submit = $<HTMLButtonElement>('autobuild-submit');
  const summary = $('autobuild-summary');
  const summaryText = $('autobuild-summary-text');
  const whyButton = $<HTMLButtonElement>('autobuild-why');
  const whyPanel = $('autobuild-why-panel');
  const nextButton = $<HTMLButtonElement>('autobuild-next');
  const undoButton = $<HTMLButtonElement>('autobuild-undo');

  let profiles: UsageProfile[] = [];
  let profileKey = 'gaming';
  let release: (() => void) | null = null;
  let result: RecommendationResponse | null = null;
  let optionIndex = 0;
  let previous: Product[] | null = null;
  let generatedIds: number[] = [];

  // Panel

  function open(): void {
    drawer.hidden = false;
    document.body.style.overflow = 'hidden';
    release = trapFocus(panel, close);
    void loadProfiles();
  }

  function close(): void {
    drawer.hidden = true;
    document.body.style.overflow = '';
    release?.();
    release = null;
  }

  openButton?.addEventListener('click', open);
  drawer.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', close));

  async function loadProfiles(): Promise<void> {
    if (profiles.length) return;
    try {
      profiles = await getProfiles();
      renderProfiles();
    } catch (error) {
      profilesBox.innerHTML = `<p class="autobuild-muted">${escapeHtml((error as Error).message)}</p>`;
    }
  }

  function renderProfiles(): void {
    profilesBox.innerHTML = profiles.map((profile) => `
      <button type="button" class="autobuild-profile" role="radio" data-profile="${escapeHtml(profile.key)}"
        aria-checked="${profile.key === profileKey}" title="${escapeHtml(profile.descripcion)}">
        ${icon(profile.icono)}
        <strong>${escapeHtml(profile.nombre)}</strong>
        <small>${profile.presupuesto_minimo_usd ? `desde ${price(profile.presupuesto_minimo_usd)}` : 'sin catálogo'}</small>
      </button>`).join('');
    updateHint();
  }

  profilesBox.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-profile]');
    if (!button) return;
    selectProfile(button.dataset.profile!);
  });

  profilesBox.addEventListener('keydown', (event) => {
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const keys = profiles.map((p) => p.key);
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
    const next = keys[(keys.indexOf(profileKey) + step + keys.length) % keys.length];
    selectProfile(next);
    profilesBox.querySelector<HTMLElement>(`[data-profile="${next}"]`)?.focus();
  });

  function selectProfile(key: string): void {
    profileKey = key;
    profilesBox.querySelectorAll<HTMLElement>('[data-profile]').forEach((el) => {
      const checked = el.dataset.profile === key;
      el.setAttribute('aria-checked', String(checked));
      el.tabIndex = checked ? 0 : -1;
    });
    updateHint();
  }

  function setBudget(value: number): void {
    const clean = Math.max(0, Math.round(value));
    budgetInput.value = String(clean);
    range.value = String(Math.min(BUDGET_MAX, Math.max(BUDGET_MIN, clean)));
    updateHint();
  }

  range.addEventListener('input', () => setBudget(Number(range.value)));
  budgetInput.addEventListener('input', () => setBudget(Number(budgetInput.value)));

  function updateHint(): void {
    const budget = Number(budgetInput.value);
    const profile = profiles.find((p) => p.key === profileKey);
    hint.dataset.tone = '';
    if (budget < BUDGET_MIN) {
      hint.textContent = `El presupuesto mínimo es ${price(BUDGET_MIN)}.`;
      hint.dataset.tone = 'warn';
    } else if (profile?.presupuesto_minimo_usd && budget < profile.presupuesto_minimo_usd) {
      hint.textContent = `Para ${profile.nombre} el ensamble compatible más económico cuesta ${price(profile.presupuesto_minimo_usd)}.`;
      hint.dataset.tone = 'warn';
    } else {
      hint.textContent = profile ? profile.descripcion : '';
    }
  }

  function showError(message: string | null): void {
    alertBox.hidden = !message;
    alertBox.className = message ? 'alert-error' : '';
    alertBox.textContent = message ?? '';
  }

  // Generar

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void generate({
      perfil: profileKey,
      presupuesto_usd: Number(budgetInput.value),
      marca_cpu: cpuSelect.value || null,
      marca_gpu: gpuSelect.value || null,
    });
  });

  async function generate(request: Parameters<typeof recommend>[0], fromUrl = false): Promise<void> {
    showError(null);
    submit.disabled = true;
    const label = submit.innerHTML;
    submit.textContent = 'Buscando la mejor combinación…';
    try {
      const response = await recommend(request);
      const current = controller.getSelection().map((item) => item.product);
      const isOwnSelection = current.length > 0 && !sameIds(current.map((p) => p.id), generatedIds);
      if (isOwnSelection && !fromUrl) {
        const ok = await confirmDialog({
          title: 'Reemplazar tu selección',
          body: `Ya tienes ${current.length} ${current.length === 1 ? 'pieza elegida' : 'piezas elegidas'}. El ensamble generado las reemplazará; podrás volver a ellas con «Deshacer».`,
          confirmLabel: 'Reemplazar',
        });
        if (!ok) return;
      }
      previous = current;
      result = response;
      optionIndex = 0;
      apply();
      close();
    } catch (error) {
      if (error instanceof InsufficientBudgetError) {
        showError(error.message);
        if (error.minimum) {
          hint.textContent = `Prueba con ${price(error.minimum)} o más.`;
          hint.dataset.tone = 'warn';
        }
      } else {
        showError((error as Error).message);
      }
      if (fromUrl) open();
    } finally {
      submit.disabled = false;
      submit.innerHTML = label;
    }
  }

  function currentOption(): RecommendationOption | null {
    return result?.opciones[optionIndex] ?? null;
  }

  function apply(): void {
    const option = currentOption();
    if (!option || !result) return;
    controller.applySelection(option.productos);
    generatedIds = option.productos.map((p) => p.id);
    // Sin sesión el Builder no puede consultar el diagnóstico: se muestra el del recomendador
    if (!tokens.access) controller.showDiagnostic(option.compatibilidad);
    summary.hidden = false;
    summaryText.textContent = `${option.etiqueta} · ${option.resumen}`;
    nextButton.disabled = result.opciones.length < 2;
    nextButton.textContent = result.opciones.length > 1
      ? `Otra opción (${optionIndex + 1}/${result.opciones.length})`
      : 'Otra opción';
    renderWhy(option);
  }

  function renderWhy(option: RecommendationOption): void {
    whyPanel.innerHTML = `
      <ul class="grid gap-1.5">${option.por_que.map((reason) => `<li>— ${escapeHtml(reason)}</li>`).join('')}</ul>
      ${option.advertencias.length ? `
        <div class="grid gap-1.5">
          ${option.advertencias.map((w) => `
            <p class="border-l-2 border-warn pl-3"><strong class="font-mono text-xs text-warn">ADVERTENCIA //</strong>
              ${escapeHtml(w.explicacion)}</p>`).join('')}
        </div>` : ''}`;
  }

  whyButton.addEventListener('click', () => {
    const show = whyPanel.hidden;
    whyPanel.hidden = !show;
    whyButton.setAttribute('aria-expanded', String(show));
  });

  nextButton.addEventListener('click', () => {
    if (!result || result.opciones.length < 2) return;
    optionIndex = (optionIndex + 1) % result.opciones.length;
    apply();
  });

  undoButton.addEventListener('click', () => {
    controller.applySelection(previous ?? []);
    summary.hidden = true;
    whyPanel.hidden = true;
    result = null;
    generatedIds = [];
    previous = null;
  });

  // Enlaces de entrada

  void (async () => {
    const params = new URLSearchParams(location.search);
    const perfil = params.get('perfil');
    const presupuesto = Number(params.get('presupuesto'));
    if (perfil) {
      profileKey = perfil;
      setBudget(presupuesto || 1200);
      cpuSelect.value = params.get('marca_cpu') ?? '';
      gpuSelect.value = params.get('marca_gpu') ?? '';
      void loadProfiles();
      await generate({
        perfil, presupuesto_usd: presupuesto || 1200,
        marca_cpu: params.get('marca_cpu'), marca_gpu: params.get('marca_gpu'),
      }, true);
      return;
    }
    const ids = (params.get('items') ?? '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0);
    if (ids.length) {
      const products = await Promise.all(ids.map((id) => api<Product>(`/products/${id}`, { auth: false }).catch(() => null)));
      controller.applySelection(products.filter((p): p is Product => p !== null));
      return;
    }
    const buildId = Number(params.get('build'));
    if (buildId) {
      try {
        const build = await api<SavedBuild>(`/builds/${buildId}`);
        const nameInput = document.getElementById('builder-name') as HTMLInputElement | null;
        if (nameInput) nameInput.value = build.name;
        controller.applySelection(build.items.flatMap((item) => Array.from({ length: item.quantity }, () => item.product)));
        // Si es propia, «Guardar» actualiza esa misma build; si es de otra persona se guarda una copia
        const user = await currentUser();
        if (user && user.id === build.owner.id) controller.setSavedBuild(build);
      } catch (error) {
        console.warn('No se pudo abrir la build', error);
      }
    }
  })();
}

function sameIds(a: number[], b: number[]): boolean {
  return a.length === b.length && [...a].sort().join(',') === [...b].sort().join(',');
}
