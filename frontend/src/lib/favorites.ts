// Corazón de favoritos (RF-009) para productos y builds. Un solo listener por documento.
import { api, tokens } from './api';
import { toast } from './ui';
export { heartButton } from './fav-markup';

type Kind = 'product' | 'build';
let state: Promise<{ product: Set<number>; build: Set<number> }> | null = null;

function load() {
  if (!tokens.access) return Promise.resolve({ product: new Set<number>(), build: new Set<number>() });
  state ??= api<{ product_ids: number[]; build_ids: number[] }>('/favorites/ids')
    .then((ids) => ({ product: new Set(ids.product_ids), build: new Set(ids.build_ids) }))
    .catch(() => ({ product: new Set<number>(), build: new Set<number>() }));
  return state;
}

function paint(button: HTMLElement, on: boolean) {
  button.setAttribute('aria-pressed', String(on));
  button.classList.toggle('text-rose-400', on);
  button.classList.toggle('border-rose-500', on);
  button.querySelector('path')?.setAttribute('fill', on ? 'currentColor' : 'none');
  const label = button.getAttribute('aria-label') ?? '';
  button.setAttribute('aria-label', on ? label.replace('Agregar', 'Quitar').replace(' a favoritos', ' de favoritos') : label.replace('Quitar', 'Agregar').replace(' de favoritos', ' a favoritos'));
}

export async function paintFavorites(root: ParentNode = document): Promise<void> {
  const sets = await load();
  root.querySelectorAll<HTMLElement>('[data-fav-kind]').forEach((button) => {
    paint(button, sets[button.dataset.favKind as Kind].has(Number(button.dataset.favId)));
  });
}

let wired = false;

export function enableFavorites(): void {
  if (wired) return;
  wired = true;
  document.addEventListener('click', async (event) => {
    const button = (event.target as Element).closest<HTMLElement>('[data-fav-kind]');
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    if (!tokens.access) {
      toast('Inicia sesión para guardar favoritos.', 'info');
      return;
    }
    const kind = button.dataset.favKind as Kind;
    const id = Number(button.dataset.favId);
    const sets = await load();
    const on = sets[kind].has(id);
    try {
      if (on) {
        await api(`/favorites?${kind}_id=${id}`, { method: 'DELETE' });
        sets[kind].delete(id);
      } else {
        await api('/favorites', { method: 'POST', json: { [`${kind}_id`]: id } });
        sets[kind].add(id);
      }
      document.querySelectorAll<HTMLElement>(`[data-fav-kind="${kind}"][data-fav-id="${id}"]`).forEach((b) => paint(b, !on));
      toast(on ? 'Quitado de favoritos' : 'Guardado en favoritos');
    } catch (error) {
      toast((error as Error).message, 'error');
    }
  }, true);
}
