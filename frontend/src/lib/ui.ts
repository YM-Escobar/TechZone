// Piezas de interfaz compartidas: skeletons, estados vacíos, de error y sin permiso, toasts y paginación.
import { escapeHtml } from './format';
import { icon } from './icons';

export function skeletonList(rows = 4, height = 'h-20'): string {
  return `<div class="grid gap-3" aria-busy="true" aria-label="Cargando">
    ${Array.from({ length: rows }, () => `<div class="${height} animate-pulse rounded-md border border-ink-800 bg-ink-900"></div>`).join('')}
  </div>`;
}

export function skeletonCards(count = 6): string {
  return Array.from({ length: count }, () => `
    <div class="animate-pulse border-b border-r border-ink-800 bg-ink-950 p-4" aria-hidden="true">
      <div class="aspect-[4/3] bg-ink-900"></div>
      <div class="mt-4 h-3 w-1/3 bg-ink-800"></div>
      <div class="mt-2 h-4 w-3/4 bg-ink-800"></div>
      <div class="mt-6 h-5 w-1/4 bg-ink-800"></div>
    </div>`).join('');
}

/** Estado vacío ilustrado con el lenguaje del sitio (retícula y etiqueta mono). */
export function emptyState(title: string, text: string, action?: { href: string; label: string }, iconName = 'spark'): string {
  return `
    <div class="hatch flex flex-col items-center gap-3 rounded-md border border-dashed border-ink-700 px-6 py-12 text-center">
      <span class="grid size-12 place-items-center rounded-full border border-violet-500/40 text-violet-300">${icon(iconName)}</span>
      <p class="label text-violet-300">Vacío //</p>
      <h3 class="text-lg font-semibold">${escapeHtml(title)}</h3>
      <p class="max-w-md text-sm leading-relaxed text-ink-400">${escapeHtml(text)}</p>
      ${action ? `<a href="${escapeHtml(action.href)}" class="btn-primary mt-2">${escapeHtml(action.label)}</a>` : ''}
    </div>`;
}

export function errorState(message: string, retryId?: string): string {
  return `
    <div class="alert-error flex flex-wrap items-center justify-between gap-3" role="alert">
      <span>${escapeHtml(message)}</span>
      ${retryId ? `<button type="button" id="${retryId}" class="btn-ghost min-h-0 px-3 py-1.5 text-xs">Reintentar</button>` : ''}
    </div>`;
}

export function noPermission(text = 'No tienes permisos para ver esta sección.'): string {
  return `
    <div class="flex flex-col items-center gap-3 rounded-md border border-danger/40 bg-danger/5 px-6 py-12 text-center">
      <p class="label text-danger">Acceso restringido //</p>
      <p class="max-w-md text-sm text-ink-200">${escapeHtml(text)}</p>
      <a href="/" class="btn-ghost">Volver al inicio</a>
    </div>`;
}

let toastHost: HTMLElement | null = null;

/** Toast consistente en todo el sitio (región aria-live). */
export interface ToastOptions {
  /** Enlace de acción dentro del aviso (p. ej. «Ver en Mis configuraciones»). */
  action?: { label: string; href: string };
  /** Milisegundos visible; con acción conviene más tiempo para alcanzar a leer y hacer clic. */
  duration?: number;
}

