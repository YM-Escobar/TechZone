// Fotos de perfil: respaldo con iniciales si la imagen no carga y visor ampliado (tipo lightbox).
import { escapeHtml } from './format';

/**
 * <img> de avatar que, si falla la carga (p. ej. un archivo local que no existe en otro equipo),
 * se reemplaza por las iniciales. Requiere enableAvatarFallback() una vez por página.
 */
export function avatarImage(src: string, initial: string, imgClasses: string, fallbackClasses: string): string {
  return `<img src="${escapeHtml(src)}" alt="" class="${imgClasses}" data-avatar-fallback="${escapeHtml(initial)}" data-avatar-fallback-class="${escapeHtml(fallbackClasses)}" />`;
}

export function avatarInitials(initial: string, classes: string): string {
  return `<span class="${classes}" aria-hidden="true">${escapeHtml(initial)}</span>`;
}

let fallbackEnabled = false;

/** Cambia por iniciales cualquier avatar que no cargue. El evento error no burbujea: se escucha en captura. */
export function enableAvatarFallback(): void {
  if (fallbackEnabled) return;
  fallbackEnabled = true;
  document.addEventListener('error', (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || img.dataset.avatarFallback === undefined) return;
    const span = document.createElement('span');
    span.className = img.dataset.avatarFallbackClass ?? '';
    span.setAttribute('aria-hidden', 'true');
    span.textContent = img.dataset.avatarFallback ?? '';
    // Un visor ampliado sin foto no tiene sentido: el botón que lo abría queda como avatar normal
    const trigger = img.closest<HTMLElement>('[data-avatar-viewer]');
    (trigger ?? img).replaceWith(span);
  }, true);
}

/** Botón que abre el visor ampliado sobre una foto de perfil (ver openAvatarViewer). */
export function avatarViewerButton(src: string, name: string, image: string, classes = ''): string {
  return `<button type="button" class="shrink-0 cursor-zoom-in rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 ${classes}" aria-label="Ver foto de perfil" data-avatar-viewer data-src="${escapeHtml(src)}" data-name="${escapeHtml(name)}">${image}</button>`;
}

/** Abre las fotos de los botones [data-avatar-viewer] dentro de root (delegación). */
export function enableAvatarViewer(root: HTMLElement | Document = document): void {
  root.addEventListener('click', (event) => {
    const trigger = (event.target as Element).closest<HTMLElement>('[data-avatar-viewer]');
    if (trigger?.dataset.src) openAvatarViewer(trigger.dataset.src, trigger.dataset.name ?? '', trigger);
  });
}

/**
 * Visor ampliado: fondo oscuro, la foto completa (sin recortar) hasta ~90 % de la pantalla y el nombre.
 * Se cierra con ✕, Esc o clic fuera de la imagen; el foco queda dentro y vuelve al disparador.
 */
export function openAvatarViewer(src: string, name: string, trigger: HTMLElement): void {
  const dialog = document.createElement('dialog');
  dialog.className = 'avatar-viewer';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', name ? `Foto de perfil de ${name}` : 'Foto de perfil');
  dialog.innerHTML = `
    <button type="button" class="avatar-viewer__close" data-close aria-label="Cerrar">✕</button>
    <figure class="avatar-viewer__figure">
      <img src="${escapeHtml(src)}" alt="${escapeHtml(name ? `Foto de perfil de ${name}` : 'Foto de perfil')}" class="avatar-viewer__img" />
      ${name ? `<figcaption class="avatar-viewer__name">${escapeHtml(name)}</figcaption>` : ''}
    </figure>`;
  document.body.append(dialog);

  const close = () => dialog.close();
  dialog.addEventListener('close', () => {
    dialog.remove();
    trigger.focus();
  });
  dialog.addEventListener('click', (event) => {
    const target = event.target as Element;
    // Fuera de la imagen y del nombre (el fondo) o en ✕
    if (target.closest('[data-close]') || !target.closest('.avatar-viewer__img, .avatar-viewer__name')) close();
  });
  // Foco atrapado: el único control es ✕, así que Tab siempre vuelve a él
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      dialog.querySelector<HTMLButtonElement>('[data-close]')?.focus();
    }
  });
  dialog.showModal();
  dialog.querySelector<HTMLButtonElement>('[data-close]')?.focus();
}
