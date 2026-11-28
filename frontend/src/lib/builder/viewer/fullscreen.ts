// Pantalla completa del visor (se importa al primer clic desde index.ts).
// Usa la API nativa y, donde no existe para elementos (Safari en iPhone), ocupa la ventana con una clase.

export function setupFullscreen(section: HTMLElement, button: HTMLButtonElement): { toggle(): Promise<void>; off(): void } {
  const isOn = () => document.fullscreenElement === section || section.classList.contains('is-pseudo-fullscreen');
  const paint = () => {
    const on = isOn();
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? 'Salir de pantalla completa' : 'Pantalla completa');
    button.title = button.getAttribute('aria-label')!;
    section.dispatchEvent(new CustomEvent('viewer:fullscreen', { detail: on }));
  };
  const setPseudo = (on: boolean) => {
    section.classList.toggle('is-pseudo-fullscreen', on);
    document.documentElement.style.overflow = on ? 'hidden' : '';
    paint();
  };
  const toggle = async () => {
    if (isOn()) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      else setPseudo(false);
      return;
    }
    if (section.requestFullscreen && document.fullscreenEnabled) {
      try {
        await section.requestFullscreen({ navigationUI: 'hide' });
        return;
      } catch {
        // Sin permiso para la API nativa: se usa la ventana completa
      }
    }
    setPseudo(true);
  };
  const onClick = () => void toggle();
  // Esc ya cierra la pantalla completa nativa; la de ventana completa se cierra aquí
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && section.classList.contains('is-pseudo-fullscreen')) setPseudo(false);
  };
  button.addEventListener('click', onClick);
  document.addEventListener('fullscreenchange', paint);
  document.addEventListener('keydown', onKey);
  return {
    toggle,
    off() {
      button.removeEventListener('click', onClick);
      document.removeEventListener('fullscreenchange', paint);
      document.removeEventListener('keydown', onKey);
      if (section.classList.contains('is-pseudo-fullscreen')) setPseudo(false);
    },
  };
}
