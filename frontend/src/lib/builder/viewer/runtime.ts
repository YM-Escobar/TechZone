// Une escena, coreografía, interacción, etiquetas y calidad. Se carga de forma diferida (importa three).
import * as THREE from 'three';
import type { BuilderController } from '../events';
import type { BuilderCategory } from '../types';
import { Choreographer } from './animations';
import { Interaction } from './interaction';
import { Labels } from './labels';
import { createCase, disposeMotherboardTexture, disposeShared } from './parts';
import { AdaptiveQuality } from './quality';
import { createScene, IS_MOBILE } from './scene';
import { Tweener } from './tween';
import { escapeHtml } from '../../format';

export interface ViewerHud {
  counter: HTMLElement | null;
  status: HTMLElement | null;
  explodeButton: HTMLButtonElement | null;
  resetButton: HTMLButtonElement | null;
  /** «Girar» en pantallas táctiles: activa la órbita (si no, el dedo hace scroll en la página). */
  interactButton?: HTMLButtonElement | null;
  /** Leyenda bajo el visor donde se listan los conflictos en pantallas pequeñas. */
  legend?: HTMLElement | null;
  srCount: HTMLElement | null;
}

export interface ViewerInstance {
  dispose(): void;
  /** Para pruebas y depuración (window.__tzViewer). */
  debug: {
    fps(): number;
    quality: AdaptiveQuality;
    setQuality(level: number): void;
    /** Posición en pantalla (px relativos al visor) del centro de una pieza montada. */
    screenOf(category: BuilderCategory): { x: number; y: number } | null;
    states(): Record<string, string | null>;
  };
}