export function toast(message: string, tone: 'ok' | 'error' | 'info' = 'ok', options: ToastOptions = {}): void {
  if (!toastHost) {
    toastHost = document.createElement('div');
    toastHost.className = 'fixed bottom-24 left-1/2 z-[120] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2 sm:bottom-6';
    toastHost.setAttribute('role', 'status');
    toastHost.setAttribute('aria-live', 'polite');
    document.body.append(toastHost);
  }
  const colors = tone === 'error'
    ? 'border-danger/50 text-danger'
    : tone === 'info' ? 'border-violet-500/50 text-violet-200' : 'border-ok/50 text-ok';
  const item = document.createElement('div');
  item.className = `toast border bg-ink-900/95 px-4 py-3 text-sm shadow-2xl shadow-black/50 backdrop-blur ${colors}`;
  item.textContent = message;
  if (options.action) {
    // Aviso con acción: se puede cerrar y el enlace queda al alcance del teclado
    item.className += ' flex flex-wrap items-center gap-x-3 gap-y-2 pr-2';
    item.replaceChildren();
    const text = document.createElement('span');
    text.className = 'min-w-0 flex-1';
    text.textContent = message;
    const link = document.createElement('a');
    link.href = options.action.href;
    link.className = 'font-semibold text-violet-300 underline-offset-2 hover:underline';
    link.textContent = options.action.label;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'grid size-8 place-items-center rounded-sm text-ink-400 hover:bg-ink-800 hover:text-ink-100';
    close.setAttribute('aria-label', 'Cerrar aviso');
    close.textContent = '×';
    close.addEventListener('click', () => item.remove());
    item.append(text, link, close);
  }
  toastHost.append(item);
  window.setTimeout(() => item.remove(), options.duration ?? (options.action ? 10000 : 3800));
}

/** Paginación simple: devuelve HTML con botones [data-page]. */
export function pager(total: number, skip: number, limit: number): string {
  const pages = Math.max(1, Math.ceil(total / limit));
  const current = Math.floor(skip / limit) + 1;
  if (pages <= 1) return '';
  const button = (page: number, label: string, disabled = false) =>
    `<button type="button" data-page="${page}" class="btn-ghost min-h-0 px-3 py-1.5 text-xs" ${disabled ? 'disabled' : ''}>${label}</button>`;
  return `${button(current - 1, '← Anterior', current <= 1)}
    <span class="font-mono text-xs text-ink-400">${current} / ${pages}</span>
    ${button(current + 1, 'Siguiente →', current >= pages)}`;
}

export const STATUS_LABELS: Record<string, { text: string; tone: string }> = {
  pendiente: { text: 'Pendiente', tone: 'border-warn/40 text-warn' },
  en_progreso: { text: 'En progreso', tone: 'border-violet-400/50 text-violet-300' },
  completada: { text: 'Completada', tone: 'border-ok/40 text-ok' },
  cancelada: { text: 'Cancelada', tone: 'border-ink-700 text-ink-400' },
  resuelto: { text: 'Resuelto', tone: 'border-ok/40 text-ok' },
  descartado: { text: 'Descartado', tone: 'border-ink-700 text-ink-400' },
  compatible: { text: 'Compatible', tone: 'border-ok/40 text-ok' },
  warning: { text: 'Con avisos', tone: 'border-warn/40 text-warn' },
  incompatible: { text: 'Incompatible', tone: 'border-danger/50 text-danger' },
  review_required: { text: 'Revisar', tone: 'border-ink-500 text-ink-200' },
};

export function badge(status: string): string {
  const info = STATUS_LABELS[status] ?? { text: status, tone: 'border-ink-700 text-ink-300' };
  return `<span class="inline-flex items-center border px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider ${info.tone}">${escapeHtml(info.text)}</span>`;
}

export const PURPOSE_LABELS: Record<string, string> = {
  gaming: 'Gaming',
  oficina: 'Oficina',
  diseno: 'Diseño',
  edicion_video: 'Edición de video',
  streaming: 'Streaming',
  programacion: 'Programación',
  otro: 'Otro',
};

/** Texto relativo corto: «hace 5 min», «hace 2 días». */
export function timeAgo(value: string): string {
  const seconds = Math.max(1, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  const units: [number, string][] = [[31536000, 'año'], [2592000, 'mes'], [86400, 'día'], [3600, 'h'], [60, 'min']];
  for (const [size, name] of units) {
    const n = Math.floor(seconds / size);
    if (n >= 1) return `hace ${n} ${name}${n > 1 && name.length > 3 ? (name === 'mes' ? 'es' : 's') : ''}`;
  }
  return 'hace un momento';
}
