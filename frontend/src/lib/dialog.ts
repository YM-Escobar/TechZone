// Diálogos accesibles (DEF-011 / ACC-006): role="dialog", aria-modal, trampa de foco,
// cierre con Esc y devolución del foco al elemento que lo abrió.
import { escapeHtml } from './format';

const FOCUSABLE = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])', 'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])',
].join(',');

/** Mantiene el foco dentro de `container` mientras está abierto. Devuelve la función para soltarlo. */
export function trapFocus(container: HTMLElement, onEscape?: () => void): () => void {
  const previous = document.activeElement as HTMLElement | null;
  const focusables = () =>
    [...container.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);

  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && onEscape) {
      event.preventDefault();
      onEscape();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = focusables();
    if (!items.length) {
      event.preventDefault();
      container.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  document.addEventListener('keydown', onKey, true);
  const initial = container.querySelector<HTMLElement>('[data-autofocus]') ?? focusables()[0] ?? container;
  initial.focus();

  return () => {
    document.removeEventListener('keydown', onKey, true);
    previous?.focus?.();
  };
}

export interface DialogOptions {
  title: string;
  /** HTML ya escapado del cuerpo. */
  body: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  /** Si se indica, el usuario debe escribir este texto exacto para habilitar la confirmación. */
  requireText?: string;
  /** HTML (de confianza) de una casilla que hay que marcar para habilitar la confirmación. */
  checkboxLabel?: string;
}

/** Abre un diálogo modal y resuelve true si se confirma. */
export function confirmDialog(options: DialogOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const id = `dlg-${Math.random().toString(36).slice(2, 8)}`;
    const overlay = document.createElement('div');
    overlay.className = 'fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-4 sm:items-center';
    overlay.innerHTML = `
      <div role="dialog" aria-modal="true" aria-labelledby="${id}-t" aria-describedby="${id}-b" tabindex="-1"
        class="panel w-full max-w-md p-5 shadow-2xl shadow-black/60 outline-none sm:p-6">
        <p class="label text-violet-300">Confirmación</p>
        <h2 id="${id}-t" class="mt-1 text-lg font-semibold">${escapeHtml(options.title)}</h2>
        <div id="${id}-b" class="mt-3 text-sm leading-relaxed text-ink-200">${options.body}</div>
        ${options.requireText ? `
          <label class="field-label mt-4" for="${id}-i">Escribe <span class="font-mono text-ink-100">${escapeHtml(options.requireText)}</span> para confirmar</label>
          <input id="${id}-i" class="field" autocomplete="off" data-autofocus />` : ''}
        ${options.checkboxLabel ? `
          <div class="mt-4 flex items-start gap-3 border border-ink-700 p-3">
            <input id="${id}-c" type="checkbox" class="mt-0.5 size-5 shrink-0 accent-rose-500" data-autofocus />
            <label for="${id}-c" class="text-sm leading-relaxed text-ink-200">${options.checkboxLabel}</label>
          </div>` : ''}
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" data-cancel class="btn-ghost">${escapeHtml(options.cancelLabel ?? 'Cancelar')}</button>
          <button type="button" data-ok class="${options.tone === 'danger' ? 'btn-danger' : 'btn-primary'}" ${options.requireText || options.checkboxLabel ? 'disabled' : ''}>
            ${escapeHtml(options.confirmLabel ?? 'Confirmar')}
          </button>
        </div>
      </div>`;
    document.body.append(overlay);
    document.body.style.overflow = 'hidden';
    const dialog = overlay.firstElementChild as HTMLElement;
    const ok = dialog.querySelector<HTMLButtonElement>('[data-ok]')!;
    const input = dialog.querySelector<HTMLInputElement>('input:not([type=checkbox])');
    const checkbox = dialog.querySelector<HTMLInputElement>('input[type=checkbox]');
    const sync = () => {
      ok.disabled = Boolean(
        (input && input.value.trim() !== options.requireText) || (checkbox && !checkbox.checked),
      );
    };
    input?.addEventListener('input', sync);
    checkbox?.addEventListener('change', sync);

    const close = (result: boolean) => {
      release();
      overlay.remove();
      document.body.style.overflow = '';
      resolve(result);
    };
    const release = trapFocus(dialog, () => close(false));
    ok.addEventListener('click', () => close(true));
    dialog.querySelector('[data-cancel]')!.addEventListener('click', () => close(false));
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) close(false);
    });
  });
}

/** Diálogo con un campo de texto; resuelve el texto o null si se cancela. */
export function promptDialog(options: { title: string; label: string; value?: string; confirmLabel?: string; maxLength?: number; minLength?: number; multiline?: boolean }): Promise<string | null> {
  return new Promise((resolve) => {
    const id = `dlg-${Math.random().toString(36).slice(2, 8)}`;
    const overlay = document.createElement('div');
    overlay.className = 'fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-4 sm:items-center';
    overlay.innerHTML = `
      <form role="dialog" aria-modal="true" aria-labelledby="${id}-t" class="panel w-full max-w-md p-5 shadow-2xl shadow-black/60 sm:p-6">
        <h2 id="${id}-t" class="text-lg font-semibold">${escapeHtml(options.title)}</h2>
        <label class="field-label mt-4" for="${id}-i">${escapeHtml(options.label)}</label>
        ${options.multiline
          ? `<textarea id="${id}-i" class="field resize-y" rows="6" maxlength="${options.maxLength ?? 2000}" required data-autofocus>${escapeHtml(options.value ?? '')}</textarea>`
          : `<input id="${id}-i" class="field" value="${escapeHtml(options.value ?? '')}" maxlength="${options.maxLength ?? 120}" minlength="${options.minLength ?? 1}" required data-autofocus />`}
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" data-cancel class="btn-ghost">Cancelar</button>
          <button type="submit" class="btn-primary">${escapeHtml(options.confirmLabel ?? 'Guardar')}</button>
        </div>
      </form>`;
    document.body.append(overlay);
    const dialog = overlay.firstElementChild as HTMLFormElement;
    const input = dialog.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')!;
    const close = (value: string | null) => {
      release();
      overlay.remove();
      resolve(value);
    };
    const release = trapFocus(dialog, () => close(null));
    input.select();
    dialog.addEventListener('submit', (event) => {
      event.preventDefault();
      const value = input.value.trim();
      if (value.length >= (options.minLength ?? 1)) close(value);
    });
    dialog.querySelector('[data-cancel]')!.addEventListener('click', () => close(null));
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) close(null);
    });
  });
}