export function startViewer(
  slot: HTMLElement,
  controller: BuilderController,
  hud: ViewerHud,
  onContextLost: () => void,
): ViewerInstance {
  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const tweener = new Tweener();
  const bundle = createScene(slot);
  const labels = new Labels(slot);
  const caseModel = createCase();
  bundle.floor.name = 'floor';

  // La interacción se crea primero: la coreografía mueve el target de sus controles (viajes de cámara)
  let choreo!: Choreographer;
  const interaction = new Interaction(bundle.camera, bundle.renderer.domElement, () => choreo.targets(), {
    pick: (object) => choreo.pick(object),
    hover: (category) => choreo.hover(category as BuilderCategory | null),
    click: (category, pointerType) => {
      choreo.click(category as BuilderCategory);
      if (pointerType === 'touch') choreo.flashLabel(category as BuilderCategory);
    },
  });
  choreo = new Choreographer(tweener, labels, caseModel, bundle.camera, interaction.controls.target, {
    focusCategory: (category: BuilderCategory) => controller.setActiveCategory(category),
    setCounter(count, all) {
      if (hud.counter) hud.counter.textContent = `${String(count).padStart(2, '0')} / ${String(all).padStart(2, '0')}`;
      if (hud.srCount) hud.srCount.textContent = `${count} ${count === 1 ? 'COMPONENTE' : 'COMPONENTES'}`;
    },
    setStatus(text, tone) {
      if (!hud.status) return;
      hud.status.textContent = text;
      hud.status.dataset.tone = tone;
    },
    setLegend(texts) {
      // Dos reglas pueden dar el mismo texto corto (p. ej. memoria contra CPU y contra placa)
      if (hud.legend) hud.legend.innerHTML = [...new Set(texts)].map((text) => `<li>${escapeHtml(text)}</li>`).join('');
    },
  }, reducedQuery.matches);
  bundle.scene.add(choreo.root);
  interaction.idleEnabled = !reducedQuery.matches;
  interaction.controls.addEventListener('start', () => choreo.cancelAutoReturn());

  const quality = new AdaptiveQuality({
    setBloom: (on) => bundle.setBloom(on),
    setParticles: (scale) => (choreo.effects.particleScale = reducedQuery.matches ? 0 : scale),
    setPixelRatio: (ratio) => bundle.setPixelRatio(ratio),
  });
  if (reducedQuery.matches) choreo.effects.particleScale = 0;

  const onReduced = () => {
    choreo.reduced = reducedQuery.matches;
    interaction.idleEnabled = !reducedQuery.matches;
    choreo.effects.particleScale = reducedQuery.matches ? 0 : 1;
  };
  reducedQuery.addEventListener('change', onReduced);

  // Táctil: la órbita (un dedo gira, pellizco hace zoom) se activa con «Girar» o en pantalla completa;
  // mientras tanto el dedo hace scroll en la página y un toque sigue eligiendo piezas.
  const section = slot.closest<HTMLElement>('.builder-viewer');
  const coarseQuery = matchMedia('(pointer: coarse)');
  let interactive = !coarseQuery.matches;
  const setInteractive = (on: boolean) => {
    interactive = on;
    interaction.controls.enabled = on;
    // OrbitControls fija touch-action en línea: sin activar, el gesto vertical vuelve a hacer scroll en la página
    bundle.renderer.domElement.style.touchAction = on ? 'none' : 'pan-y';
    section?.classList.toggle('is-interactive', on);
    hud.interactButton?.setAttribute('aria-pressed', String(on));
    if (hud.interactButton) hud.interactButton.textContent = on ? 'Listo' : 'Girar';
  };
  setInteractive(interactive);
  const onInteract = () => setInteractive(!interactive);
  let interactiveBeforeFullscreen = interactive;
  const onFullscreen = (event: Event) => {
    const on = (event as CustomEvent<boolean>).detail;
    if (on) {
      interactiveBeforeFullscreen = interactive;
      setInteractive(true);
    } else {
      setInteractive(coarseQuery.matches ? interactiveBeforeFullscreen : true);
    }
  };
  const onCoarseChange = () => setInteractive(!coarseQuery.matches);
  hud.interactButton?.addEventListener('click', onInteract);
  section?.addEventListener('viewer:fullscreen', onFullscreen);
  coarseQuery.addEventListener('change', onCoarseChange);

  // Etiquetas: no se cruzan entre sí ni con los controles (se revisa en cada cuadro; son pocas)
  const avoidElements = section ? [...section.querySelectorAll<HTMLElement>('.builder-viewer__tools, .builder-viewer__hud')] : [];

  // Tamaño
  const resize = () => {
    const width = slot.clientWidth || 1;
    const height = slot.clientHeight || 1;
    bundle.resize(width, height);
    labels.resize(width, height);
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(slot);
  resize();

  // Bucle de render: se pausa con la pestaña oculta o el visor fuera de pantalla
  let frame = 0;
  let last = performance.now();
  let visible = true;
  let running = false;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    tweener.tick(now);
    interaction.update(now);
    choreo.update(dt, now);
    bundle.render();
    labels.render(bundle.scene, bundle.camera);
    labels.resolveCollisions(avoidElements.map((el) => el.getBoundingClientRect()));
    quality.frame(now);
  };
  const start = () => {
    if (running || !visible || document.hidden) return;
    running = true;
    last = performance.now();
    quality.reset();
    frame = requestAnimationFrame(loop);
  };
  const stop = () => {
    running = false;
    cancelAnimationFrame(frame);
  };
  const onVisibility = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', onVisibility);
  const viewportObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) start();
    else stop();
  });
  viewportObserver.observe(slot);

  // Contexto WebGL perdido → respaldo SVG
  const onLost = (event: Event) => {
    event.preventDefault();
    stop();
    onContextLost();
  };
  bundle.renderer.domElement.addEventListener('webglcontextlost', onLost);

  // Estado inicial y eventos del Builder
  const offSelection = controller.events.on('selection', (change) => choreo.sync(change.selection, change.bulk));
  const offDiagnostic = controller.events.on('diagnostic', (result) => choreo.applyDiagnostic(result));

  hud.explodeButton?.addEventListener('click', onExplode);
  hud.resetButton?.addEventListener('click', onReset);
  async function onExplode() {
    const on = await choreo.toggleExploded();
    hud.explodeButton?.setAttribute('aria-pressed', String(on));
    if (hud.explodeButton) hud.explodeButton.textContent = on ? 'Vista armada' : 'Vista explosionada';
  }
  function onReset() {
    interaction.touch();
    choreo.home();
  }

  start();
  void choreo.intro().then(() => {
    const selection = controller.getSelection();
    if (selection.length) choreo.sync(selection, true);
    choreo.applyDiagnostic(controller.getDiagnostic());
  });

  if (IS_MOBILE) quality.set(0);

  const instance: ViewerInstance = {
    dispose() {
      stop();
      offSelection();
      offDiagnostic();
      hud.explodeButton?.removeEventListener('click', onExplode);
      hud.resetButton?.removeEventListener('click', onReset);
      hud.interactButton?.removeEventListener('click', onInteract);
      section?.removeEventListener('viewer:fullscreen', onFullscreen);
      coarseQuery.removeEventListener('change', onCoarseChange);
      if (hud.legend) hud.legend.innerHTML = '';
      document.removeEventListener('visibilitychange', onVisibility);
      reducedQuery.removeEventListener('change', onReduced);
      bundle.renderer.domElement.removeEventListener('webglcontextlost', onLost);
      resizeObserver.disconnect();
      viewportObserver.disconnect();
      tweener.clear();
      interaction.dispose();
      choreo.dispose();
      labels.dispose();
      bundle.dispose();
      disposeShared();
      disposeMotherboardTexture();
    },
    debug: {
      fps: () => quality.fps,
      quality,
      setQuality: (level) => quality.set(level),
      states: () => Object.fromEntries([...choreo.slots].map(([c, s]) => [c, s.part ? s.state : 'sin pieza'])),
      screenOf(category) {
        const part = choreo.slots.get(category)?.part;
        if (!part) return null;
        const center = new THREE.Box3().setFromObject(part.group).getCenter(new THREE.Vector3()).project(bundle.camera);
        return { x: (center.x + 1) / 2 * slot.clientWidth, y: (1 - center.y) / 2 * slot.clientHeight };
      },
    },
  };
  return instance;
}
