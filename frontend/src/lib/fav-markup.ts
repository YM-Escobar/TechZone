// Marcado del botón de favorito (sin dependencias, para usarlo desde format.ts).
type Kind = 'product' | 'build';

const HEART = '<svg viewBox="0 0 24 24" class="size-5" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';

/** HTML del botón; `pintarFavoritos()` le pone el estado real. */
export function heartButton(kind: Kind, id: number, name: string, extra = ''): string {
  return `<button type="button" class="fav-btn grid size-10 place-items-center rounded-full border border-ink-700 bg-ink-950/80 text-ink-400 transition-colors hover:border-rose-500 hover:text-rose-400 ${extra}"
    data-fav-kind="${kind}" data-fav-id="${id}" aria-pressed="false" aria-label="Agregar ${name.replace(/"/g, '')} a favoritos">${HEART}</button>`;
}

