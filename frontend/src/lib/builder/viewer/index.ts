// Punto de entrada del visor 3D. No importa three: lo carga de forma diferida cuando el visor entra en
// pantalla (IntersectionObserver). Sin WebGL, o si se pierde el contexto, usa el respaldo SVG.
import type { BuilderController } from '../events';
import type { ViewerHud, ViewerInstance } from './runtime';

export interface MountedViewer {
  unmount(): void;
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Elementos del HUD dentro de BuilderViewer.astro (se buscan por id si no se pasan). */
function defaultHud(): ViewerHud {
  return {
    counter: document.getElementById('viewer-counter'),
    status: document.getElementById('viewer-status'),
    explodeButton: document.getElementById('viewer-explode') as HTMLButtonElement | null,
    resetButton: document.getElementById('viewer-reset') as HTMLButtonElement | null,
    interactButton: document.getElementById('viewer-interact') as HTMLButtonElement | null,
    legend: document.getElementById('viewer-legend'),
    srCount: document.getElementById('builder-viewer-count'),
  };
}

/** Pantalla completa: el código se carga al primer clic para no pesar en la carga inicial. */
function lazyFullscreen(section: HTMLElement): () => void {
  const button = document.getElementById('viewer-fullscreen') as HTMLButtonElement | null;
  if (!button) return () => {};
  let off: (() => void) | null = null;
  let disposed = false;
  const onFirstClick = async () => {
    button.removeEventListener('click', onFirstClick);
    const { setupFullscreen } = await import('./fullscreen');
    if (disposed) return;
    const control = setupFullscreen(section, button);
    off = control.off;
    void control.toggle();
  };
  button.addEventListener('click', onFirstClick);
  return () => {
    disposed = true;
    button.removeEventListener('click', onFirstClick);
    off?.();
  };
}

export function mountViewer(slot: HTMLElement, controller: BuilderController, hud: ViewerHud = defaultHud()): MountedViewer {
  let instance: ViewerInstance | null = null;
  let fallbackOff: (() => void) | null = null;
  let disposed = false;
  const section = slot.closest<HTMLElement>('.builder-viewer');
  const fullscreenOff = section ? lazyFullscreen(section) : () => {};

  const useFallback = async (reason: string) => {
    instance?.dispose();
    instance = null;
    section?.classList.add('is-fallback');
    const { mountFallback } = await import('./fallback-svg');
    if (!disposed && !fallbackOff) fallbackOff = mountFallback(slot, controller, reason);
  };

  const boot = async () => {
    if (disposed) return;
    if (!hasWebGL()) {
      await useFallback('Tu navegador no admite WebGL: vista simplificada');
      return;
    }
    section?.classList.add('is-loading');
    try {
      const { startViewer } = await import('./runtime');
      if (disposed) return;
      instance = startViewer(slot, controller, hud, () => void useFallback('Se perdió el contexto gráfico: vista simplificada'));
      (window as unknown as { __tzViewer?: unknown }).__tzViewer = instance.debug;
      section?.classList.add('is-ready');
    } catch (error) {
      console.error('Visor 3D: no se pudo iniciar', error);
      await useFallback('No se pudo iniciar el visor 3D: vista simplificada');
    } finally {
      section?.classList.remove('is-loading');
    }
  };

  const observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      observer.disconnect();
      void boot();
    }
  }, { rootMargin: '200px' });
  observer.observe(slot);

  return {
    unmount() {
      disposed = true;
      observer.disconnect();
      fullscreenOff();
      instance?.dispose();
      fallbackOff?.();
    },
  };
}
