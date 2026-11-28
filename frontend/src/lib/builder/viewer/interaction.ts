// Órbita con límites, zoom, hover, clic y oscilación de reposo (±12°, ciclo de 8 s).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA } from './layout';

export interface InteractionCallbacks {
  pick(object: THREE.Object3D | null): string | null;
  hover(category: string | null): void;
  click(category: string, pointerType: string): void;
}

export class Interaction {
  readonly controls: OrbitControls;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private lastInteraction = -Infinity;
  private idleBase: number | null = null;
  private hovered: string | null = null;
  private downAt = { x: 0, y: 0 };
  /** El reposo se desactiva con reduced-motion o durante viajes de cámara. */
  idleEnabled = true;
  suspended = false;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private dom: HTMLElement,
    private targets: () => THREE.Object3D[],
    private callbacks: InteractionCallbacks,
  ) {
    this.controls = new OrbitControls(camera, dom);
    this.controls.target.set(...CAMERA.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 22;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = 1.48;
    this.controls.zoomToCursor = false;
    this.controls.addEventListener('start', () => this.touch());

    dom.addEventListener('pointermove', this.onMove);
    dom.addEventListener('pointerdown', this.onDown);
    dom.addEventListener('pointerup', this.onUp);
    dom.addEventListener('pointerleave', this.onLeave);
    dom.addEventListener('wheel', () => this.touch(), { passive: true });
  }

  touch(): void {
    this.lastInteraction = performance.now();
    this.idleBase = null;
  }

  get idleFor(): number {
    return performance.now() - this.lastInteraction;
  }

  private cast(event: PointerEvent): string | null {
    const rect = this.dom.getBoundingClientRect();
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.targets(), true).find((h) => h.object.visible && h.object.type === 'Mesh');
    return this.callbacks.pick(hit?.object ?? null);
  }

  private onMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    const category = this.cast(event);
    if (category !== this.hovered) {
      this.hovered = category;
      this.dom.style.cursor = category ? 'pointer' : 'grab';
      this.callbacks.hover(category);
    }
  };

  private onDown = (event: PointerEvent) => {
    this.downAt = { x: event.clientX, y: event.clientY };
    this.touch();
  };

  private onUp = (event: PointerEvent) => {
    // Solo cuenta como clic si el puntero casi no se movió (si no, fue un arrastre de órbita)
    if (Math.hypot(event.clientX - this.downAt.x, event.clientY - this.downAt.y) > 6) return;
    const category = this.cast(event);
    if (category) this.callbacks.click(category, event.pointerType);
  };

  private onLeave = () => {
    if (this.hovered) {
      this.hovered = null;
      this.callbacks.hover(null);
    }
  };

  /** Oscilación orbital lenta; se pausa al interactuar y vuelve 4 s después. */
  update(time: number): void {
    if (this.suspended) return;
    if (this.idleEnabled && this.idleFor > 4000) {
      const offset = this.controls.target.clone();
      const spherical = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(offset));
      if (this.idleBase === null) this.idleBase = spherical.theta - Math.sin((time / 8000) * Math.PI * 2) * THREE.MathUtils.degToRad(12);
      spherical.theta = this.idleBase + Math.sin((time / 8000) * Math.PI * 2) * THREE.MathUtils.degToRad(12);
      this.camera.position.copy(new THREE.Vector3().setFromSpherical(spherical).add(offset));
      this.camera.lookAt(offset);
    }
    this.controls.update();
  }

  dispose(): void {
    this.controls.dispose();
    this.dom.removeEventListener('pointermove', this.onMove);
    this.dom.removeEventListener('pointerdown', this.onDown);
    this.dom.removeEventListener('pointerup', this.onUp);
    this.dom.removeEventListener('pointerleave', this.onLeave);
  }
}
